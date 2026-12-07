import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isLead, PRIVACY_POLICY_VERSION, signReservation, verifyReservation } from "@/lib/lead";

const noStore = { "Cache-Control": "no-store" };
const requests = new Map<string, { count: number; resetAt: number }>();

function rateAllowed(req: NextRequest): boolean {
  const now = Date.now();
  if (requests.size > 500) {
    for (const [key, value] of requests) if (value.resetAt <= now) requests.delete(key);
  }
  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const entry = requests.get(ip);
  if (!entry || entry.resetAt <= now) {
    requests.set(ip, { count: 1, resetAt: now + 60000 });
    return true;
  }
  if (entry.count >= 5) return false;
  entry.count++;
  return true;
}

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  const allowed = process.env.NEXT_PUBLIC_SITE_URL ?? "https://novaseguros.cr";
  try {
    const expected = process.env.NODE_ENV === "production" ? new URL(allowed).origin : new URL(req.url).origin;
    if (origin) return origin === expected;
    if (referer) return new URL(referer).origin === expected;
    return true;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false }, { status: 403, headers: noStore });
  const reservation = {
    externalSubmissionId: randomUUID(),
    consent: {
      accepted: true as const,
      policyVersion: PRIVACY_POLICY_VERSION,
      acceptedAtUtc: new Date().toISOString(),
    },
  };
  try {
    const signature = signReservation(reservation);
    return NextResponse.json({ ...reservation, signature }, { headers: noStore });
  } catch {
    console.error("[leads] Reservation configuration unavailable");
    return NextResponse.json({ ok: false }, { status: 503, headers: noStore });
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false }, { status: 403, headers: noStore });
  if (!rateAllowed(req)) return NextResponse.json({ ok: false }, { status: 429, headers: { ...noStore, "Retry-After": "60" } });
  const length = req.headers.get("content-length");
  if (length && Number(length) > 16384) return NextResponse.json({ ok: false }, { status: 413, headers: noStore });
  let body: unknown;
  try {
    const text = await req.text();
    if (new TextEncoder().encode(text).length > 16384) return NextResponse.json({ ok: false }, { status: 413, headers: noStore });
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ ok: false }, { status: 400, headers: noStore });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ ok: false }, { status: 400, headers: noStore });
  }
  if (!process.env.LEAD_RESERVATION_SECRET || process.env.LEAD_RESERVATION_SECRET.length < 32) {
    console.error("[leads] Reservation configuration unavailable");
    return NextResponse.json({ ok: false }, { status: 503, headers: noStore });
  }
  const envelope = body as Record<string, unknown>;
  if (Object.keys(envelope).some(key => !["lead", "signature", "_hp"].includes(key)) ||
      envelope._hp || !isLead(envelope.lead) || !verifyReservation(envelope.lead, envelope.signature)) {
    return NextResponse.json({ ok: false }, { status: 422, headers: noStore });
  }
  const acceptedAt = Date.parse(envelope.lead.consent.acceptedAtUtc);
  if (acceptedAt > Date.now() + 300000 || acceptedAt < Date.now() - 730 * 24 * 60 * 60 * 1000) {
    return NextResponse.json({ ok: false, error: "reservation_expired" }, { status: 422, headers: noStore });
  }

  const rawUrl = process.env.LEAD_INGEST_URL;
  const secret = process.env.LEAD_INGEST_SECRET;
  let url: URL;
  try {
    if (!rawUrl || !secret || secret.length < 32) throw new Error("Missing configuration");
    url = new URL(rawUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
        url.pathname !== "/api/intake") throw new Error("Invalid URL");
  } catch {
    console.error("[leads] Ingestion configuration unavailable");
    return NextResponse.json({ ok: false }, { status: 503, headers: noStore });
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json", "X-Lead-Ingest-Secret": secret },
      body: JSON.stringify(envelope.lead),
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 202) return NextResponse.json({ ok: true }, { status: 202, headers: noStore });
    if (response.status === 409) {
      console.error("[leads] Idempotency conflict");
      return NextResponse.json({ ok: false, error: "conflict" }, { status: 409, headers: noStore });
    }
    console.error("[leads] Ingestion rejected request", response.status);
  } catch {
    console.error("[leads] Ingestion unavailable");
  }
  return NextResponse.json({ ok: false }, { status: 503, headers: noStore });
}
