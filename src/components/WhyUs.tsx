"use client";

import { FileSearch, Handshake, RefreshCw } from "lucide-react";
import { useLang } from "@/lib/i18n";

export default function WhyUs() {
  const { lang } = useLang();
  const items = lang === "es" ? [
    { Icon: FileSearch, title: "Compara con claridad", text: "Te ayudamos a evaluar opciones y entender coberturas, límites y exclusiones." },
    { Icon: Handshake, title: "Acompañamiento en reclamos", text: "Te orientamos en el proceso y en la comunicación con la aseguradora." },
    { Icon: RefreshCw, title: "Protección que evoluciona", text: "Revisamos tus necesidades y opciones de cobertura cuando cambian tus circunstancias." },
  ] : [
    { Icon: FileSearch, title: "Compare with clarity", text: "We help you evaluate options and understand coverage, limits and exclusions." },
    { Icon: Handshake, title: "Claims guidance", text: "We guide you through the process and communication with the insurer." },
    { Icon: RefreshCw, title: "Protection that evolves", text: "We review your needs and coverage options as your circumstances change." },
  ];

  return (
    <section id="why-us" className="py-24 lg:py-32 bg-navy-deep">
      <div className="max-w-7xl mx-auto px-6 lg:px-10">
        <p className="text-gold text-xs tracking-[0.25em] uppercase font-medium mb-5">
          {lang === "es" ? "La experiencia NovaSeguros" : "The NovaSeguros experience"}
        </p>
        <h2 className="font-display text-5xl lg:text-6xl font-light text-cream mb-12">
          {lang === "es" ? "Asesoría que va" : "Advice that goes"}<br />
          <span className="text-gold-gradient font-semibold">{lang === "es" ? "más allá de la póliza" : "beyond the policy"}</span>
        </h2>
        <div className="grid md:grid-cols-3 gap-5">
          {items.map(({ Icon, title, text }) => (
            <article key={title} className="border border-gold/15 bg-white/[0.02] rounded-sm p-7">
              <Icon size={24} className="text-gold mb-6" />
              <h3 className="font-display text-2xl text-cream mb-3">{title}</h3>
              <p className="text-silver text-sm leading-relaxed">{text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
