import {
  Injectable,
  Logger,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { UploadService } from '../upload/upload.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { validateReadOnlyProjectSql } from './sql-validator';
import type { Prisma } from '@prisma/client';
import Groq from 'groq-sdk';
import type {
  ChatCompletion,
  ChatCompletionCreateParamsNonStreaming,
} from 'groq-sdk/resources/chat/completions';

export interface QueryHistoryItem {
  question: string;
  sql?: string;
}

interface ProjectSchemaInfo {
  tableName: string;
  originalName: string;
  columns: string[];
}

export interface ChartSuggestion {
  type: 'table' | 'bar' | 'line' | 'pie' | 'area' | 'scatter';
  xAxis?: string;
  yAxis?: string;
  title?: string;
}

export interface Recommendation {
  question: string;
  description: string;
  type: 'insight' | 'drill-down' | 'comparison' | 'trend' | 'anomaly';
}

export interface QueryResult {
  sql: string;
  data: Record<string, unknown>[];
  rowCount: number;
  chartSuggestion: ChartSuggestion;
  recommendations: Recommendation[];
  summary: string;
  executionTime: number;
}

@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);
  private groq: Groq;

  constructor(
    private prisma: PrismaService,
    private projectsService: ProjectsService,
    private uploadService: UploadService,
    private subscriptionService: SubscriptionService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {
    this.groq = new Groq({
      apiKey: process.env.GROQ_API_KEY,
    });
  }

  /**
   * Build deterministic signature hash from project table names and columns
   * so cache entries automatically invalidate when CSVs are added/replaced/removed.
   */
  private buildSchemaSignature(schemas: ProjectSchemaInfo[]): string {
    const normalized = [...schemas]
      .sort((a, b) => a.tableName.localeCompare(b.tableName))
      .map((s) => `${s.tableName}:${s.columns.join(',')}`)
      .join('|');
    return crypto
      .createHash('md5')
      .update(normalized)
      .digest('hex')
      .slice(0, 12);
  }

  /**
   * Build context prompt with all table schemas and compact sample rows
   */
  private async buildSchemaContext(
    schemas: ProjectSchemaInfo[],
  ): Promise<string> {
    if (schemas.length === 0) {
      throw new BadRequestException(
        'No tables found in this project. Please upload CSV files first.',
      );
    }

    const descriptions = await Promise.all(
      schemas.map(async (schema, idx) => {
        const columnsStr = schema.columns.join(', ');
        let sampleBlock = '';

        try {
          const sampleRows = await this.prisma.$transaction(
            async (tx) => {
              await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
              await tx.$executeRawUnsafe(
                "SET LOCAL statement_timeout = '3000ms'",
              );
              return tx.$queryRawUnsafe<Record<string, unknown>[]>(
                `SELECT * FROM "${schema.tableName}" LIMIT 2`,
              );
            },
            { timeout: 5000 },
          );

          if (sampleRows.length > 0) {
            const sanitizedSamples = this.sanitizeBigInt(sampleRows) as Record<
              string,
              unknown
            >[];
            const compactRows = sanitizedSamples.map((row) => {
              const compact: Record<string, unknown> = {};
              for (const [k, v] of Object.entries(row)) {
                if (typeof v === 'string' && v.length > 60) {
                  compact[k] = `${v.slice(0, 60)}...`;
                } else {
                  compact[k] = v;
                }
              }
              return JSON.stringify(compact);
            });
            sampleBlock = `\n   Sample rows: ${compactRows.join(' | ')}`;
          }
        } catch (sampleErr) {
          this.logger.warn(
            `Could not fetch sample rows for ${schema.tableName}: ${
              sampleErr instanceof Error ? sampleErr.message : 'Unknown error'
            }`,
          );
        }

        return `${idx + 1}. Table '${schema.tableName}' (original file: ${schema.originalName})\n   Columns: ${columnsStr}${sampleBlock}`;
      }),
    );

    return descriptions.join('\n\n');
  }

  /**
   * Persist user and assistant messages for project chat history (non-fatal)
   */
  private async persistChatTurn(
    projectId: string,
    question: string,
    result: QueryResult,
  ): Promise<void> {
    try {
      await this.prisma.queryMessage.createMany({
        data: [
          {
            projectId,
            role: 'user',
            content: question,
          },
          {
            projectId,
            role: 'assistant',
            content: `Found ${result.rowCount} results in ${result.executionTime}ms`,
            queryResult: result as unknown as Prisma.InputJsonValue,
          },
        ],
      });
    } catch (persistErr) {
      this.logger.warn(
        `Failed to persist chat messages for project ${projectId}: ${
          persistErr instanceof Error ? persistErr.message : 'Unknown error'
        }`,
      );
    }
  }

  /**
   * Detect if user is requesting a specific chart type
   */
  private detectChartRequest(question: string): ChartSuggestion['type'] | null {
    const lower = question.toLowerCase();

    if (lower.includes('bar chart') || lower.includes('bar graph'))
      return 'bar';
    if (lower.includes('pie chart') || lower.includes('pie graph'))
      return 'pie';
    if (
      lower.includes('line chart') ||
      lower.includes('line graph') ||
      lower.includes('trend')
    )
      return 'line';
    if (lower.includes('area chart') || lower.includes('area graph'))
      return 'area';
    if (lower.includes('scatter') || lower.includes('scatter plot'))
      return 'scatter';
    if (
      lower.includes('chart') ||
      lower.includes('graph') ||
      lower.includes('visualize') ||
      lower.includes('plot')
    ) {
      return 'bar'; // Default chart type
    }

    return null;
  }

  /**
   * Build deduplicated candidate list of Groq models for a task.
   */
  private getModelCandidates(kind: 'sql' | 'fast'): string[] {
    const raw =
      kind === 'sql'
        ? [
            process.env.GROQ_SQL_MODEL,
            'openai/gpt-oss-120b',
            'openai/gpt-oss-20b',
            'llama-3.1-8b-instant',
          ]
        : [
            process.env.GROQ_FAST_MODEL,
            'openai/gpt-oss-20b',
            'openai/gpt-oss-120b',
            'llama-3.1-8b-instant',
          ];

    return Array.from(
      new Set(raw.map((m) => m?.trim()).filter((m): m is string => Boolean(m))),
    );
  }

  /**
   * Detect Groq model-unavailable / retired errors (404, model_not_found, model_decommissioned).
   */
  private isModelUnavailableError(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const err = error as { status?: number; code?: string; message?: string };
    if (err.status === 404) return true;
    const msg = `${err.code ?? ''} ${err.message ?? ''}`.toLowerCase();
    return (
      msg.includes('model_not_found') ||
      msg.includes('model_decommissioned') ||
      msg.includes('does not exist or you do not have access')
    );
  }

  /**
   * Call Groq chat completions with automatic fallback across candidate models,
   * and final dynamic discovery via models.list() if all configured IDs are retired.
   */
  private async createCompletionWithFallback(
    kind: 'sql' | 'fast',
    params: Omit<ChatCompletionCreateParamsNonStreaming, 'model'>,
  ): Promise<ChatCompletion> {
    const candidates = this.getModelCandidates(kind);
    let lastError: unknown;

    for (const model of candidates) {
      try {
        return await this.groq.chat.completions.create({
          ...params,
          model,
        });
      } catch (error) {
        if (!this.isModelUnavailableError(error)) {
          throw error;
        }
        lastError = error;
        this.logger.warn(
          `Groq model "${model}" is unavailable; trying next fallback model.`,
        );
      }
    }

    // Dynamic last-resort discovery from Groq's live model catalog
    try {
      const listed = await this.groq.models.list();
      const skipPattern = /(whisper|tts|guard|safeguard|prompt-guard|playai)/i;
      const fallbackModel = listed.data?.find((m) => {
        const isActive =
          'active' in m ? (m as { active?: boolean }).active !== false : true;
        return (
          Boolean(m.id) &&
          !candidates.includes(m.id) &&
          !skipPattern.test(m.id) &&
          isActive
        );
      })?.id;

      if (fallbackModel) {
        this.logger.warn(
          `All configured Groq models failed; retrying with discovered model "${fallbackModel}".`,
        );
        return await this.groq.chat.completions.create({
          ...params,
          model: fallbackModel,
        });
      }
    } catch (listError) {
      this.logger.warn(
        `Failed to query Groq models catalog: ${
          listError instanceof Error ? listError.message : 'Unknown error'
        }`,
      );
    }

    throw lastError instanceof Error
      ? lastError
      : new Error('No available Groq chat model found');
  }

  /**
   * Generate SQL query using Groq AI
   */
  private async generateSQL(
    question: string,
    schemaContext: string,
    history?: QueryHistoryItem[],
  ): Promise<string> {
    const recentHistory = history?.slice(-2) ?? [];
    const historyBlock =
      recentHistory.length > 0
        ? `\n\nRECENT CONVERSATION CONTEXT (use this to resolve follow-up references like "that", "those", or "group by month"):\n${recentHistory
            .map(
              (item, idx) =>
                `${idx + 1}. Question: ${item.question}${
                  item.sql ? `\n   Previous SQL: ${item.sql}` : ''
                }`,
            )
            .join('\n')}`
        : '';

    const systemPrompt = `You are an expert SQL query generator for PostgreSQL. You help users query their uploaded CSV data.

AVAILABLE TABLES:
${schemaContext}${historyBlock}

IMPORTANT RULES:
1. All columns are TEXT type. You MUST use CAST for any numeric operations:
   - For numbers: CAST(column_name AS NUMERIC)
   - For integers: CAST(column_name AS INTEGER)
   - For dates: CAST(column_name AS DATE) or TO_DATE(column_name, 'YYYY-MM-DD')
   - Guard against NULL/empty values with NULLIF(column_name, '') before casting when helpful.

2. Determine table relationships by column name similarity:
   - Look for columns like 'id', 'user_id', 'customer_id', 'order_id' etc.
   - Join tables using these inferred relationships

3. Use double quotes for table and column names: "table_name"."column_name"

4. Return ONLY a single SELECT (or WITH ... SELECT) SQL query, no explanations, no markdown, no code blocks, no comments, and no trailing multiple statements.

5. Always limit results to 1000 rows maximum unless the user asks for a specific count.

6. For aggregations, always include meaningful column aliases.

7. If user asks for a chart or visualization, write a query that would produce good chart data:
   - For bar/pie charts: GROUP BY a category and aggregate a numeric value
   - For line charts: Include date/time ordering with aggregations
   - For scatter plots: Select two numeric columns

8. CRITICAL GROUP BY RULE: If you use any aggregation function (COUNT, SUM, AVG, MAX, MIN), you MUST GROUP BY ALL non-aggregated columns in the SELECT clause.
   - WRONG: SELECT category, date, SUM(amount) FROM table GROUP BY category
   - CORRECT: SELECT category, date, SUM(amount) FROM table GROUP BY category, date`;

    const userPrompt = `Generate a PostgreSQL query to answer this question: ${question}

Return ONLY the raw SQL query, nothing else.`;

    try {
      const completion = await this.createCompletionWithFallback('sql', {
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.1,
        max_tokens: 2048,
      });

      const sql = completion.choices[0]?.message?.content?.trim();

      if (!sql) {
        throw new Error('No SQL generated');
      }

      // Clean up the SQL (remove markdown code blocks if present)
      return sql
        .replace(/```sql\n?/gi, '')
        .replace(/```\n?/g, '')
        .trim();
    } catch (error) {
      this.logger.error('Failed to generate SQL:', error);
      throw new BadRequestException(
        `Failed to generate SQL query: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Attempt to fix invalid SQL based on error message
   */
  private async fixSQL(
    question: string,
    invalidSQL: string,
    errorMessage: string,
  ): Promise<string> {
    this.logger.warn(`Attempting to fix SQL. Error: ${errorMessage}`);

    const systemPrompt = `You are an expert SQL debugger. The user's query failed.
FIX the SQL based on the error message.

Original Question: ${question}
Invalid SQL: ${invalidSQL}
Error Message: ${errorMessage}

RULES:
1. Fix the specific error mentioned (usually GROUP BY or column naming).
2. If "must appear in the GROUP BY clause", add the missing columns to GROUP BY.
3. Return ONLY the corrected SQL query. No markdown, no explanation.`;

    try {
      const completion = await this.createCompletionWithFallback('sql', {
        messages: [{ role: 'system', content: systemPrompt }],
        temperature: 0.1,
        max_tokens: 2048,
      });

      const sql = completion.choices[0]?.message?.content?.trim();
      if (!sql) throw new Error('Failed to fix SQL');

      return sql
        .replace(/```sql\n?/gi, '')
        .replace(/```\n?/g, '')
        .trim();
    } catch (e) {
      this.logger.error('Failed to auto-fix SQL', e);
      throw new Error('Could not fix SQL query automatically');
    }
  }

  /**
   * Generate recommendations for next analysis steps
   */
  private async generateRecommendations(
    question: string,
    schemaContext: string,
    data: Record<string, unknown>[],
    sql: string,
  ): Promise<{ recommendations: Recommendation[]; summary: string }> {
    const dataPreview = data
      .slice(0, 5)
      .map((row) => JSON.stringify(row))
      .join('\n');
    const columns = data.length > 0 ? Object.keys(data[0]) : [];

    const systemPrompt = `You are a business intelligence analyst. Based on a user's question, the data schema, query results, and executed SQL, provide:
1. A brief 1-2 sentence summary of the results
2. 3-4 recommended follow-up questions for deeper analysis

SCHEMA:
${schemaContext}

EXECUTED SQL:
${sql}

RESULT PREVIEW (first 5 rows):
${dataPreview}

RESULT COLUMNS: ${columns.join(', ')}
TOTAL ROWS: ${data.length}

Respond in this exact JSON format (no markdown, no code blocks):
{
  "summary": "Brief summary of results",
  "recommendations": [
    {"question": "Follow-up question 1", "description": "Why this is valuable", "type": "insight"},
    {"question": "Follow-up question 2", "description": "Why this is valuable", "type": "drill-down"},
    {"question": "Follow-up question 3", "description": "Why this is valuable", "type": "comparison"}
  ]
}

Recommendation types:
- insight: Discover patterns or key metrics
- drill-down: Explore specific segments deeper
- comparison: Compare across categories or time
- trend: Analyze changes over time
- anomaly: Find outliers or unusual patterns`;

    try {
      const completion = await this.createCompletionWithFallback('fast', {
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `Original question: ${question}\n\nProvide analysis summary and recommendations.`,
          },
        ],
        temperature: 0.3,
        max_tokens: 2048,
      });

      const response = completion.choices[0]?.message?.content?.trim();

      if (!response) {
        return {
          summary: `Found ${data.length} results.`,
          recommendations: [],
        };
      }

      // Parse JSON response
      interface RecommendationsResponse {
        summary: string;
        recommendations: Recommendation[];
      }

      const parsed = JSON.parse(
        response
          .replace(/```json\n?/gi, '')
          .replace(/```\n?/g, '')
          .trim(),
      ) as RecommendationsResponse;

      return {
        summary: parsed.summary || `Found ${data.length} results.`,
        recommendations: parsed.recommendations || [],
      };
    } catch (error) {
      this.logger.warn('Failed to generate recommendations:', error);
      return {
        summary: `Found ${data.length} results.`,
        recommendations: [],
      };
    }
  }

  /**
   * Suggest chart type based on query results and user request
   */
  private suggestChart(
    sql: string,
    data: Record<string, unknown>[],
    requestedType: ChartSuggestion['type'] | null,
  ): ChartSuggestion {
    if (data.length === 0) {
      return { type: 'table' };
    }

    const columns = Object.keys(data[0]);
    const sqlLower = sql.toLowerCase();

    // Find numeric and category columns
    const numericColumns: string[] = [];
    const categoryColumns: string[] = [];

    columns.forEach((col) => {
      const value = data[0][col];
      const isNumeric =
        typeof value === 'number' ||
        (typeof value === 'string' && !isNaN(Number(value)) && value !== '') ||
        (this.isDecimalLike(value) && !isNaN(Number(value.toNumber())));

      if (isNumeric) {
        numericColumns.push(col);
      } else {
        categoryColumns.push(col);
      }
    });

    // Check for aggregations
    const hasAggregation =
      sqlLower.includes('count(') ||
      sqlLower.includes('sum(') ||
      sqlLower.includes('avg(') ||
      sqlLower.includes('max(') ||
      sqlLower.includes('min(');

    const hasGroupBy = sqlLower.includes('group by');

    // Check for date columns
    const dateColumns = columns.filter(
      (col) =>
        col.toLowerCase().includes('date') ||
        col.toLowerCase().includes('time') ||
        col.toLowerCase().includes('created') ||
        col.toLowerCase().includes('updated') ||
        col.toLowerCase().includes('month') ||
        col.toLowerCase().includes('year'),
    );

    // If user requested specific type, validate and use it
    if (requestedType && requestedType !== 'table') {
      const xAxis = categoryColumns[0] || dateColumns[0] || columns[0];
      const yAxis = numericColumns[0] || columns[1];

      return {
        type: requestedType,
        xAxis,
        yAxis,
        title: this.generateChartTitle(requestedType, xAxis, yAxis),
      };
    }

    // Auto-detect best chart type
    if (hasAggregation && hasGroupBy && columns.length >= 2) {
      const yAxis =
        numericColumns[0] ||
        columns.find((col) => {
          const value = data[0][col];
          return (
            typeof value === 'number' ||
            (typeof value === 'string' &&
              !isNaN(Number(value)) &&
              value !== '') ||
            (this.isDecimalLike(value) && !isNaN(Number(value.toNumber())))
          );
        });
      const xAxis = categoryColumns[0] || columns.find((col) => col !== yAxis);

      if (dateColumns.length > 0) {
        return {
          type: 'line',
          xAxis: dateColumns[0],
          yAxis,
          title: this.generateChartTitle('line', dateColumns[0], yAxis),
        };
      }

      if (data.length <= 6) {
        return {
          type: 'pie',
          xAxis,
          yAxis,
          title: this.generateChartTitle('pie', xAxis, yAxis),
        };
      }

      return {
        type: 'bar',
        xAxis,
        yAxis,
        title: this.generateChartTitle('bar', xAxis, yAxis),
      };
    }

    // Check for time series
    if (dateColumns.length > 0 && numericColumns.length > 0) {
      return {
        type: 'line',
        xAxis: dateColumns[0],
        yAxis: numericColumns[0],
        title: this.generateChartTitle(
          'line',
          dateColumns[0],
          numericColumns[0],
        ),
      };
    }

    return { type: 'table' };
  }

  /**
   * Generate a descriptive chart title
   */
  private generateChartTitle(
    type: string,
    xAxis?: string,
    yAxis?: string,
  ): string {
    if (!xAxis || !yAxis) return '';

    const cleanX = xAxis.replace(/_/g, ' ').replace(/"/g, '');
    const cleanY = yAxis.replace(/_/g, ' ').replace(/"/g, '');

    switch (type) {
      case 'bar':
        return `${cleanY} by ${cleanX}`;
      case 'pie':
        return `Distribution of ${cleanY} by ${cleanX}`;
      case 'line':
        return `${cleanY} over ${cleanX}`;
      case 'area':
        return `${cleanY} trend over ${cleanX}`;
      case 'scatter':
        return `${cleanY} vs ${cleanX}`;
      default:
        return `${cleanY} by ${cleanX}`;
    }
  }

  /**
   * Execute a natural language query on project data
   */
  async executeQuery(
    projectId: string,
    question: string,
    userId: string,
    history?: QueryHistoryItem[],
  ): Promise<QueryResult> {
    const startTime = Date.now();
    const trimmedQuestion = question.trim();

    // Enforce multi-tenant project ownership before accessing any data or credits
    await this.projectsService.findOne(projectId, userId);

    // Load schemas and fail fast if no datasets exist (before charging credits)
    const schemas = await this.uploadService.getProjectSchemas(projectId);
    if (schemas.length === 0) {
      throw new BadRequestException(
        'No tables found in this project. Please upload CSV files first.',
      );
    }

    const allowedTables = schemas.map((s) => s.tableName);
    const hasHistory = Boolean(history && history.length > 0);
    const schemaSignature = this.buildSchemaSignature(schemas);
    const normalizedQuestion = trimmedQuestion.toLowerCase();
    const cacheKey = `proj:${projectId}:v:${schemaSignature}:q:${crypto
      .createHash('md5')
      .update(normalizedQuestion)
      .digest('hex')}`;

    // Check cache only for standalone queries (follow-ups depend on conversation context)
    if (!hasHistory) {
      let cachedResult: QueryResult | undefined;
      try {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call
        cachedResult = (await this.cacheManager.get<QueryResult>(cacheKey)) as
          | QueryResult
          | undefined;
      } catch (cacheError) {
        this.logger.error(
          `Cache read failed: ${cacheError instanceof Error ? cacheError.message : 'Unknown error'}`,
        );
      }

      if (cachedResult) {
        this.logger.log(`Cache hit for question: ${trimmedQuestion}`);
        // Do NOT charge a credit on a cache hit
        await this.persistChatTurn(projectId, trimmedQuestion, cachedResult);
        return cachedResult;
      }
    }

    // Atomically reserve 1 credit before calling Groq/SQL
    await this.subscriptionService.reserveQueryCredit(
      userId,
      trimmedQuestion.slice(0, 120),
    );

    try {
      // Build schema context enriched with sample rows
      const schemaContext = await this.buildSchemaContext(schemas);

      this.logger.log(`Generating SQL for question: ${trimmedQuestion}`);

      // Detect if user wants a specific chart type
      const requestedChartType = this.detectChartRequest(trimmedQuestion);

      // Generate & strictly validate SQL
      const rawSql = await this.generateSQL(
        trimmedQuestion,
        schemaContext,
        history,
      );
      let currentSQL = validateReadOnlyProjectSql(rawSql, allowedTables);

      this.logger.log(`Validated SQL: ${currentSQL}`);

      // Execute query inside read-only transaction with statement timeout & auto-retry
      let data: Record<string, unknown>[] = [];
      let attempts = 0;
      const maxRetries = 1;

      while (attempts <= maxRetries) {
        try {
          data = await this.prisma.$transaction(
            async (tx) => {
              await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
              await tx.$executeRawUnsafe(
                "SET LOCAL statement_timeout = '8000ms'",
              );
              return tx.$queryRawUnsafe<Record<string, unknown>[]>(currentSQL);
            },
            { timeout: 10000 },
          );
          break; // Success
        } catch (error) {
          const errorMsg =
            error instanceof Error ? error.message : 'Unknown error';

          // Check if error is due to a missing relation (PostgreSQL 42P01)
          const missingRelationMatch = errorMsg.match(
            /relation "([^"]+)" does not exist/i,
          );
          if (missingRelationMatch) {
            let tableName = missingRelationMatch[1];
            if (tableName.startsWith('public.')) {
              tableName = tableName.substring(7);
            }

            const meta = await this.prisma.tableMetadata.findFirst({
              where: { projectId, tableName },
            });

            if (meta) {
              throw new BadRequestException(
                `The table dataset for "${meta.originalName}" is missing from the database (likely due to a recent schema reset or migration). Please delete the dataset "${meta.originalName}" from the sidebar and re-upload the CSV file to restore it.`,
              );
            }
          }

          attempts++;
          if (attempts > maxRetries) {
            this.logger.error(
              `SQL execution failed after retries: ${errorMsg}`,
            );
            throw new BadRequestException(
              `Failed to execute query: ${errorMsg}. SQL: ${currentSQL}`,
            );
          }

          this.logger.warn(
            `SQL execution failed (Attempt ${attempts}): ${errorMsg}`,
          );

          try {
            const fixedRaw = await this.fixSQL(
              trimmedQuestion,
              currentSQL,
              errorMsg,
            );
            currentSQL = validateReadOnlyProjectSql(fixedRaw, allowedTables);
            this.logger.log(`Retrying with validated SQL: ${currentSQL}`);
          } catch (fixError) {
            if (fixError instanceof BadRequestException) {
              throw fixError;
            }
            throw new BadRequestException(
              `Failed to execute query: ${errorMsg}. SQL: ${currentSQL}`,
            );
          }
        }
      }

      // Generate recommendations and summary
      const { recommendations, summary } = await this.generateRecommendations(
        trimmedQuestion,
        schemaContext,
        data,
        currentSQL,
      );

      const executionTime = Date.now() - startTime;

      // Suggest chart type
      const chartSuggestion = this.suggestChart(
        currentSQL,
        data,
        requestedChartType,
      );

      const sanitizedData = this.sanitizeBigInt(data) as Record<
        string,
        unknown
      >[];
      const result: QueryResult = {
        sql: currentSQL,
        data: sanitizedData,
        rowCount: data.length,
        chartSuggestion,
        recommendations,
        summary,
        executionTime,
      };

      // Persist chat turn non-fatally
      await this.persistChatTurn(projectId, trimmedQuestion, result);

      // Cache standalone queries (1 hour TTL)
      if (!hasHistory) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call
          await this.cacheManager.set(cacheKey, result, 3600 * 1000);
        } catch (cacheError) {
          this.logger.error(
            `Cache write failed: ${cacheError instanceof Error ? cacheError.message : 'Unknown error'}`,
          );
        }
      }

      return result;
    } catch (error) {
      // Automatically refund reserved credit when execution fails permanently
      try {
        await this.subscriptionService.refundQueryCredit(
          userId,
          'Query execution failed',
        );
      } catch (refundError) {
        this.logger.error(
          `Failed to refund credit for user ${userId}: ${
            refundError instanceof Error ? refundError.message : 'Unknown error'
          }`,
        );
      }
      throw error;
    }
  }

  /**
   * Get sample data from a specific table (ownership-checked & read-only)
   */
  async previewTable(
    projectId: string,
    tableName: string,
    userId: string,
    limit = 10,
  ): Promise<Record<string, unknown>[]> {
    // Enforce multi-tenant project ownership
    await this.projectsService.findOne(projectId, userId);

    const safeLimit = Math.min(Math.max(Math.trunc(limit) || 10, 1), 100);

    // Verify table belongs to project
    const table = await this.prisma.tableMetadata.findFirst({
      where: { projectId, tableName },
    });

    if (!table) {
      throw new BadRequestException(
        `Table ${tableName} not found in project ${projectId}`,
      );
    }

    const data = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '5000ms'");
        return tx.$queryRawUnsafe<Record<string, unknown>[]>(
          `SELECT * FROM "${table.tableName}" LIMIT ${safeLimit}`,
        );
      },
      { timeout: 7000 },
    );

    return this.sanitizeBigInt(data) as Record<string, unknown>[];
  }

  /**
   * Type guard for Prisma/Decimal.js numeric objects exposing toNumber()
   */
  private isDecimalLike(value: unknown): value is { toNumber: () => number } {
    return (
      typeof value === 'object' &&
      value !== null &&
      'toNumber' in value &&
      typeof (value as { toNumber?: unknown }).toNumber === 'function'
    );
  }

  /**
   * Recursively convert any BigInt values to safe JSON numbers or strings
   */
  private sanitizeBigInt(obj: unknown): unknown {
    if (obj === null || obj === undefined) {
      return obj;
    }

    if (typeof obj === 'bigint') {
      const num = Number(obj);
      return Number.isSafeInteger(num) ? num : obj.toString();
    }

    // Handle Decimal objects
    if (this.isDecimalLike(obj)) {
      return obj.toNumber();
    }

    // Handle Date objects
    if (obj instanceof Date) {
      return obj;
    }

    if (Array.isArray(obj)) {
      return obj.map((item: unknown) => this.sanitizeBigInt(item));
    }

    if (typeof obj === 'object') {
      const sanitized: Record<string, unknown> = {};
      const record = obj as Record<string, unknown>;
      for (const key of Object.keys(record)) {
        sanitized[key] = this.sanitizeBigInt(record[key]);
      }
      return sanitized;
    }

    return obj;
  }
}
