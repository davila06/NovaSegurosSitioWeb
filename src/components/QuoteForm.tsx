"use client";

import { useLang } from "@/lib/i18n";
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getPriceEstimate } from "@/lib/priceRanges";
import { trackEvent, trackLead } from "@/lib/analytics";
import { getUTM } from "@/lib/utm";
import { waLink } from "@/lib/wa";
import { getPendingLead, sendLead, type PendingLead } from "@/lib/lead-client";
import type { LeadDraft } from "@/lib/lead-types";
import {
  Send, ShieldCheck, ArrowRight, ArrowLeft,
  Car, Heart, Activity, Home, Plane, PawPrint, Building2, HelpCircle, Check,
} from "lucide-react";

// ─── Type icon map ─────────────────────────────────────────────────────────────
const TYPE_ICONS: Record<string, React.ElementType> = {
  Auto: Car, "Auto Insurance": Car,
  Vida: Heart, "Life": Heart,
  Salud: Activity, "Health": Activity,
  Hogar: Home, "Home": Home,
  Viaje: Plane, "Travel": Plane,
  Mascotas: PawPrint, "Pets": PawPrint,
  "Mi empresa": Building2, "My business": Building2,
  Otro: HelpCircle, "Other": HelpCircle,
};

// ─── Step header data ──────────────────────────────────────────────────────────
const STEPS = {
  es: ["¿Qué asegurar?", "Tus datos", "Detalles"],
  en: ["What to insure?", "Your details", "More info"],
};

// ─── Slide variants ────────────────────────────────────────────────────────────
const slideVariants = (dir: number) => ({
  initial: { x: dir * 28, opacity: 0 },
  animate: { x: 0, opacity: 1, transition: { type: "spring" as const, stiffness: 300, damping: 30 } },
  exit:    { x: dir * -28, opacity: 0, transition: { duration: 0.18 } },
});

// ─── Floating label input ─────────────────────────────────────────────────────
function FloatInput({
  id, type = "text", value, onChange, onBlur, label, error, valid, autoComplete, inputMode, maxLength,
}: {
  id: string; type?: string; value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  label: string;
  error?: string | null;
  valid?: boolean;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
}) {
  return (
    <div className="relative">
      <input
        id={id} type={type} placeholder=" "
        value={value}
        onChange={e => onChange(e.target.value)}
        onBlur={onBlur}
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        className={`peer w-full bg-navy/60 border text-cream text-sm px-4 pt-5 pb-2 pr-9 rounded-sm outline-none transition-all duration-300 ${
          error
            ? "border-red-500/60 focus:border-red-400"
            : valid
              ? "border-emerald-500/50 focus:border-emerald-400"
              : "border-gold/20 focus:border-gold/60"
        }`}
      />
      <label
        htmlFor={id}
        className="absolute left-4 text-[10px] tracking-[0.12em] uppercase pointer-events-none transition-all duration-200
                   top-3 text-silver/50
                   peer-placeholder-shown:top-3.5 peer-placeholder-shown:text-xs peer-placeholder-shown:text-silver/50
                   peer-focus:top-1.5 peer-focus:text-[10px] peer-focus:text-gold
                   peer-not-placeholder-shown:top-1.5 peer-not-placeholder-shown:text-[10px] peer-not-placeholder-shown:text-gold/70"
      >
        {label}
      </label>
      {/* Valid checkmark */}
      <AnimatePresence>
        {valid && !error && (
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 350, damping: 22 }}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center"
          >
            <Check size={10} className="text-emerald-400" />
          </motion.div>
        )}
      </AnimatePresence>
      {error && (
        <p className="text-[10px] text-red-400 mt-0.5 pl-1">{error}</p>
      )}
    </div>
  );
}

