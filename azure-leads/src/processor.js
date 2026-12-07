const MAX_ATTEMPTS = 12;

export function classifyDelivery(status) {
  if (status === 201) return "delivered";
  if (status === 429 || status >= 500) return "retry";
  return "review";
}

export function retryDelaySeconds(attempts) {
  return Math.min(60 * 2 ** Math.max(0, attempts - 1), 6 * 60 * 60);
}

export async function processOne({ store, deliver, log }) {
  const item = await store.claim();
  if (!item) return false;
  let status = null;
  let outcome;
  let retryAfterSeconds = 0;
  try {
    const response = await deliver(item.payload, item.submissionId);
    status = response.status;
    retryAfterSeconds = response.retryAfterSeconds ?? 0;
    outcome = classifyDelivery(status);
  } catch {
    outcome = "retry";
  }
  if (outcome === "retry" && (item.attempts >= MAX_ATTEMPTS || retryAfterSeconds > 7 * 24 * 60 * 60)) outcome = "review";
  const delay = outcome === "retry" ? Math.max(retryDelaySeconds(item.attempts), retryAfterSeconds) : 0;
  const completed = await store.complete(item, outcome, status, delay);
  if (!completed) log("LEAD_LEASE_LOST", item.submissionId);
  else if (outcome === "review") log("LEAD_REVIEW_REQUIRED", item.submissionId, status);
  else if (outcome === "retry") log("LEAD_RETRY_SCHEDULED", item.submissionId, status);
  return true;
}
