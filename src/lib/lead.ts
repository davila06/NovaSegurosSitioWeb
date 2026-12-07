import { createHmac, timingSafeEqual } from "node:crypto";
import { isLeadSubmission } from "../../azure-leads/src/contract";
import type { LeadSubmission } from "./lead-types";

export const PRIVACY_POLICY_VERSION = "2026-12-06";

export function isLead(value: unknown): value is LeadSubmission {
  return isLeadSubmission(value);
}

function signatureFor(lead: Pick<LeadSubmission, "externalSubmissionId" | "consent">, secret: string): string {
  return createHmac("sha256", secret)
    .update(`${lead.externalSubmissionId}|${lead.consent.policyVersion}|${lead.consent.acceptedAtUtc}`)
    .digest("hex");
}

export function signReservation(lead: Pick<LeadSubmission, "externalSubmissionId" | "consent">): string {
  const secret = process.env.LEAD_RESERVATION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Reservation secret is not configured");
  return signatureFor(lead, secret);
}

export function verifyReservation(lead: LeadSubmission, signature: unknown): boolean {
  if (typeof signature !== "string" || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const supplied = Buffer.from(signature, "hex");
  const secrets = [process.env.LEAD_RESERVATION_SECRET, process.env.LEAD_RESERVATION_PREVIOUS_SECRET];
  return secrets.some(secret => {
    if (!secret || secret.length < 32) return false;
    const expected = Buffer.from(signatureFor(lead, secret), "hex");
    return timingSafeEqual(supplied, expected);
  });
}
