import type { Metadata } from "next";
import PrivacyPolicy202605 from "./policy";

export const metadata: Metadata = {
  title: "Política de Privacidad 2026-05 — NovaSeguros",
  robots: { index: false, follow: true },
};

export default function ArchivedPrivacyPage() {
  return <PrivacyPolicy202605 archived />;
}
