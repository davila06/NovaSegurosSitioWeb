import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import ts from "typescript";
import { NextRequest } from "next/server.js";
import { isLeadSubmission } from "../azure-leads/src/contract.js";
import { classifyDelivery, processOne } from "../azure-leads/src/processor.js";
import { receiveLead } from "../azure-leads/src/receiver.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
function loadTs(relativePath, overrides = {}) {
  const filename = path.resolve(root, relativePath);
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loadedModule = { exports: {} };
  const localRequire = createRequire(filename);
  vm.compileFunction(compiled, ["require", "module", "exports"], { filename })(
    name => overrides[name] ?? localRequire(name), loadedModule, loadedModule.exports,
  );
  return loadedModule.exports;
}

const contract = { isLeadSubmission };
const leadModule = loadTs("src\\lib\\lead.ts", { "../../azure-leads/src/contract": contract });
const route = loadTs("src\\app\\api\\leads\\route.ts", { "@/lib/lead": leadModule });
const client = loadTs("src\\lib\\lead-client.ts", { "../../azure-leads/src/contract": contract });

function validLead(reservation) {
  return {
    name: "Test User", email: "test@example.test", marketSegment: "b2c",
    preferredContactMethod: "email", source: "novaseguros-form", country: "CR",
    serviceInterest: "Membresía Elite", plan: "annual",
    externalSubmissionId: reservation.externalSubmissionId, consent: reservation.consent,
  };
}

test("signed reservations and durable receipt", async t => {
  const keys = ["LEAD_RESERVATION_SECRET", "LEAD_INGEST_SECRET", "LEAD_INGEST_URL"];
  const originalEnv = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const originalFetch = global.fetch;
  const originalError = console.error;
  t.after(() => {
    for (const key of keys) {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    }
    global.fetch = originalFetch;
    console.error = originalError;
  });
  console.error = () => {};
  for (const key of keys) delete process.env[key];
  assert.equal((await route.GET(new NextRequest("http://localhost/api/leads"))).status, 503);
  process.env.LEAD_RESERVATION_SECRET = "reservation-secret-for-testing-only-0000";
  process.env.LEAD_INGEST_SECRET = "ingestion-secret-for-testing-only-000000";
  process.env.LEAD_INGEST_URL = "https://example.test/api/intake";
  const reservationResponse = await route.GET(new NextRequest("http://localhost/api/leads"));
  assert.equal(reservationResponse.status, 200);
  assert.equal(reservationResponse.headers.get("cache-control"), "no-store");
  const reservation = await reservationResponse.json();
  const lead = validLead(reservation);
  assert.equal(isLeadSubmission({ ...lead, unexpected: true }), false);
  assert.equal(isLeadSubmission({ ...lead, marketSegment: "b2b", company: "Example Company", preferredContactMethod: "whatsapp", phone: "+506 8888-8888" }), true);
  let ip = 0;
  const post = (body, extraHeaders = {}) => new NextRequest("http://localhost/api/leads", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": `test-${++ip}`, ...extraHeaders },
    body: JSON.stringify(body),
  });
  const envelope = { lead, signature: reservation.signature };

  await t.test("rejects foreign origins, missing consent, and conditional fields", async () => {
    assert.equal((await route.POST(post(envelope, { origin: "http://localhost.evil.test" }))).status, 403);
    assert.equal((await route.POST(post({ ...envelope, lead: { ...lead, consent: { ...lead.consent, accepted: false } } }))).status, 422);
    assert.equal((await route.POST(post({ ...envelope, lead: { ...lead, marketSegment: "b2b" } }))).status, 422);
    assert.equal((await route.POST(post({ ...envelope, lead: { ...lead, preferredContactMethod: "whatsapp" } }))).status, 422);
    assert.equal((await route.POST(post({ ...envelope, signature: "0".repeat(64) }))).status, 422);
    assert.equal((await route.POST(post({ ...envelope, _hp: "filled" }))).status, 422);
    const expired = { ...lead, consent: { ...lead.consent, acceptedAtUtc: "2020-01-01T00:00:00.000Z" } };
    assert.equal((await route.POST(post({ lead: expired, signature: leadModule.signReservation(expired) }))).status, 422);
  });

  await t.test("accepts only a confirmed durable receipt and forwards the exact contract", async () => {
    let sent;
    global.fetch = async (url, options) => {
      assert.equal(String(url), "https://example.test/api/intake");
      assert.equal(options.headers["X-Lead-Ingest-Secret"], process.env.LEAD_INGEST_SECRET);
      sent = JSON.parse(options.body);
      return new Response(null, { status: 202 });
    };
    const response = await route.POST(post(envelope));
    assert.equal(response.status, 202);
    assert.deepEqual(sent, lead);
    assert.equal(isLeadSubmission(sent), true);
    global.fetch = async () => new Response(null, { status: 201 });
    assert.equal((await route.POST(post(envelope))).status, 503);
    global.fetch = async () => new Response(null, { status: 409 });
    assert.equal((await route.POST(post(envelope))).status, 409);
    global.fetch = async () => { throw new Error("offline"); };
    assert.equal((await route.POST(post(envelope))).status, 503);
  });
});

