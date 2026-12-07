"use client";

import { useLang } from "@/lib/i18n";

export default function HowItWorks() {
  const { t } = useLang();
  const h = t.howItWorks;

  return (
    <section id="how-it-works" className="py-24 lg:py-32 bg-navy">
      <div className="max-w-7xl mx-auto px-6 lg:px-10">
        <p className="text-gold text-xs tracking-[0.25em] uppercase font-medium mb-5">{h.eyebrow}</p>
        <h2 className="font-display text-5xl lg:text-6xl font-light text-cream mb-12">
          {h.headline.split("\n")[0]}<br />
          <span className="text-gold-gradient font-semibold">{h.headline.split("\n")[1]}</span>
        </h2>
        <div className="grid md:grid-cols-3 gap-8">
          {h.steps.map(step => (
            <article key={step.num} className="border-t border-gold/30 pt-6">
              <span className="text-gold text-sm">{step.num}</span>
              <h3 className="font-display text-2xl text-cream mt-4 mb-3">{step.title}</h3>
              <p className="text-silver text-sm leading-relaxed">{step.desc}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
