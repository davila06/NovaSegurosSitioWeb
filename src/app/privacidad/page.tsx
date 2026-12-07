import type { Metadata } from "next";
import PrivacyPolicy20261206 from "./2026-12-06/policy";

export const metadata: Metadata = {
  title: "Política de Privacidad — NovaSeguros",
  description: "Conoce cómo NovaSeguros recopila, usa y protege tus datos personales conforme a la Ley N.° 8968 de Costa Rica.",
  robots: { index: true, follow: true },
};

export default function PrivacidadPage() {
  return <PrivacyPolicy20261206 />;
}