test("browser retries preserve the original payload, identifier and consent time", async t => {
  const originalFetch = global.fetch;
  const originalStorage = Object.getOwnPropertyDescriptor(global, "localStorage");
  const values = new Map();
  Object.defineProperty(global, "localStorage", { configurable: true, writable: true, value: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  } });
  t.after(() => {
    global.fetch = originalFetch;
    if (originalStorage) Object.defineProperty(global, "localStorage", originalStorage);
    else delete global.localStorage;
  });
  const reservation = {
    externalSubmissionId: randomUUID(),
    consent: { accepted: true, policyVersion: "2026-12-06", acceptedAtUtc: new Date().toISOString() },
    signature: "a".repeat(64),
  };
  const bodies = [];
  let gets = 0;
  global.fetch = async (_url, options) => {
    if (options.method === "GET") { gets++; return Response.json(reservation); }
    bodies.push(options.body);
    if (bodies.length === 1) throw new Error("response lost");
    return new Response(null, { status: 202 });
  };
  const original = {
    name: "Test User", email: "test@example.test", marketSegment: "b2c",
    preferredContactMethod: "email", source: "novaseguros-form",
  };
  await assert.rejects(client.sendLead("pending", original));
  assert.ok(values.has("pending"));
  await client.sendLead("pending", { ...original, name: "Changed User" });
  assert.equal(gets, 1);
  assert.equal(bodies[0], bodies[1]);
  assert.equal(JSON.parse(bodies[1]).lead.name, "Test User");
  assert.equal(values.has("pending"), false);
});

test("Azure reception acknowledges only persisted or identical submissions", async () => {
  const secret = "ingestion-secret-for-testing-only-000000";
  const lead = validLead({
    externalSubmissionId: randomUUID(),
    consent: { accepted: true, policyVersion: "2026-12-06", acceptedAtUtc: new Date().toISOString() },
  });
  const text = JSON.stringify(lead);
  const request = (body = text, key = secret) => ({
    headers: new Headers({ "x-lead-ingest-secret": key }),
    text: async () => body,
  });
  const events = [];
  const context = { error: (...args) => events.push(args) };
  let stored;
  const store = { insert: async (id, payload) => { stored = [id, payload]; return "created"; } };
  assert.equal((await receiveLead(request(text, "wrong"), context, store, secret)).status, 401);
  assert.equal((await receiveLead(request(JSON.stringify({ ...lead, consent: { ...lead.consent, accepted: false } })), context, store, secret)).status, 400);
  assert.equal((await receiveLead(request(), context, store, secret)).status, 202);
  assert.deepEqual(stored, [lead.externalSubmissionId, text]);
  assert.equal((await receiveLead(request(), context, { insert: async () => "replay" }, secret)).status, 202);
  assert.equal((await receiveLead(request(), context, { insert: async () => "conflict" }, secret)).status, 409);
  assert.equal((await receiveLead(request(), context, { insert: async () => { throw new Error("database down"); } }, secret)).status, 503);
  assert.deepEqual(events, [["LEAD_PERSISTENCE_FAILED"]]);
});

test("queue only marks 201 as delivered and isolates permanent failures", async () => {
  assert.equal(classifyDelivery(201), "delivered");
  assert.equal(classifyDelivery(200), "review");
  assert.equal(classifyDelivery(400), "review");
  assert.equal(classifyDelivery(409), "review");
  assert.equal(classifyDelivery(429), "retry");
  assert.equal(classifyDelivery(503), "retry");
  const item = { submissionId: randomUUID(), payload: '{"same":"body"}', attempts: 2, leaseId: randomUUID() };
  let result;
  const store = { claim: async () => item, complete: async (...args) => { result = args; return true; } };
  const log = () => {};
  await processOne({ store, deliver: async (body, id) => {
    assert.equal(body, item.payload);
    assert.equal(id, item.submissionId);
    throw new Error("timeout");
  }, log });
  assert.equal(result[1], "retry");
  assert.equal(result[3], 120);
  await processOne({ store, deliver: async () => ({ status: 409 }), log });
  assert.equal(result[1], "review");
  await processOne({ store, deliver: async () => ({ status: 429, retryAfterSeconds: 600 }), log });
  assert.equal(result[1], "retry");
  assert.equal(result[3], 600);
  await processOne({ store: { ...store, claim: async () => ({ ...item, attempts: 12 }) }, deliver: async () => ({ status: 503 }), log });
  assert.equal(result[1], "review");
});
