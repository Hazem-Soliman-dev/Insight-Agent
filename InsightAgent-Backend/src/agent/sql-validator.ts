import { BadRequestException } from '@nestjs/common';

const FORBIDDEN_KEYWORDS = [
  'INSERT',
  'UPDATE',
  'DELETE',
  'DROP',
  'ALTER',
  'CREATE',
  'TRUNCATE',
  'GRANT',
  'REVOKE',
  'COPY',
  'EXECUTE',
  'CALL',
  'DO',
  'LOCK',
  'VACUUM',
  'ANALYZE',
  'SET',
  'RESET',
  'LISTEN',
  'NOTIFY',
  'PREPARE',
  'DEALLOCATE',
  'PG_SLEEP',
  'PG_READ_FILE',
  'PG_LS_DIR',
  'DBLINK',
  'LO_IMPORT',
  'LO_EXPORT',
];

const FORBIDDEN_SCHEMAS_AND_TABLES = new Set([
  'pg_catalog',
  'information_schema',
  'pg_class',
  'pg_tables',
  'pg_user',
  'pg_roles',
  'pg_stat',
  'pg_settings',
  'user',
  'project',
  'tablemetadata',
  'credittransaction',
  'querymessage',
  '_prisma_migrations',
]);

/**
 * Remove single-quoted SQL string literals (including escaped '' quotes)
 * so values like 'deleted' do not trigger keyword or table checks.
 */
function stripStringLiterals(sql: string): string {
  return sql.replace(/'(?:''|[^'])*'/g, "''");
}

/**
 * Collect CTE names defined in WITH [RECURSIVE] cte_name AS (...), cte2 AS (...)
 */
function extractCteNames(sql: string): Set<string> {
  const ctes = new Set<string>();
  const trimmed = sql.trim();
  if (!/^WITH\b/i.test(trimmed)) {
    return ctes;
  }

  // Match initial WITH [RECURSIVE] name [(cols)] AS (
  const firstMatch = trimmed.match(
    /^WITH\s+(?:RECURSIVE\s+)?(?:"([^"]+)"|([a-zA-Z_][a-zA-Z0-9_$]*))\s*(?:\([^)]*\)\s*)?AS\s*\(/i,
  );
  if (firstMatch) {
    ctes.add((firstMatch[1] || firstMatch[2]).toLowerCase());
  }

  // Match subsequent CTE definitions after top-level closing parenthesis: , name [(cols)] AS (
  const subsequentRegex =
    /,\s*(?:"([^"]+)"|([a-zA-Z_][a-zA-Z0-9_$]*))\s*(?:\([^)]*\)\s*)?AS\s*\(/gi;
  let match: RegExpExecArray | null;
  while ((match = subsequentRegex.exec(trimmed)) !== null) {
    const name = match[1] || match[2];
    if (name) {
      ctes.add(name.toLowerCase());
    }
  }

  return ctes;
}

/**
 * Normalize a raw SQL table reference into { schema?, table }.
 */
function parseTableIdentifier(raw: string): { schema?: string; table: string } {
  const parts = raw
    .split('.')
    .map((part) => part.trim().replace(/^"|"$/g, '').toLowerCase());

  if (parts.length >= 2) {
    return { schema: parts[parts.length - 2], table: parts[parts.length - 1] };
  }
  return { table: parts[0] };
}

/**
 * Strictly validate that an LLM-generated SQL query is a single read-only
 * SELECT/WITH statement touching ONLY the given project's allowed tables.
 */
export function validateReadOnlyProjectSql(
  sql: string,
  allowedTables: string[],
): string {
  if (!sql || typeof sql !== 'string') {
    throw new BadRequestException('Generated SQL query is empty.');
  }

  // Trim and allow at most one trailing semicolon
  const cleaned = sql.trim().replace(/;\s*$/, '').trim();
  if (!cleaned) {
    throw new BadRequestException('Generated SQL query is empty.');
  }

  if (cleaned.includes(';')) {
    throw new BadRequestException(
      'Multiple SQL statements are not allowed for data analysis.',
    );
  }

  if (
    cleaned.includes('--') ||
    cleaned.includes('/*') ||
    cleaned.includes('*/')
  ) {
    throw new BadRequestException(
      'SQL comments are not allowed in generated queries.',
    );
  }

  const sanitized = stripStringLiterals(cleaned);

  if (!/^(SELECT|WITH)\b/i.test(sanitized)) {
    throw new BadRequestException(
      'Only SELECT queries are allowed for data analysis.',
    );
  }

  for (const keyword of FORBIDDEN_KEYWORDS) {
    const regex = new RegExp(`\\b${keyword}\\b`, 'i');
    if (regex.test(sanitized)) {
      throw new BadRequestException(
        `Unsafe SQL keyword "${keyword}" is not allowed for data analysis.`,
      );
    }
  }

  const allowedSet = new Set(allowedTables.map((t) => t.toLowerCase()));
  const cteNames = extractCteNames(sanitized);

  // Extract identifiers immediately following FROM or JOIN (skipping subqueries and table functions)
  const tableRefRegex =
    /\b(?:FROM|JOIN)\s+((?:"[^"]+"|[a-zA-Z_][a-zA-Z0-9_$]*)(?:\s*\.\s*(?:"[^"]+"|[a-zA-Z_][a-zA-Z0-9_$]*))?)/gi;

  let match: RegExpExecArray | null;
  while ((match = tableRefRegex.exec(sanitized)) !== null) {
    const rawIdentifier = match[1];
    const afterMatch = sanitized.slice(match.index + match[0].length);

    // Skip SQL function calls like FROM generate_series(...) or FROM unnest(...)
    if (/^\s*\(/.test(afterMatch)) {
      const fnName = rawIdentifier.replace(/"/g, '').toLowerCase();
      if (
        FORBIDDEN_SCHEMAS_AND_TABLES.has(fnName) ||
        fnName.startsWith('pg_') ||
        fnName.includes('dblink')
      ) {
        throw new BadRequestException(
          `Access to system function "${rawIdentifier}" is not allowed.`,
        );
      }
      continue;
    }

    const { schema, table } = parseTableIdentifier(rawIdentifier);

    if (
      schema &&
      schema !== 'public' &&
      (FORBIDDEN_SCHEMAS_AND_TABLES.has(schema) || schema.startsWith('pg_'))
    ) {
      throw new BadRequestException(
        `Access to schema "${schema}" is not allowed.`,
      );
    }

    if (schema && schema !== 'public') {
      throw new BadRequestException(
        `Only tables in the current project are allowed (blocked schema "${schema}").`,
      );
    }

    // Allow references to CTEs declared in this query
    if (!schema && cteNames.has(table)) {
      continue;
    }

    if (
      FORBIDDEN_SCHEMAS_AND_TABLES.has(table) ||
      table.startsWith('pg_') ||
      !allowedSet.has(table)
    ) {
      throw new BadRequestException(
        `Access to table "${table}" is not allowed. Queries may only reference datasets uploaded to this project.`,
      );
    }
  }

  // Also explicitly block dotted references to system catalogs even outside FROM/JOIN
  if (/\b(?:pg_catalog|information_schema)\s*\./i.test(sanitized)) {
    throw new BadRequestException(
      'Access to PostgreSQL system catalogs is not allowed.',
    );
  }

  return cleaned;
}
