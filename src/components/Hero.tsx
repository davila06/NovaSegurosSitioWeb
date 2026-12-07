"use client";

import { ArrowRight, MessageCircle } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { waLink } from "@/lib/wa";

export default function Hero() {
  const { t, lang } = useLang();

  return (
    <section className="relative min-h-[85vh] flex items-center overflow-hidden bg-navy">
      <div aria-hidden="true" className="absolute -top-32 right-0 h-[600px] w-[600px] rounded-full bg-gold/5 blur-[120px] pointer-events-none" />
      <div className="relative mx-auto w-full max-w-7xl px-6 lg:px-10 pt-36 pb-24">
        <div className="max-w-3xl">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-8 h-px bg-gold" />
            <span className="text-gold text-xs tracking-[0.25em] uppercase font-medium">{t.hero.eyebrow}</span>
          </div>
          <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-light leading-[1.08] text-cream mb-8">
            {t.hero.headline.split("\n")[0]}<br />
            <span className="text-gold-gradient font-semibold">{t.hero.headline.split("\n")[1]}</span>
          </h1>
          <p className="text-silver text-lg lg:text-xl leading-relaxed max-w-xl mb-10">{t.hero.sub}</p>
          <div className="flex flex-col sm:flex-row items-start gap-4">
            <a href="#quote" className="inline-flex items-center gap-3 bg-gold hover:bg-gold-light text-navy-deep text-sm font-bold px-8 py-4 rounded-sm transition-colors">
              {t.hero.cta1}<ArrowRight size={16} />
            </a>
            <a href={waLink(lang, "hero")} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-3 border border-gold/30 hover:border-gold/60 text-cream text-sm font-medium px-8 py-4 rounded-sm transition-colors">
              <MessageCircle size={16} className="text-gold" />{t.hero.cta2}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
