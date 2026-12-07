import { createHash, timingSafeEqual } from "node:crypto";
import { isLeadSubmission } from "./contract.js";

function authorized(provided, expected) {
  if (!expected || expected.length < 32 || !provided) return false;
  const digest = value => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(expected), digest(provided));
}

export async function receiveLead(request, context, store, secret) {
  if (!authorized(request.headers.get("x-lead-ingest-secret"), secret)) return { status: 401 };
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > 16384) return { status: 413 };
  let lead;
  try { lead = JSON.parse(text); } catch { return { status: 400 }; }
  if (!isLeadSubmission(lead)) return { status: 400 };
  try {
    const result = await store.insert(lead.externalSubmissionId, text);
    if (result === "conflict") return { status: 409 };
    if (result !== "created" && result !== "replay") throw new Error("Unexpected persistence result");
    return { status: 202, jsonBody: { accepted: true } };
  } catch {
    context.error("LEAD_PERSISTENCE_FAILED");
    return { status: 503, jsonBody: { accepted: false } };
  }
}
