const fields = new Set([
  "name", "email", "phone", "marketSegment", "preferredContactMethod",
  "company", "source", "channel", "campaign", "country", "serviceInterest",
  "plan", "message", "externalSubmissionId", "consent",
]);

const isText = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const optionalText = (value, max) => value === undefined || isText(value, max);

/** @param {unknown} value */
export function isLeadSubmission(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const lead = /** @type {Record<string, unknown>} */ (value);
  if (Object.keys(lead).some(key => !fields.has(key))) return false;
  if (!isText(lead.name, 160) || !isText(lead.email, 320) ||
      typeof lead.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) return false;
  if (lead.marketSegment !== "b2b" && lead.marketSegment !== "b2c") return false;
  if (lead.preferredContactMethod !== "email" && lead.preferredContactMethod !== "phone" &&
      lead.preferredContactMethod !== "whatsapp") return false;
  if (!optionalText(lead.company, 200) || (lead.marketSegment === "b2b" && !isText(lead.company, 200))) return false;
  if (!optionalText(lead.phone, 64) ||
      (lead.preferredContactMethod !== "email" && (typeof lead.phone !== "string" || !/\d/.test(lead.phone))) ||
      (typeof lead.phone === "string" && (lead.phone.match(/\d/g) || []).length > 32)) return false;
  if (!optionalText(lead.source, 100) || !optionalText(lead.channel, 100) ||
      !optionalText(lead.campaign, 120) || !optionalText(lead.country, 100) ||
      !optionalText(lead.serviceInterest, 200) || !optionalText(lead.plan, 200) ||
      !optionalText(lead.message, 4000)) return false;
  if (typeof lead.externalSubmissionId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(lead.externalSubmissionId)) return false;
  if (!lead.consent || typeof lead.consent !== "object" || Array.isArray(lead.consent)) return false;
  const consent = /** @type {Record<string, unknown>} */ (lead.consent);
  if (Object.keys(consent).some(key => !["accepted", "policyVersion", "acceptedAtUtc"].includes(key))) return false;
  return consent.accepted === true && isText(consent.policyVersion, 100) &&
    typeof consent.acceptedAtUtc === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(consent.acceptedAtUtc) &&
    !Number.isNaN(Date.parse(consent.acceptedAtUtc));
}
