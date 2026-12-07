import type { LeadDraft, LeadSubmission } from "./lead-types";
import { isLeadSubmission } from "../../azure-leads/src/contract";

type Reservation = Pick<LeadSubmission, "externalSubmissionId" | "consent"> & { signature: string };
export interface PendingLead {
  lead: LeadSubmission;
  signature: string;
  _hp?: string;
}

export function getPendingLead(key: string): PendingLead | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  const pending: unknown = JSON.parse(raw);
  if (!pending || typeof pending !== "object" || !("lead" in pending) || !isLeadSubmission(pending.lead) ||
      !("signature" in pending) || typeof pending.signature !== "string" || !/^[0-9a-f]{64}$/.test(pending.signature)) {
    throw new Error("Stored submission is invalid");
  }
  return pending as PendingLead;
}

export async function sendLead(key: string, draft: LeadDraft, hp = ""): Promise<void> {
  let pending = getPendingLead(key);
  if (!pending) {
    const response = await fetch(`/api/leads?reservation=${crypto.randomUUID()}`, { method: "GET", cache: "no-store" });
    if (!response.ok) throw new Error("Could not reserve submission");
    const reservation = await response.json() as Reservation;
    pending = {
      lead: { ...draft, externalSubmissionId: reservation.externalSubmissionId, consent: reservation.consent },
      signature: reservation.signature,
      ...(hp ? { _hp: hp } : {}),
    };
    localStorage.setItem(key, JSON.stringify(pending));
  }
  const response = await fetch("/api/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(pending),
  });
  if (response.status !== 202) throw new Error(`Lead request failed: ${response.status}`);
  try {
    localStorage.removeItem(key);
  } catch {
    console.error("[leads] Could not clear the pending submission");
  }
}
