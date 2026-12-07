import sql from "mssql";
import { createHash, randomUUID } from "node:crypto";

let connection;

async function pool() {
  if (!connection) {
    const { AZURE_SQL_SERVER: server, AZURE_SQL_DATABASE: database, AZURE_SQL_USER: user, AZURE_SQL_PASSWORD: password } = process.env;
    if (!server || !database || !user || !password) throw new Error("SQL configuration missing");
    connection = sql.connect({
      server, database, user, password,
      options: { encrypt: true, trustServerCertificate: false },
      pool: { max: 5, min: 0, idleTimeoutMillis: 30000 },
    }).catch(error => { connection = undefined; throw error; });
  }
  return connection;
}

export async function insert(submissionId, payload) {
  const db = await pool();
  const hash = createHash("sha256").update(payload, "utf8").digest();
  try {
    await db.request()
      .input("id", sql.VarChar(36), submissionId)
      .input("payload", sql.NVarChar(sql.MAX), payload)
      .input("hash", sql.Binary(32), hash)
      .query("INSERT INTO dbo.LeadOutbox (SubmissionId, Payload, PayloadHash, Status) VALUES (@id, @payload, @hash, 'pending')");
    return "created";
  } catch (error) {
    if (error?.number !== 2627 && error?.number !== 2601) throw error;
    const result = await db.request().input("id", sql.VarChar(36), submissionId)
      .query("SELECT PayloadHash FROM dbo.LeadOutbox WHERE SubmissionId = @id");
    const existing = result.recordset[0]?.PayloadHash;
    if (!existing) throw new Error("Idempotency record unavailable");
    return existing.equals(hash) ? "replay" : "conflict";
  }
}

export async function claim() {
  const db = await pool();
  const leaseId = randomUUID();
  const result = await db.request().input("lease", sql.UniqueIdentifier, leaseId).query(`
    ;WITH next_item AS (
      SELECT TOP (1) * FROM dbo.LeadOutbox WITH (UPDLOCK, READPAST, READCOMMITTEDLOCK)
      WHERE (Status = 'pending' AND NextAttemptAtUtc <= SYSUTCDATETIME())
         OR (Status = 'leased' AND LeaseUntilUtc < SYSUTCDATETIME())
      ORDER BY NextAttemptAtUtc, CreatedAtUtc
    )
    UPDATE next_item SET Status = 'leased', LeaseId = @lease,
      LeaseUntilUtc = DATEADD(second, 120, SYSUTCDATETIME()),
      Attempts = Attempts + 1, UpdatedAtUtc = SYSUTCDATETIME()
    OUTPUT inserted.SubmissionId, inserted.Payload, inserted.Attempts;
  `);
  const row = result.recordset[0];
  return row ? { submissionId: row.SubmissionId, payload: row.Payload, attempts: row.Attempts, leaseId } : null;
}

export async function complete(item, outcome, status, delaySeconds) {
  const db = await pool();
  const nextStatus = outcome === "retry" ? "pending" : outcome;
  const result = await db.request()
    .input("id", sql.VarChar(36), item.submissionId)
    .input("lease", sql.UniqueIdentifier, item.leaseId)
    .input("status", sql.VarChar(16), nextStatus)
    .input("http", sql.Int, status)
    .input("delay", sql.Int, delaySeconds)
    .query(`UPDATE dbo.LeadOutbox SET Status = @status, LastHttpStatus = @http,
      UpdatedAtUtc = SYSUTCDATETIME(), NextAttemptAtUtc = DATEADD(second, @delay, SYSUTCDATETIME()),
      LeaseId = NULL, LeaseUntilUtc = NULL
      WHERE SubmissionId = @id AND Status = 'leased' AND LeaseId = @lease`);
  return result.rowsAffected[0] === 1;
}

export async function purgeExpired() {
  const db = await pool();
  const result = await db.request().query(`DELETE TOP (100) FROM dbo.LeadOutbox
    OUTPUT deleted.SubmissionId, deleted.Status
    WHERE (Status IN ('pending', 'delivered', 'review')
      OR (Status = 'leased' AND LeaseUntilUtc < SYSUTCDATETIME()))
      AND UpdatedAtUtc < DATEADD(month, -24, SYSUTCDATETIME())`);
  return result.recordset;
}
