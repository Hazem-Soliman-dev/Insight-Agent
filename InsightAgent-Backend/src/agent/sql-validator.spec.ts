import { BadRequestException } from '@nestjs/common';
import { validateReadOnlyProjectSql } from './sql-validator';

describe('validateReadOnlyProjectSql', () => {
  const allowed = ['proj_abc12345_customers', 'proj_abc12345_orders'];

  it('allows a valid SELECT with JOIN on allowed project tables', () => {
    const sql =
      'SELECT c.email, SUM(CAST(o.total AS NUMERIC)) AS spent FROM "proj_abc12345_customers" c JOIN "proj_abc12345_orders" o ON c.id = o.customer_id GROUP BY c.email LIMIT 100;';
    expect(validateReadOnlyProjectSql(sql, allowed)).toBe(sql.slice(0, -1));
  });

  it('allows a read-only WITH CTE referencing allowed project tables', () => {
    const sql =
      'WITH totals AS (SELECT customer_id, SUM(CAST(total AS NUMERIC)) AS spent FROM "proj_abc12345_orders" GROUP BY customer_id) SELECT * FROM totals WHERE spent > 100';
    expect(validateReadOnlyProjectSql(sql, allowed)).toBe(sql);
  });

  it('allows forbidden words when they appear only inside single-quoted string literals', () => {
    const sql =
      "SELECT * FROM \"proj_abc12345_orders\" WHERE status = 'delete' AND note != 'drop table'";
    expect(validateReadOnlyProjectSql(sql, allowed)).toBe(sql);
  });

  it('blocks DELETE and UPDATE statements', () => {
    expect(() =>
      validateReadOnlyProjectSql('DELETE FROM "proj_abc12345_orders"', allowed),
    ).toThrow(BadRequestException);
    expect(() =>
      validateReadOnlyProjectSql(
        'UPDATE "proj_abc12345_orders" SET status = \'x\'',
        allowed,
      ),
    ).toThrow(BadRequestException);
  });

  it('blocks WITH ... UPDATE CTE write escapes', () => {
    expect(() =>
      validateReadOnlyProjectSql(
        'WITH x AS (UPDATE "User" SET "creditsBalance" = 9999 RETURNING *) SELECT * FROM x',
        allowed,
      ),
    ).toThrow(BadRequestException);
  });

  it('blocks multiple semicolon-separated statements', () => {
    expect(() =>
      validateReadOnlyProjectSql(
        'SELECT * FROM "proj_abc12345_orders"; DROP TABLE "proj_abc12345_orders"',
        allowed,
      ),
    ).toThrow(BadRequestException);
  });

  it('blocks SQL comments', () => {
    expect(() =>
      validateReadOnlyProjectSql(
        'SELECT * FROM "proj_abc12345_orders" -- comment',
        allowed,
      ),
    ).toThrow(BadRequestException);
  });

  it('blocks access to Prisma app tables like User and CreditTransaction', () => {
    expect(() =>
      validateReadOnlyProjectSql('SELECT * FROM "User"', allowed),
    ).toThrow(BadRequestException);
    expect(() =>
      validateReadOnlyProjectSql('SELECT * FROM "CreditTransaction"', allowed),
    ).toThrow(BadRequestException);
  });

  it('blocks access to pg_catalog and information_schema', () => {
    expect(() =>
      validateReadOnlyProjectSql(
        'SELECT * FROM information_schema.tables',
        allowed,
      ),
    ).toThrow(BadRequestException);
    expect(() =>
      validateReadOnlyProjectSql('SELECT * FROM pg_catalog.pg_tables', allowed),
    ).toThrow(BadRequestException);
  });

  it('blocks cross-tenant tables belonging to another project', () => {
    expect(() =>
      validateReadOnlyProjectSql(
        'SELECT * FROM "proj_other999_secret_data"',
        allowed,
      ),
    ).toThrow(BadRequestException);
  });
});
