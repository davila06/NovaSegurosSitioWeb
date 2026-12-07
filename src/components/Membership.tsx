"use client";

import { useState } from "react";
import { ArrowRight, Check, Crown } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";

export default function Membership() {
  const { lang } = useLang();
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");
  const es = lang === "es";
  const features = es
    ? ["Asesor personal", "Acompañamiento en reclamos", "Revisión anual de coberturas", "Alertas de renovación"]
    : ["Personal advisor", "Claims guidance", "Annual coverage review", "Renewal reminders"];

  const requestInfo = () => {
    trackEvent("membership_inquiry", { billing });
    window.dispatchEvent(new CustomEvent("nova:elite-interest", { detail: { billing } }));
  };

  return (
    <section id="membership" className="py-24 lg:py-32 bg-navy-deep">
      <div className="max-w-6xl mx-auto px-6 lg:px-10 grid lg:grid-cols-2 gap-12 items-center">
        <div>
          <p className="flex items-center gap-2 text-gold text-xs tracking-[0.25em] uppercase font-medium mb-5">
            <Crown size={16} /> {es ? "Membresía Elite" : "Elite membership"}
          </p>
          <h2 className="font-display text-5xl lg:text-6xl font-light text-cream leading-tight mb-6">
            {es ? "Un acompañamiento" : "More personal"}<br />
            <span className="text-gold-gradient font-semibold">{es ? "más personal" : "support"}</span>
          </h2>
          <p className="text-silver leading-relaxed">
            {es ? "Una relación cercana para ayudarte a cuidar y revisar tu protección a lo largo del tiempo." : "A closer relationship to help you manage and review your protection over time."}
          </p>
        </div>
        <div className="border border-gold/25 bg-navy rounded-sm p-7 sm:p-9">
          <div role="group" aria-label={es ? "Plan de membresía" : "Membership plan"} className="flex gap-2 mb-7">
            {(["monthly", "annual"] as const).map(option => (
              <button key={option} type="button" aria-pressed={billing === option} onClick={() => setBilling(option)}
                className={`px-4 py-2 text-sm rounded-sm border transition-colors ${billing === option ? "bg-gold text-navy-deep border-gold" : "text-cream border-gold/25 hover:border-gold/60"}`}>
                {option === "monthly" ? (es ? "Mensual" : "Monthly") : (es ? "Anual" : "Annual")}
              </button>
            ))}
          </div>
          <p className="font-display text-4xl text-gold">{billing === "monthly" ? "₡5,000" : "₡4,000"} <span className="font-sans text-sm text-silver">{es ? "/ mes" : "/ month"}</span></p>
          <p className="text-silver text-sm mt-2">
            {billing === "annual"
              ? (es ? "Equivalente mensual del plan anual: ₡48,000 por año." : "Monthly equivalent of the annual plan: ₡48,000 per year.")
              : (es ? "Precio del plan mensual." : "Monthly plan price.")}
          </p>
          <ul className="space-y-3 my-7">
            {features.map(feature => <li key={feature} className="flex gap-3 text-cream/85 text-sm"><Check size={16} className="text-gold shrink-0" />{feature}</li>)}
          </ul>
          <p className="text-silver text-sm leading-relaxed mb-6">
            {es ? "La membresía no sustituye una póliza. Consulta con tu asesor las condiciones, exclusiones, forma de pago y cancelación antes de contratar." : "Membership does not replace an insurance policy. Ask your advisor about terms, exclusions, payment and cancellation before joining."}
          </p>
          <a href="#quote" onClick={requestInfo} className="inline-flex items-center gap-2 bg-gold hover:bg-gold-light text-navy-deep text-sm font-bold px-6 py-3 rounded-sm transition-colors">
            {es ? "Consultar sobre Elite" : "Ask about Elite"} <ArrowRight size={15} />
          </a>
        </div>
      </div>
    </section>
  );
}