export default function QuoteForm() {
  const { t, lang } = useLang();
  const qf     = t.quote;
  const fields  = qf.fields;

  const [step,      setStep]      = useState(0);
  const [dir,       setDir]       = useState(1);          // slide direction
  const [submitted, setSubmitted] = useState(false);
  const [loading,   setLoading]   = useState(false);
  const [submitError, setSubmitError] = useState(false);
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState<PendingLead | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [hp,        setHp]        = useState(""); // honeypot — must stay empty
  const [quoteStarted, setQuoteStarted] = useState(false);
  const submitting = useRef(false);

  // ── localStorage autosave ──
  const [form, setForm] = useState<{
    name: string; phone: string; email: string; type: string; message: string;
    marketSegment: "b2b" | "b2c"; preferredContactMethod: "email" | "phone" | "whatsapp";
    company: string; eliteBilling?: "monthly" | "annual";
  }>({
    name: "", phone: "", email: "", type: "", message: "",
    marketSegment: "b2c", preferredContactMethod: "whatsapp", company: "",
  });
  const [draftReady, setDraftReady] = useState(false);
  const eliteBilling = form.eliteBilling;

  useEffect(() => {
    try {
      const saved = localStorage.getItem("nova_quote_draft");
      // Restoring browser-only storage after hydration prevents server/client mismatches.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setForm(previous => ({ ...previous, ...JSON.parse(saved) }));
    } catch {
      console.error("[quote] Could not restore draft");
    }
    try {
      const savedPending = getPendingLead("nova_quote_pending");
      if (savedPending) {
        setPending(savedPending);
        setStep(2);
      }
    } catch {
      console.error("[quote] Could not restore pending submission");
      setStorageError(true);
    }
    setDraftReady(true);
  }, []);

  useEffect(() => {
    if (!draftReady || submitted) return;
    try {
      localStorage.setItem("nova_quote_draft", JSON.stringify({ ...form, savedAt: Date.now() }));
    } catch {
      console.error("[quote] Could not save draft");
    }
  }, [form, draftReady, submitted]);

  // ── Field touched + inline validation ──
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const touch = (field: string) => setTouched(t => ({ ...t, [field]: true }));

  const validate = {
    name:  (v: string) => v.trim().length < 2 || v.trim().length > 160 ? (lang === "es" ? "Nombre inválido" : "Invalid name") : null,
    phone: (v: string) => (form.preferredContactMethod === "email" && !v.trim()) || (/^[\d\s+\-()]{7,64}$/.test(v) && (v.match(/\d/g)?.length ?? 0) >= 7 && (v.match(/\d/g)?.length ?? 0) <= 32) ? null : (lang === "es" ? "Teléfono inválido" : "Invalid phone"),
    email: (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) && v.trim().length <= 320 ? null : (lang === "es" ? "Correo requerido o inválido" : "Email required or invalid"),
  };

  const err = {
    name:  touched.name  ? validate.name(form.name)   : null,
    phone: touched.phone ? validate.phone(form.phone) : null,
    email: touched.email ? validate.email(form.email) : null,
  };

  // Listen for quiz-select event from Hero to prefill insurance type
  useEffect(() => {
    const handler = (e: Event) => {
      if (pending || storageError) { setStep(2); return; }
      const { type } = (e as CustomEvent<{ type: string }>).detail;
      setForm(f => ({ ...f, type }));
      // Jump past the type-selection step
      setDir(1);
      setStep(1);
    };
    window.addEventListener("nova:quiz-select", handler);
    return () => window.removeEventListener("nova:quiz-select", handler);
  }, [pending, storageError]);

  useEffect(() => {
    const handler = (e: Event) => {
      if (pending || storageError) { setStep(2); return; }
      const { billing } = (e as CustomEvent<{ billing: "monthly" | "annual" }>).detail;
      setForm(f => ({ ...f, type: lang === "es" ? "Otro" : "Other", eliteBilling: billing }));
      setSubmitted(false);
      setSubmitError(false);
      setDir(1);
      setStep(1);
    };
    window.addEventListener("nova:elite-interest", handler);
    return () => window.removeEventListener("nova:elite-interest", handler);
  }, [lang, pending, storageError]);

  const goNext = () => {
    if (step === 1) {
      setTouched({ name: true, phone: true, email: true });
      if (validate.name(form.name) || validate.phone(form.phone) || validate.email(form.email) ||
          (form.marketSegment === "b2b" && !form.company.trim())) return;
    }
    setDir(1);
    setStep(s => {
      const next = s + 1;
      if (next === 2) trackEvent("quote_step_2");
      return next;
    });
  };
  const goPrev = () => { setDir(-1); setStep(s => s - 1); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step !== 2 || submitting.current || storageError || (!pending && !consent)) return;
    submitting.current = true;
    setLoading(true);
    setSubmitError(false);
    try {
      const utm = getUTM();
      const draft: LeadDraft = pending?.lead ?? {
        name: form.name.trim(), email: form.email.trim(),
        marketSegment: form.marketSegment, preferredContactMethod: form.preferredContactMethod,
        ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
        ...(form.marketSegment === "b2b" ? { company: form.company.trim() } : {}),
        source: "novaseguros-form", country: "CR",
        ...(utm.utm_medium?.trim() ? { channel: utm.utm_medium.trim().slice(0, 100) } : {}),
        ...(utm.utm_campaign?.trim() ? { campaign: utm.utm_campaign.trim().slice(0, 120) } : {}),
        ...(eliteBilling ? { serviceInterest: "Membresía Elite", plan: eliteBilling } : form.type ? { serviceInterest: form.type } : {}),
        ...(form.message.trim() ? { message: form.message.trim() } : {}),
      };
      await sendLead("nova_quote_pending", draft, hp);
      try { localStorage.removeItem("nova_quote_draft"); } catch { console.error("[quote] Could not clear draft"); }
      trackEvent("quote_submitted", { insurance_type: form.type });
      trackLead({ type: form.type, source: "form" });
      setSubmitted(true);
    } catch {
      try { setPending(getPendingLead("nova_quote_pending")); } catch { console.error("[quote] Could not restore pending submission"); setStorageError(true); }
      setSubmitError(true);
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const steps = STEPS[lang as "es" | "en"] ?? STEPS.es;

  return (
    <section id="quote" className="py-28 lg:py-36 bg-navy relative overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-gold/20 to-transparent" />

      {/* Radial bg */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-[800px] h-[800px] rounded-full bg-gold/4 blur-[140px]" />
      </div>

      <div className="max-w-5xl mx-auto px-6 lg:px-10 relative z-10">
        <div className="grid lg:grid-cols-2 gap-14 items-start">
          {/* Left: text */}
          <div>
            <div className="flex items-center gap-3 mb-5">
              <div className="w-8 h-px bg-gold" />
              <span className="text-gold text-xs tracking-[0.25em] uppercase font-medium">{qf.eyebrow}</span>
            </div>
            <h2 className="font-display text-5xl lg:text-6xl font-light text-cream leading-tight mb-6 whitespace-pre-line">
              {qf.headline.split("\n")[0]}
              <br />
              <span className="text-gold-gradient font-semibold">{qf.headline.split("\n")[1]}</span>
            </h2>
            <p className="text-silver leading-relaxed mb-10">{qf.sub}</p>

            <div className="space-y-4">
              {qf.features.map((feat) => (
                <div key={feat} className="flex items-center gap-3">
                  <ShieldCheck size={16} className="text-gold shrink-0" />
                  <span className="text-silver text-sm">{feat}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right: multi-step form card */}
          <div className="bg-gradient-to-br from-slate/60 to-navy-deep border border-gold/20 rounded-sm p-8 lg:p-10 overflow-hidden">

            {submitted ? (
              /* ── Success ── */
              <div role="status" aria-live="polite" aria-atomic="true">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                className="relative flex flex-col items-center justify-center py-10 text-center overflow-hidden"
              >
                <div className="w-16 h-16 rounded-full bg-gold/15 border border-gold/30 flex items-center justify-center mb-6 relative z-10">
                  <ShieldCheck size={28} className="text-gold" />
                </div>
                <h3 className="font-display text-3xl text-cream font-semibold mb-3 relative z-10">
                  {lang === "es" ? "¡Listo!" : "All set!"}
                </h3>
                <p className="text-silver text-sm leading-relaxed max-w-xs relative z-10 mb-6">
                  {lang === "es"
                    ? "Recibimos tu solicitud para su gestión por un asesor."
                    : "We received your request for an advisor to handle."}
                </p>

              </motion.div>
              </div>
            ) : (
              <>
                {/* Step indicators */}
                <div className="flex items-center gap-2 mb-3">
                  {steps.map((label, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <div className={`flex items-center justify-center w-6 h-6 rounded-full text-[10px] font-bold transition-all duration-300
                                       ${i < step ? "bg-gold text-navy-deep" : i === step ? "bg-gold/20 border border-gold text-gold" : "bg-navy/60 border border-gold/15 text-silver/40"}`}>
                        {i < step ? "✓" : i + 1}
                      </div>
                      <span className={`text-[10px] tracking-[0.1em] uppercase hidden sm:inline transition-colors duration-300
                                         ${i === step ? "text-cream" : "text-silver/40"}`}>
                        {label}
                      </span>
                      {i < steps.length - 1 && (
                        <div className={`w-6 h-px mx-1 transition-all duration-300 ${i < step ? "bg-gold/50" : "bg-gold/15"}`} />
                      )}
                    </div>
                  ))}
                </div>
                {/* Progress % text */}
                <div className="flex items-center gap-2 mb-7">
                  <div className="flex-1 h-0.5 rounded-full bg-gold/10 overflow-hidden">
                    <motion.div
                      className="h-full rounded-full bg-linear-to-r from-gold-dark to-gold"
                      animate={{ width: `${Math.round((step / (steps.length - 1)) * 100)}%` }}
                      transition={{ duration: 0.4, ease: "easeOut" }}
                    />
                  </div>
                  <span className="text-[10px] text-silver/50 tabular-nums shrink-0">
                    {Math.round((step / (steps.length - 1)) * 100)}%
                  </span>
                </div>

                <form onSubmit={handleSubmit} noValidate>
                  {eliteBilling && (
                    <div className="mb-5 flex items-center justify-between gap-3 rounded-sm border border-gold/30 bg-gold/5 p-3 text-sm text-cream">
                      <span>{lang === "es" ? `Consulta sobre Elite · ${eliteBilling === "annual" ? "plan anual" : "plan mensual"}` : `Elite inquiry · ${eliteBilling === "annual" ? "annual plan" : "monthly plan"}`}</span>
                      <button type="button" disabled={!!pending || loading} onClick={() => setForm(f => ({ ...f, eliteBilling: undefined }))} className="text-gold underline disabled:opacity-40">
                        {lang === "es" ? "Quitar" : "Remove"}
                      </button>
                    </div>
                  )}
                  {/* ARIA live region — announces current step to screen readers */}
                  <div aria-live="polite" aria-atomic="true" className="sr-only">
                    {steps[step]}
                  </div>
                  {/* Honeypot — invisible to humans; bots fill it in */}
          <input
            aria-hidden="true"
            tabIndex={-1}
            type="text"
            name="_hp"
            value={hp}
            onChange={e => setHp(e.target.value)}
            style={{ position: "absolute", opacity: 0, pointerEvents: "none", width: 0, height: 0 }}
            autoComplete="off"
          />
          <AnimatePresence mode="wait" custom={dir}>
                    {/* ── Step 0: Insurance type cards ── */}
                    {step === 0 && (
                      <motion.div key="step0" variants={slideVariants(dir)} initial="initial" animate="animate" exit="exit">
                        <p className="text-cream text-sm font-medium mb-5">
                          {lang === "es" ? "¿Qué quieres asegurar?" : "What would you like to insure?"}
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6">
                          {fields.typeOptions.map((opt) => {
                            const Icon = TYPE_ICONS[opt] ?? HelpCircle;
                            return (
                              <button
                                key={opt} type="button"
                                onClick={() => {
                                  setForm(f => ({ ...f, type: opt }));
                                  trackEvent("quote_start", { insurance_type: opt });
                                  goNext();
                                }}
                                className={`flex flex-col items-center gap-2 p-3.5 rounded-sm border transition-all duration-200 group
                                            ${form.type === opt
                                              ? "border-gold/60 bg-gold/10 text-gold"
                                              : "border-gold/15 hover:border-gold/40 hover:bg-gold/5 text-silver/60 hover:text-cream"}`}
                              >
                                <Icon size={20} className="transition-transform duration-200 group-hover:scale-110" />
                                <span className="text-[10px] font-medium text-center leading-tight">{opt}</span>
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}

                    {/* ── Step 1: Personal data ── */}
                    {step === 1 && (
                      <motion.div key="step1" variants={slideVariants(dir)} initial="initial" animate="animate" exit="exit" className="space-y-4 mb-6">
                        {/* Price estimate badge */}
                        {form.type && getPriceEstimate(form.type, lang as "es" | "en") && (
                          <motion.div
                            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
                            className="flex items-center justify-between bg-gold/8 border border-gold/20 rounded-sm px-4 py-2.5 mb-2"
                          >
                            <span className="text-silver/70 text-xs">{lang === "es" ? "Estimado para tu plan" : "Estimated for your plan"}</span>
                            <span className="text-gold font-semibold text-sm">{getPriceEstimate(form.type, lang as "es" | "en")}</span>
                          </motion.div>
                        )}
                        <FloatInput id="f-name"  label={fields.name}  value={form.name}  onChange={v => {
                          if (!quoteStarted && v.trim()) { setQuoteStarted(true); trackEvent("quote_started"); }
                          setForm(f => ({ ...f, name: v }));
                        }}  onBlur={() => touch("name")}  error={err.name}  valid={touched.name  && !err.name  && form.name.trim().length >= 2} autoComplete="name" maxLength={160} />
                        <div>
                          <label htmlFor="f-segment" className="block text-silver text-xs mb-2">{lang === "es" ? "La consulta es para" : "This inquiry is for"}</label>
                          <select id="f-segment" value={form.marketSegment} onChange={e => setForm(f => ({ ...f, marketSegment: e.target.value as "b2b" | "b2c" }))} className="w-full bg-navy border border-gold/20 text-cream text-sm p-3 rounded-sm">
                            <option value="b2c">{lang === "es" ? "Una persona o familia" : "An individual or family"}</option>
                            <option value="b2b">{lang === "es" ? "Una empresa" : "A business"}</option>
                          </select>
                        </div>
                        {form.marketSegment === "b2b" && (
                          <FloatInput id="f-company" label={lang === "es" ? "Nombre de la empresa" : "Company name"} value={form.company} onChange={v => setForm(f => ({ ...f, company: v }))} autoComplete="organization" maxLength={200} />
                        )}
                        <div>
                          <label htmlFor="f-contact-method" className="block text-silver text-xs mb-2">{lang === "es" ? "¿Cómo prefieres que te contactemos?" : "How would you prefer to be contacted?"}</label>
                          <select id="f-contact-method" value={form.preferredContactMethod} onChange={e => setForm(f => ({ ...f, preferredContactMethod: e.target.value as "email" | "phone" | "whatsapp" }))} className="w-full bg-navy border border-gold/20 text-cream text-sm p-3 rounded-sm">
                            <option value="whatsapp">WhatsApp</option>
                            <option value="phone">{lang === "es" ? "Teléfono" : "Phone"}</option>
                            <option value="email">{lang === "es" ? "Correo electrónico" : "Email"}</option>
                          </select>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <FloatInput id="f-phone" type="tel" label={form.preferredContactMethod === "email" ? `${fields.phone} (${lang === "es" ? "opcional" : "optional"})` : fields.phone} value={form.phone} onChange={v => setForm(f => ({ ...f, phone: v }))} onBlur={() => touch("phone")} error={err.phone} valid={touched.phone && !err.phone && form.phone.length >= 7} autoComplete="tel" inputMode="tel" maxLength={64} />
                          {!touched.phone && !form.phone && (
                            <p className="text-[9px] text-silver/35 mt-0.5 pl-1">+506 XXXX-XXXX</p>
                          )}
                          <FloatInput id="f-email" type="email" label={fields.email} value={form.email} onChange={v => setForm(f => ({ ...f, email: v }))} onBlur={() => touch("email")} error={err.email} valid={touched.email && !err.email && form.email.includes("@")} autoComplete="email" maxLength={320} />
                        </div>
                      </motion.div>
                    )}

                    {/* ── Step 2: Message + submit ── */}
                    {step === 2 && (
                      <motion.div key="step2" variants={slideVariants(dir)} initial="initial" animate="animate" exit="exit" className="mb-6">
                        <div className="relative">
                          <textarea
                            id="f-message" rows={4} placeholder=" " maxLength={500}
                            value={form.message} disabled={!!pending || loading} onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                            className="peer w-full bg-navy/60 border border-gold/20 focus:border-gold/60
                                       text-cream text-sm px-4 pt-5 pb-2 rounded-sm outline-none transition-colors resize-none"
                          />
                          <label
                            htmlFor="f-message"
                            className="absolute left-4 text-[10px] tracking-[0.12em] uppercase pointer-events-none transition-all duration-200
                                       top-3 text-silver/50
                                       peer-placeholder-shown:top-3.5 peer-placeholder-shown:text-xs
                                       peer-focus:top-1.5 peer-focus:text-[10px] peer-focus:text-gold
                                       peer-not-placeholder-shown:top-1.5 peer-not-placeholder-shown:text-[10px] peer-not-placeholder-shown:text-gold/70"
                          >
                            {fields.message}
                          </label>
                        </div>
                        <div className="flex justify-end mt-1">
                          <span className={`text-[10px] tabular-nums transition-colors ${500 - form.message.length < 50 ? "text-amber-400" : "text-silver/30"}`}>
                            {500 - form.message.length}
                          </span>
                        </div>
                        {!pending && (
                          <label className="flex items-start gap-3 mt-5 text-sm text-silver">
                            <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 accent-gold" />
                            <span>{lang === "es" ? "Acepto el tratamiento de mis datos para atender esta solicitud, según la " : "I consent to my data being processed for this request under the "}
                              <a href="/privacidad" target="_blank" rel="noopener noreferrer" className="text-gold underline">{lang === "es" ? "política de privacidad" : "privacy policy"}</a>.
                            </span>
                          </label>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Navigation buttons */}
                  {storageError && (
                    <div role="alert" className="mb-5 rounded-sm border border-red-400/40 bg-red-950/20 p-4 text-sm text-cream">
                      <p>{lang === "es" ? "No podemos leer la solicitud guardada. Para evitar duplicados, contáctanos por WhatsApp o borra la solicitud guardada antes de iniciar otra." : "We cannot read the saved request. To avoid duplicates, contact us on WhatsApp or clear the saved request before starting another."}</p>
                      <a href={waLink(lang, "hero")} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-gold underline">{lang === "es" ? "Hablar por WhatsApp" : "Talk on WhatsApp"}</a>
                      <br />
                      <button type="button" onClick={() => {
                        const message = lang === "es" ? "La solicitud anterior podría haberse recibido. Iniciar otra puede duplicarla. ¿Deseas continuar?" : "The previous request may have been received. Starting another could duplicate it. Continue?";
                        if (!window.confirm(message)) return;
                        try {
                          localStorage.removeItem("nova_quote_pending");
                          setStorageError(false);
                          setPending(null);
                          setConsent(false);
                          setStep(1);
                        } catch { setSubmitError(true); }
                      }} className="mt-3 text-gold underline">{lang === "es" ? "Borrar solicitud guardada" : "Clear saved request"}</button>
                    </div>
                  )}
                  {pending && !storageError && (
                    <div role="status" className="mb-5 rounded-sm border border-gold/30 bg-gold/5 p-4 text-sm text-cream">
                      <p>{lang === "es" ? "No pudimos confirmar el resultado. Reintenta la solicitud original; podría haberse recibido." : "We could not confirm the result. Retry the original request; it may already have been received."}</p>
                      <p className="mt-2">{pending.lead.name} · {pending.lead.email}</p>
                      <button type="button" disabled={loading} onClick={() => {
                        const message = lang === "es" ? "La solicitud anterior podría haberse recibido. Iniciar otra puede duplicarla. ¿Deseas continuar?" : "The previous request may have been received. Starting another could duplicate it. Continue?";
                        if (!window.confirm(message)) return;
                        try {
                          localStorage.removeItem("nova_quote_pending");
                          setPending(null);
                          setConsent(false);
                          setSubmitError(false);
                          setStep(1);
                        } catch {
                          setSubmitError(true);
                        }
                      }} className="mt-3 text-gold underline disabled:opacity-40">{lang === "es" ? "Iniciar otra solicitud" : "Start another request"}</button>
                    </div>
                  )}
                  {submitError && (
                    <div role="alert" className="mb-5 rounded-sm border border-red-400/40 bg-red-950/20 p-4 text-sm text-cream">
                      <p>{lang === "es" ? "No pudimos confirmar el resultado. Tus datos siguen aquí; inténtalo de nuevo o contáctanos por WhatsApp." : "We could not confirm the result. Your details are still here; try again or contact us on WhatsApp."}</p>
                      <a href={waLink(lang, "hero")} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-gold underline">
                        {lang === "es" ? "Hablar por WhatsApp" : "Talk on WhatsApp"}
                      </a>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3 mt-2">
                    {step > 0 ? (
                      <button
                        type="button" onClick={goPrev} disabled={!!pending || loading}
                        className="flex items-center gap-2 text-silver/60 hover:text-cream text-sm transition-colors disabled:opacity-40"
                      >
                        <ArrowLeft size={14} /> {lang === "es" ? "Atrás" : "Back"}
                      </button>
                    ) : (
                      <span />
                    )}

                    {step < 2 ? (
                      <button
                        key="continue"
                        type="button"
                        onClick={e => { e.preventDefault(); goNext(); }}
                        disabled={step === 0 ? !form.type : step === 1 ? !form.name.trim() || !form.email.trim() || (form.preferredContactMethod !== "email" && !form.phone.trim()) || (form.marketSegment === "b2b" && !form.company.trim()) : false}
                        className="flex items-center gap-2 bg-gold hover:bg-gold-light text-navy-deep text-sm font-bold
                                   px-6 py-3 rounded-sm transition-all duration-300
                                   hover:shadow-[0_0_20px_rgba(201,168,76,0.35)]
                                   disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {lang === "es" ? "Continuar" : "Continue"} <ArrowRight size={14} />
                      </button>
                    ) : (
                      <button
                        key="submit"
                        type="submit" disabled={loading || !draftReady || storageError || (!pending && !consent)}
                        className="flex items-center gap-2 bg-gold hover:bg-gold-light text-navy-deep text-sm font-bold
                                   px-6 py-3 rounded-sm transition-all duration-300
                                   hover:shadow-[0_0_25px_rgba(201,168,76,0.4)]
                                   disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {loading
                          ? <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" /></svg>
                          : <Send size={14} />}
                        {loading ? (lang === "es" ? "Enviando…" : "Sending…") : pending ? (lang === "es" ? "Reintentar solicitud original" : "Retry original request") : fields.submit}
                      </button>
                    )}
                  </div>

                  <p className="text-silver text-xs text-center mt-5">
                    {fields.privacy}{" "}
                    <a href="/privacidad" className="text-gold underline">{lang === "es" ? "Política de privacidad" : "Privacy policy"}</a>
                  </p>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
