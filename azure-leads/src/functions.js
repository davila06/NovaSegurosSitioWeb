import { app } from "@azure/functions";
import { receiveLead } from "./receiver.js";
import { processOne } from "./processor.js";
import * as store from "./store.js";

app.http("receiveLead", {
  route: "intake",
  methods: ["POST"],
  authLevel: "anonymous",
  handler: (request, context) => receiveLead(request, context, store, process.env.LEAD_INGEST_SECRET),
});

function intakeConfiguration() {
  const key = process.env.NOVAFLOW_API_KEY;
  const rawUrl = process.env.NOVAFLOW_INTAKE_URL;
  if (!key || !rawUrl) throw new Error("NovaFlow configuration missing");
  const url = new URL(rawUrl);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      url.pathname !== "/api/leads/intake") throw new Error("Invalid NovaFlow URL");
  return { key, url: url.toString() };
}

app.timer("deliverLeads", {
  schedule: "0 * * * * *",
  handler: async (_timer, context) => {
    try {
      const expired = await store.purgeExpired();
      for (const item of expired) {
        if (item.Status !== "delivered") context.error("LEAD_EXPIRED_UNDELIVERED", { submissionId: item.SubmissionId });
      }
    } catch {
      context.error("LEAD_RETENTION_FAILED");
    }
    let config;
    try { config = intakeConfiguration(); }
    catch {
      context.error("LEAD_DELIVERY_CONFIGURATION_INVALID");
      return;
    }
    try {
      const deliver = async (payload, submissionId) => {
        const response = await fetch(config.url, {
          method: "POST",
          redirect: "error",
          headers: { "Content-Type": "application/json", "X-Api-Key": config.key, "Idempotency-Key": submissionId },
          body: payload,
          signal: AbortSignal.timeout(10000),
        });
        const retryAfter = response.headers.get("retry-after");
        let retryAfterSeconds = 0;
        if (retryAfter && /^\d+$/.test(retryAfter)) retryAfterSeconds = Number(retryAfter);
        else if (retryAfter && !Number.isNaN(Date.parse(retryAfter))) {
          retryAfterSeconds = Math.max(0, Math.ceil((Date.parse(retryAfter) - Date.now()) / 1000));
        }
        return { status: response.status, retryAfterSeconds };
      };
      const log = (code, id, status) => context.error(code, { submissionId: id, status });
      for (let i = 0; i < 20; i++) {
        if (!await processOne({ store, deliver, log })) break;
      }
      context.log("LEAD_QUEUE_HEARTBEAT");
    } catch {
      context.error("LEAD_QUEUE_PROCESSING_FAILED");
    }
  },
});
