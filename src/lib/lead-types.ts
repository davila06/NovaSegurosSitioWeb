export interface LeadSubmission {
  name: string;
  email: string;
  phone?: string;
  marketSegment: "b2b" | "b2c";
  preferredContactMethod: "email" | "phone" | "whatsapp";
  company?: string;
  source?: string;
  channel?: string;
  campaign?: string;
  country?: string;
  serviceInterest?: string;
  plan?: string;
  message?: string;
  externalSubmissionId: string;
  consent: {
    accepted: true;
    policyVersion: string;
    acceptedAtUtc: string;
  };
}

export type LeadDraft = Omit<LeadSubmission, "externalSubmissionId" | "consent">;
