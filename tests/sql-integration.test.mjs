import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

test("SQL schema and lease queries work against local SQL Server", {
  skip: process.env.NOVASEGUROS_LOCAL_SQL_TEST !== "1",
}, () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const suffix = randomUUID().replaceAll("-", "");
  const table = `#NovaLeadTest_${suffix}`;
  const schema = fs.readFileSync(path.join(root, "azure-leads", "schema.sql"), "utf8")
    .replaceAll("dbo.LeadOutbox", table)
    .replaceAll("LeadOutbox", `NovaLeadTest_${suffix}`);
  const source = fs.readFileSync(path.join(root, "azure-leads", "src", "store.js"), "utf8");
  const claim = source.match(/\.query\(`(\s*;WITH next_item[\s\S]*?)`\)/)?.[1];
  const complete = source.match(/\.query\(`(UPDATE dbo\.LeadOutbox SET Status[\s\S]*?)`\)/)?.[1];
  const purge = source.match(/\.query\(`(DELETE TOP \(100\) FROM dbo\.LeadOutbox[\s\S]*?)`\)/)?.[1];
  assert.ok(claim, "claim query not found");
  assert.ok(complete, "completion query not found");
  assert.ok(purge, "retention query not found");
  const sql = `
    SET XACT_ABORT ON;
    SET NOCOUNT ON;
    SET LOCK_TIMEOUT 5000;
    BEGIN TRANSACTION;
    ${schema}
    DECLARE @id varchar(36) = '12345678-1234-4abc-8abc-123456789abc';
    DECLARE @lease uniqueidentifier = NEWID();
    DECLARE @oldLease uniqueidentifier = @lease;
    DECLARE @status varchar(16) = 'delivered', @http int = 201, @delay int = 0;
    INSERT INTO ${table} (SubmissionId, Payload, PayloadHash, Status)
      VALUES (@id, N'{}', HASHBYTES('SHA2_256', 'test'), 'pending');
    SET XACT_ABORT OFF;
    BEGIN TRY
      INSERT INTO ${table} (SubmissionId, Payload, PayloadHash, Status)
        VALUES (@id, N'{}', HASHBYTES('SHA2_256', 'test'), 'pending');
      THROW 50005, 'Duplicate identifier was accepted', 1;
    END TRY
    BEGIN CATCH
      IF ERROR_NUMBER() NOT IN (2601, 2627) THROW;
    END CATCH
    SET XACT_ABORT ON;
    ${claim.replaceAll("dbo.LeadOutbox", table)}
    IF NOT EXISTS (SELECT 1 FROM ${table} WHERE Status = 'leased' AND Attempts = 1 AND LeaseId = @lease)
      THROW 50001, 'Initial claim failed', 1;
    UPDATE ${table} SET LeaseUntilUtc = DATEADD(second, -1, SYSUTCDATETIME()) WHERE SubmissionId = @id;
    SET @lease = NEWID();
    ${claim.replaceAll("dbo.LeadOutbox", table)}
    IF NOT EXISTS (SELECT 1 FROM ${table} WHERE Status = 'leased' AND Attempts = 2 AND LeaseId = @lease)
      THROW 50002, 'Expired lease claim failed', 1;
    DECLARE @newLease uniqueidentifier = @lease;
    SET @lease = @oldLease;
    ${complete.replaceAll("dbo.LeadOutbox", table)}
    IF @@ROWCOUNT <> 0 THROW 50003, 'Stale lease updated a record', 1;
    SET @lease = @newLease;
    ${complete.replaceAll("dbo.LeadOutbox", table)}
    IF @@ROWCOUNT <> 1 THROW 50004, 'Active lease did not complete', 1;
    UPDATE ${table} SET UpdatedAtUtc = DATEADD(month, -25, SYSUTCDATETIME()) WHERE SubmissionId = @id;
    INSERT INTO ${table} (SubmissionId, Payload, PayloadHash, Status, UpdatedAtUtc, LeaseId, LeaseUntilUtc)
      VALUES ('expired-lease', N'{}', HASHBYTES('SHA2_256', 'test'), 'leased', DATEADD(month, -25, SYSUTCDATETIME()), NEWID(), DATEADD(second, -1, SYSUTCDATETIME())),
             ('active-lease', N'{}', HASHBYTES('SHA2_256', 'test'), 'leased', DATEADD(month, -25, SYSUTCDATETIME()), NEWID(), DATEADD(second, 120, SYSUTCDATETIME()));
    ${purge.replaceAll("dbo.LeadOutbox", table)}
    IF EXISTS (SELECT 1 FROM ${table} WHERE SubmissionId IN (@id, 'expired-lease'))
      THROW 50006, 'Expired records were not purged', 1;
    IF NOT EXISTS (SELECT 1 FROM ${table} WHERE SubmissionId = 'active-lease')
      THROW 50007, 'Active lease was purged', 1;
    ROLLBACK TRANSACTION;
  `;
  const result = spawnSync("SQLCMD.EXE", [
    "-S", ".\\SQLEXPRESS", "-E", "-C", "-d", "tempdb", "-b", "-t", "20", "-y", "64", "-w", "256", "-Q", sql,
  ], { encoding: "utf8", timeout: 30000 });
  assert.equal(result.status, 0, result.stderr || result.stdout || result.error?.message);
});
