import type { Metadata } from "next";
import PrivacyPolicy20261206 from "./policy";

export const metadata: Metadata = {
  title: "Política de Privacidad 2026-12-06 — NovaSeguros",
  robots: { index: false, follow: true },
};

export default function ArchivedPrivacyPage() {
  return <PrivacyPolicy20261206 archived />;
}
