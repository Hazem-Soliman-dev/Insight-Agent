import 'multer';
import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { parse } from 'csv-parse/sync';

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);

  constructor(
    private prisma: PrismaService,
    private projectsService: ProjectsService,
    private subscriptionService: SubscriptionService,
  ) {}

  /**
   * Sanitize filename to create a valid SQL table name component
   */
  private sanitizeFilename(filename: string): string {
    // Remove extension
    const nameWithoutExt = filename.replace(/\.[^/.]+$/, '');
    // Replace non-alphanumeric characters with underscores
    const sanitized = nameWithoutExt
      .replace(/[^a-zA-Z0-9]/g, '_')
      .toLowerCase();
    // Ensure it doesn't start with a number
    return sanitized.match(/^[0-9]/) ? `t_${sanitized}` : sanitized;
  }

  /**
   * Sanitize column name to be a valid SQL identifier
   */
  private sanitizeColumnName(columnName: string): string {
    const sanitized = columnName
      .replace(/[^a-zA-Z0-9]/g, '_')
      .toLowerCase()
      .replace(/^[0-9]/, 'c_$&');
    return sanitized || 'column';
  }

  /**
   * Generate a unique table name for a project
   */
  private generateTableName(projectId: string, filename: string): string {
    const sanitizedFilename = this.sanitizeFilename(filename);
    // Use first 8 chars of project ID to keep table name reasonable
    const shortProjectId = projectId.replace(/-/g, '').substring(0, 8);
    return `proj_${shortProjectId}_${sanitizedFilename}`;
  }

  /**
   * Deduplicate sanitized column names so duplicate/empty CSV headers
   * never crash CREATE TABLE (e.g., col, col_2, col_3).
   */
  private deduplicateColumns(rawColumns: string[]): string[] {
    const seen = new Map<string, number>();
    return rawColumns.map((raw) => {
      const base = this.sanitizeColumnName(raw);
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      return count === 0 ? base : `${base}_${count + 1}`;
    });
  }

  /**
   * Normalize a CSV cell value for clean PostgreSQL storage and numeric casting.
   * - Empty/whitespace-only cells become SQL NULL.
   * - Pure currency/comma-grouped numbers/percentages (e.g. "$1,250.50", "12.5%")
   *   are cleaned so CAST(col AS NUMERIC) works reliably.
   * - Normal text, IDs, and dates are preserved untouched.
   */
  private normalizeCellValue(raw: string | undefined): string | null {
    if (raw === undefined || raw === null) {
      return null;
    }
    const trimmed = String(raw).trim();
    if (trimmed === '') {
      return null;
    }

    const currencyOrFormattedNumber =
      /^(?:-?\$|\$-?)\s?\d{1,3}(?:,\d{3})*(?:\.\d+)?%?$|^(?:-?\$|\$-?)\s?\d+(?:\.\d+)?%?$|^[-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?%?$|^-?\d+(?:\.\d+)?%$/;

    if (currencyOrFormattedNumber.test(trimmed)) {
      const cleaned = trimmed.replace(/[$,%\s]/g, '');
      if (cleaned !== '' && cleaned !== '-' && !Number.isNaN(Number(cleaned))) {
        return cleaned;
      }
    }

    return trimmed;
  }

  /**
   * Process CSV file and create/replace dynamic table cleanly
   */
  async processCSV(
    projectId: string,
    file: Express.Multer.File,
    userId: string,
  ): Promise<{
    tableName: string;
    originalName: string;
    columns: string[];
    rowCount: number;
  }> {
    // Verify project exists and user owns it
    await this.projectsService.findOne(projectId, userId);

    if (!file || !file.buffer) {
      throw new BadRequestException('No file provided');
    }

    // Check file size limit
    const fileSizeMB = file.size / (1024 * 1024);
    await this.subscriptionService.checkFileSizeLimit(userId, fileSizeMB);

    const originalName = file.originalname;
    const tableName = this.generateTableName(projectId, originalName);
    const stagingTableName = `${tableName}_stg_${Date.now().toString(36)}`;

    // Parse CSV
    let records: Record<string, string>[];
    try {
      records = parse(file.buffer, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true,
      });
    } catch (error) {
      throw new BadRequestException(
        `Failed to parse CSV: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }

    if (records.length === 0) {
      throw new BadRequestException('CSV file is empty or has no data rows');
    }

    // Extract, sanitize, and deduplicate column names
    const rawColumns = Object.keys(records[0]);
    const columns = this.deduplicateColumns(rawColumns);

    this.logger.log(
      `Creating/replacing table ${tableName} with columns: ${columns.join(', ')}`,
    );

    // Stage data in a temporary table so a failed re-upload never wipes the existing table
    const columnDefs = columns.map((col) => `"${col}" TEXT`).join(', ');
    const createStagingSQL = `CREATE TABLE "${stagingTableName}" (${columnDefs})`;

    try {
      await this.prisma.$executeRawUnsafe(createStagingSQL);
    } catch (error) {
      throw new BadRequestException(
        `Failed to create table: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }

    // Insert data in batches into staging table
    const batchSize = 100;
    const quotedColumns = columns.map((c) => `"${c}"`).join(', ');
    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);
      const values = batch
        .map((record) => {
          const rowValues = rawColumns.map((col) => {
            const normalized = this.normalizeCellValue(record[col]);
            if (normalized === null) {
              return 'NULL';
            }
            return `'${normalized.replace(/'/g, "''")}'`;
          });
          return `(${rowValues.join(', ')})`;
        })
        .join(', ');

      const insertSQL = `INSERT INTO "${stagingTableName}" (${quotedColumns}) VALUES ${values}`;

      try {
        await this.prisma.$executeRawUnsafe(insertSQL);
      } catch (error) {
        await this.prisma.$executeRawUnsafe(
          `DROP TABLE IF EXISTS "${stagingTableName}"`,
        );
        throw new BadRequestException(
          `Failed to insert data: ${error instanceof Error ? error.message : 'Unknown error'}`,
        );
      }
    }

    // Atomically swap staging table into target table and deduplicate TableMetadata
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `DROP TABLE IF EXISTS "${tableName}" CASCADE`,
        );
        await tx.$executeRawUnsafe(
          `ALTER TABLE "${stagingTableName}" RENAME TO "${tableName}"`,
        );
        await tx.tableMetadata.deleteMany({
          where: { projectId, tableName },
        });
        await tx.tableMetadata.create({
          data: {
            projectId,
            tableName,
            originalName,
            columns,
          },
        });
      });
    } catch (error) {
      await this.prisma.$executeRawUnsafe(
        `DROP TABLE IF EXISTS "${stagingTableName}"`,
      );
      throw new BadRequestException(
        `Failed to finalize table upload: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }

    this.logger.log(
      `Successfully created/replaced table ${tableName} with ${records.length} rows`,
    );

    // Auto-index common columns
    await this.createIndexes(tableName, columns);

    return {
      tableName,
      originalName,
      columns,
      rowCount: records.length,
    };
  }

  /**
   * Get schema information for all tables in a project
   */
  async getProjectSchemas(projectId: string): Promise<
    Array<{
      tableName: string;
      originalName: string;
      columns: string[];
    }>
  > {
    const tables = await this.prisma.tableMetadata.findMany({
      where: { projectId },
      select: {
        tableName: true,
        originalName: true,
        columns: true,
      },
    });

    return tables;
  }

  /**
   * Delete a specific table from a project
   */
  async deleteTable(
    projectId: string,
    tableName: string,
    userId: string,
  ): Promise<void> {
    // Verify project ownership
    await this.projectsService.findOne(projectId, userId);

    // Verify table exists in project
    const table = await this.prisma.tableMetadata.findFirst({
      where: { projectId, tableName },
    });

    if (!table) {
      throw new BadRequestException(
        `Table ${tableName} not found in project ${projectId}`,
      );
    }

    // Drop the actual table
    await this.prisma.$executeRawUnsafe(
      `DROP TABLE IF EXISTS "${tableName}" CASCADE`,
    );

    // Remove metadata
    await this.prisma.tableMetadata.delete({
      where: { id: table.id },
    });
  }

  /**
   * Automatically create indexes for potentially queriable columns
   */
  private async createIndexes(
    tableName: string,
    columns: string[],
  ): Promise<void> {
    for (const col of columns) {
      const lower = col.toLowerCase();
      // Index ID-like columns (foreign keys, primary keys) calls
      // Index Date-like columns and common filters
      if (
        lower === 'id' ||
        lower.endsWith('_id') ||
        lower.endsWith('id') ||
        lower.includes('date') ||
        lower.includes('time') ||
        lower.includes('created') ||
        lower.includes('updated') ||
        lower.includes('email') ||
        lower.includes('status') ||
        lower.includes('category') ||
        lower.includes('type')
      ) {
        try {
          const indexName = `idx_${tableName}_${col}`;
          // Limit index name length to 63 chars for Postgres
          const shortIndexName =
            indexName.length > 63
              ? `idx_${tableName.substring(0, 20)}_${col.substring(0, 20)}_${Date.now().toString().substring(9)}`
              : indexName;

          await this.prisma.$executeRawUnsafe(
            `CREATE INDEX IF NOT EXISTS "${shortIndexName}" ON "${tableName}" ("${col}")`,
          );
          this.logger.log(`Created index on ${tableName}.${col}`);
        } catch (e) {
          this.logger.warn(
            `Failed to index ${col}: ${e instanceof Error ? e.message : 'Unknown error'}`,
          );
        }
      }
    }
  }
}
