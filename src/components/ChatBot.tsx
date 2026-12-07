"use client";

import { useState, useRef, useEffect, useCallback, useSyncExternalStore } from "react";
import Image from "next/image";
import { X, Send, Loader2, ArrowLeft, Star } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { waLink } from "@/lib/wa";
import { trackEvent } from "@/lib/analytics";
import { motion, AnimatePresence } from "framer-motion";
import { getPendingLead, sendLead } from "@/lib/lead-client";
import type { LeadDraft } from "@/lib/lead-types";

// ─── Types ────────────────────────────────────────────────────────────────────
type Role = "bot" | "user";
type Step =
  | "welcome"
  | "faq_menu"
  | "faq_answer"
  | "quote_type"
  | "quote_name"
  | "quote_phone"
  | "quote_email"
  | "quote_segment"
  | "quote_company"
  | "quote_method"
  | "quote_consent"
  | "quote_done";

interface Option {
  label: string;
  value: string;
}
interface Message {
  role: Role;
  text: string;
  options?: Option[];
  input?: "text" | "email" | "tel";
  inputPlaceholder?: string;
  stars?: boolean;
  privacyLink?: boolean;
}

// ─── Static data ──────────────────────────────────────────────────────────────
const FAQ: Record<"es" | "en", { q: string; a: string }[]> = {
  es: [
    { q: "¿Qué seguros ofrecen?", a: "Seguros de **Auto, Vida, Salud, Hogar, Viaje y Mascotas** para personas, y para empresas: PYMES, Flotillas, Riesgos Laborales, RC, Ciberseguridad y Equipo Electrónico." },
    { q: "¿Cuánto tarda una cotización?", a: "El tiempo depende del seguro y de la información necesaria. Un asesor te explicará los siguientes pasos." },
    { q: "¿En cuánto tiempo me contactan?", a: "Un asesor te contactará después de recibir tu solicitud. También puedes escribirnos por WhatsApp." },
    { q: "¿Están regulados por la SUGESE?", a: "Sí. NovaSeguros opera bajo supervisión de la **SUGESE** (Superintendencia General de Seguros de Costa Rica), garantizando la seguridad de tu póliza." },
    { q: "¿Puedo asegurar a toda mi familia?", a: "¡Claro! Tenemos planes familiares que cubren a todos los miembros del hogar con **una sola póliza** y beneficios preferenciales." },
    { q: "¿Qué diferencia a NovaSeguros?", a: "Te acompañamos para comparar opciones, entender tu cobertura y gestionar tus consultas." },
  ],
  en: [
    { q: "What insurance do you offer?", a: "We offer **Auto, Life, Health, Home, Travel and Pet** insurance for individuals, and for businesses: SME, Fleet, Workers' Comp, Liability, Cybersecurity and Electronic Equipment." },
    { q: "How long does a quote take?", a: "Timing depends on the insurance and information needed. An advisor will explain the next steps." },
    { q: "How soon will someone contact me?", a: "An advisor will contact you after receiving your request. You can also reach us on WhatsApp." },
    { q: "Are you regulated by SUGESE?", a: "Yes. NovaSeguros operates under **SUGESE** supervision (Costa Rica's General Insurance Superintendency), guaranteeing your policy's security." },
    { q: "Can I insure my whole family?", a: "Absolutely! We offer family plans covering all household members under **one policy** with preferential benefits." },
    { q: "What makes NovaSeguros different?", a: "We help you compare options, understand your coverage and manage your inquiries." },
  ],
};

const INS_TYPES: Record<"es" | "en", string[]> = {
  es: ["Auto", "Vida", "Salud", "Hogar", "Viaje", "Mascotas", "Empresa", "Otro"],
  en: ["Auto", "Life", "Health", "Home", "Travel", "Pets", "Business", "Other"],
};

// ─── Translations ──────────────────────────────────────────────────────────────
function useT(lang: "es" | "en") {
  const es = lang === "es";
  return {
    greeting: es
      ? "Soy **Nova**, tu asistente de NovaSeguros. 😊\n¿En qué te puedo ayudar hoy?"
      : "I'm **Nova**, your NovaSeguros assistant. 😊\nHow can I help you today?",
    rateUs:      es ? "¿Cómo calificarías tu experiencia con Nova? ⭐" : "How would you rate your experience with Nova? ⭐",
    ratedThanks: es ? "¡Muchas gracias! 🙏 Tu opinión nos ayuda a mejorar cada día." : "Thank you so much! 🙏 Your feedback helps us improve every day.",
    optFaq:     es ? "💬 Tengo una pregunta"       : "💬 I have a question",
    optQuote:   es ? "📋 Quiero cotizar"            : "📋 I want a quote",
    optAdvisor: es ? "🧑‍💼 Hablar con un asesor"     : "🧑‍💼 Talk to an advisor",
    faqTitle:   es ? "¿Sobre qué tema tienes dudas?" : "What topic do you have questions about?",
    moreFaq:    es ? "Ver otra pregunta"             : "See another question",
    contactAdv: es ? "📞 Contactar asesor"           : "📞 Contact advisor",
    backMenu:   es ? "← Volver al menú"              : "← Back to menu",
    quoteTypeQ: es ? "¿Qué tipo de seguro te interesa?" : "What type of insurance are you interested in?",
    quoteName:  es ? "¿Cuál es tu nombre completo?"  : "What's your full name?",
    quoteNamePH: es ? "Ana García"                   : "Jane Smith",
    quotePhone: es ? "¿Y tu número de teléfono?"     : "What's your phone number?",
    quotePhonePH: es ? "8888-8888"                   : "555-1234",
    quoteEmail: es ? "¿Cuál es tu correo electrónico?" : "What is your email address?",
    quoteEmailPH: es ? "ana@ejemplo.com"             : "jane@example.com",
    quoteSegment: es ? "¿La consulta es personal o para una empresa?" : "Is this inquiry for an individual or a business?",
    personal: es ? "Persona o familia" : "Individual or family",
    business: es ? "Empresa" : "Business",
    quoteCompany: es ? "¿Cuál es el nombre de la empresa?" : "What is the company name?",
    quoteMethod: es ? "¿Cómo prefieres que te contactemos?" : "How would you prefer to be contacted?",
    methodEmail: es ? "Correo electrónico" : "Email",
    methodPhone: es ? "Teléfono" : "Phone",
    quoteConsent: es ? "¿Aceptas el tratamiento de tus datos para atender esta solicitud según nuestra política de privacidad?" : "Do you consent to your data being processed for this request under our privacy policy?",
    acceptConsent: es ? "Acepto y envío mi solicitud" : "I agree and submit my request",
    privacy: es ? "Leer la política de privacidad" : "Read the privacy policy",
    sending:    es ? "Enviando tu solicitud…"        : "Sending your request…",
    doneTitle:  es ? "✅ ¡Solicitud recibida!"       : "✅ Request received!",
    doneBody:   es
      ? "Recibimos tu solicitud para su gestión por un asesor."
      : "We received your request for an advisor to handle.",
    failed: es ? "No pudimos confirmar el resultado. Reintenta la solicitud original; podría haberse recibido." : "We could not confirm the result. Retry the original request; it may already have been received.",
    retry: es ? "Volver a intentar" : "Try again",
    newLead: es ? "Iniciar otra solicitud" : "Start another request",
    duplicateWarning: es ? "La solicitud anterior podría haberse recibido. Iniciar otra puede duplicarla. ¿Deseas continuar?" : "The previous request may have been received. Starting another could duplicate it. Continue?",
    openChat:   es ? "Abrir chat"                    : "Open chat",
    closeChat:  es ? "Cerrar chat"                   : "Close chat",
    restart:    es ? "Hacer otra consulta"           : "New inquiry",
    backStep:   es ? "← Volver"                      : "← Back",
    advisorMsg: es
      ? "¡Perfecto! Contáctanos directamente por WhatsApp o llámanos:"
      : "Great! Reach us directly via WhatsApp or phone:",
    whatsapp:   es ? "📲 Abrir WhatsApp"             : "📲 Open WhatsApp",
    whatsappSent: es
      ? "✅ ¡Te abrimos WhatsApp! Si prefieres, también puedes volver al menú."
      : "✅ WhatsApp opened! You can also go back to the main menu.",
    bubble:     es ? "¡Hola! ¿En qué te ayudo?"     : "Hi! How can I help?",
    online:     es ? "En línea"                      : "Online",
    placeholder: es ? "Escribe aquí…"               : "Type here…",
    send:       es ? "Enviar"                        : "Send",
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function renderText(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br/>");
}

// ─── Extra helpers ────────────────────────────────────────────────────────────
function getTimeGreeting(es: boolean): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return es ? "¡Buenos días! ☀️" : "Good morning! ☀️";
  if (h >= 12 && h < 18) return es ? "¡Buenas tardes! 👋" : "Good afternoon! 👋";
  return es ? "¡Buenas noches! 🌙" : "Good evening! 🌙";
}

function formatTime(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function subscribeClock(callback: () => void) {
  const id = setInterval(callback, 60_000);
  return () => clearInterval(id);
}

function serverTime(): string {
  return "";
}

const INS_ICONS: Record<string, string> = {
  Auto: "🚗", Vida: "❤️", Life: "❤️", Salud: "🏥", Health: "🏥",
  Hogar: "🏠", Home: "🏠", Viaje: "✈️", Travel: "✈️",
  Mascotas: "🐾", Pets: "🐾", Empresa: "🏢", Business: "🏢",
  Otro: "✳️", Other: "✳️",
};

// ─── Component ────────────────────────────────────────────────────────────────
export default function ChatBot() {
  const { lang } = useLang();
  const t = useT(lang);
  const faq = FAQ[lang];
  const insTypes = INS_TYPES[lang];

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("welcome");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [leadData, setLeadData] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [quoteVisible, setQuoteVisible] = useState(false);
  const [botTyping, setBotTyping] = useState(false);
  const currentTime = useSyncExternalStore(subscribeClock, formatTime, serverTime);
  const [starRating, setStarRating] = useState<number | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const initialLang = useRef(lang);
  const submittingRef = useRef(false);

  // ── Auto-scroll ──
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ── Escape key closes drawer ──
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  // ── Session persistence — restore ──
  useEffect(() => {
    try {
      const raw = localStorage.getItem("nova_chat");
      const saved = raw ? JSON.parse(raw) as {
        messages: Message[]; step: Step; leadData: Record<string, string>; starRating: number | null; ts: number;
      } : null;
      const pending = getPendingLead("nova_chat_pending");
      const recent = saved && Date.now() - saved.ts < 24 * 60 * 60_000;
      if (saved && !recent) localStorage.removeItem("nova_chat");
      if (recent) {
        // Restore browser-only state after hydration.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMessages(saved.messages);
        setStep(saved.step);
        setLeadData(saved.leadData ?? {});
        setStarRating(saved.starRating ?? null);
      }
      if (pending) {
        const es = initialLang.current === "es";
        const previous = recent ? saved.messages.map(message => ({ ...message, options: undefined, input: undefined })) : [];
        setMessages([...previous, {
          role: "bot",
          text: `${es ? "No pudimos confirmar el resultado. Reintenta la solicitud original; podría haberse recibido." : "We could not confirm the result. Retry the original request; it may already have been received."}\n${pending.lead.name} · ${pending.lead.email}`,
          options: [
            { label: es ? "Reintentar solicitud original" : "Retry original request", value: "retry_lead" },
            { label: es ? "Iniciar otra solicitud" : "Start another request", value: "new_lead" },
            { label: es ? "Abrir WhatsApp" : "Open WhatsApp", value: "whatsapp" },
          ],
        }]);
        setStep("quote_done");
      } else if (recent && saved.step === "quote_done" && saved.messages.at(-1)?.text === (initialLang.current === "es" ? "Enviando tu solicitud…" : "Sending your request…")) {
        const es = initialLang.current === "es";
        setMessages([...saved.messages, {
          role: "bot",
          text: es ? "No pudimos confirmar el resultado. Una nueva solicitud podría duplicar la anterior." : "We could not confirm the result. A new request could duplicate the previous one.",
          options: [
            { label: es ? "Iniciar otra solicitud" : "Start another request", value: "new_lead" },
            { label: es ? "Abrir WhatsApp" : "Open WhatsApp", value: "whatsapp" },
          ],
        }]);
      }
    } catch {
      console.error("[chat] Could not restore the conversation or pending submission");
    }
  }, []);

  // ── Session persistence — save ──
  useEffect(() => {
    if (messages.length === 0) return;
    try {
      localStorage.setItem("nova_chat", JSON.stringify({ messages, step, leadData, starRating, ts: Date.now() }));
    } catch { console.error("[chat] Could not save conversation"); }
  }, [messages, step, leadData, starRating]);

  useEffect(() => {
    const quote = document.getElementById("quote");
    if (!quote) return;
    const observer = new IntersectionObserver(([entry]) => setQuoteVisible(entry.isIntersecting));
    observer.observe(quote);
    return () => observer.disconnect();
  }, []);

  // ── Helpers ──
  const push = useCallback((msg: Omit<Message, "role">) => {
    setMessages(prev => [...prev, { role: "bot", ...msg }]);
  }, []);

  // ── Async bot response with typing indicator ──
  const botSay = useCallback(async (msg: Omit<Message, "role">, delay = 700) => {
    setBotTyping(true);
    await new Promise<void>(r => setTimeout(r, delay));
    setBotTyping(false);
    setMessages(prev => [...prev, { role: "bot", ...msg }]);
  }, []);

  const pushUser = (text: string) => {
    setMessages(prev => [...prev, { role: "user", text }]);
  };

  const clearLastOptions = () => {
    setMessages(prev => {
      const copy = [...prev];
      const last = copy[copy.length - 1];
      if (last) copy[copy.length - 1] = { ...last, options: undefined, input: undefined };
      return copy;
    });
  };

  const showWelcome = async (delay = 350) => {
    setStep("welcome");
    setLeadData({});
    setInput("");
    setStarRating(null);
    const timeHello = getTimeGreeting(lang === "es");
    await botSay({
      text: `${timeHello}\n\n${t.greeting}`,
      options: [
        { label: t.optFaq, value: "faq" },
        { label: t.optQuote, value: "quote" },
        { label: t.optAdvisor, value: "advisor" },
      ],
    }, delay);
  };

  const focusInput = () => setTimeout(() => inputRef.current?.focus(), 80);

  const goBack = useCallback(async () => {
    setInput("");
    clearLastOptions();
    if (step === "quote_name") {
      setStep("quote_type");
      await botSay({
        text: t.quoteTypeQ,
        options: [
          ...insTypes.map(tp => ({ label: tp, value: `type_${tp}` })),
          { label: t.backMenu, value: "back" },
        ],
      }, 400);
    } else if (step === "quote_email") {
      setStep("quote_name");
      await botSay({ text: t.quoteName, input: "text", inputPlaceholder: t.quoteNamePH }, 400);
      focusInput();
    } else if (step === "quote_company") {
      setStep("quote_segment");
      await botSay({ text: t.quoteSegment, options: [{ label: t.personal, value: "segment_b2c" }, { label: t.business, value: "segment_b2b" }] }, 400);
    } else if (step === "quote_phone") {
      setStep("quote_method");
      await botSay({ text: t.quoteMethod, options: [{ label: t.methodEmail, value: "method_email" }, { label: t.methodPhone, value: "method_phone" }, { label: "WhatsApp", value: "method_whatsapp" }] }, 400);
    }
  }, [step, t, insTypes, botSay]);

  const showFaqMenu = async (delay = 600) => {
    setStep("faq_menu");
    await botSay({
      text: t.faqTitle,
      options: [
        ...faq.map((item, i) => ({ label: item.q, value: `faq_${i}` })),
        { label: t.backMenu, value: "back" },
      ],
    }, delay);
  };

  const askConsent = async () => {
    setStep("quote_consent");
    await botSay({ text: t.quoteConsent, privacyLink: true, options: [{ label: t.acceptConsent, value: "accept_consent" }, { label: t.backMenu, value: "back" }] });
  };

  // ── Submit lead ──
  const submitLead = async (data: Record<string, string>) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setStep("quote_done");
    setLeadData(data);
    clearLastOptions();
    setSubmitting(true);
    push({ text: t.sending });

    try {
      const saved = getPendingLead("nova_chat_pending");
      const draft: LeadDraft = saved?.lead ?? {
        name: data.name,
        email: data.email,
        marketSegment: data.marketSegment === "b2b" ? "b2b" : "b2c",
        preferredContactMethod: data.preferredContactMethod === "phone" ? "phone" : data.preferredContactMethod === "whatsapp" ? "whatsapp" : "email",
        ...(data.company ? { company: data.company } : {}),
        ...(data.phone ? { phone: data.phone } : {}),
        source: "novaseguros-chatbot", country: "CR",
        ...(data.type ? { serviceInterest: data.type } : {}),
      };
      await sendLead("nova_chat_pending", draft);
      trackEvent("chat_lead_submitted", { lang });
      setMessages(prev => {
        const copy = [...prev];
        copy[copy.length - 1] = { role: "bot", text: `${t.doneTitle}\n\n${t.doneBody}` };
        return copy;
      });
      push({ text: t.rateUs, stars: true });
      push({ text: "", options: [{ label: t.restart, value: "restart" }] });
    } catch {
      setMessages(prev => {
        const copy = [...prev];
        copy[copy.length - 1] = {
          role: "bot", text: t.failed,
          options: [{ label: t.retry, value: "retry_lead" }, { label: t.newLead, value: "new_lead" }, { label: t.whatsapp, value: "whatsapp" }],
        };
        return copy;
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // ── Option handler ──
  const handleOption = async (value: string, label: string) => {
    if (botTyping || submittingRef.current) return;
    if (value === "new_lead" && !window.confirm(t.duplicateWarning)) return;
    clearLastOptions();
    pushUser(label);

    // Universal handlers
    if (value === "back" || value === "restart") { await showWelcome(); return; }
    if (value === "back_faq") { await showFaqMenu(); return; }
    if (value === "retry_lead") { await submitLead(leadData); return; }
    if (value === "new_lead") {
      try {
        localStorage.removeItem("nova_chat_pending");
        await showWelcome();
      } catch {
        await botSay({ text: t.failed, options: [{ label: t.retry, value: "retry_lead" }, { label: t.newLead, value: "new_lead" }] });
      }
      return;
    }
    if (value === "whatsapp") {
      window.open(waLink(lang, "chatbot"), "_blank");
      await botSay({ text: t.whatsappSent, options: [{ label: t.backMenu, value: "back" }] });
      return;
    }
    if (value === "accept_consent" && step === "quote_consent") { await submitLead(leadData); return; }
    if (value === "quote") {
      try {
        const pending = getPendingLead("nova_chat_pending");
        if (pending) {
          setStep("quote_done");
          await botSay({
            text: `${t.failed}\n${pending.lead.name} · ${pending.lead.email}`,
            options: [{ label: t.retry, value: "retry_lead" }, { label: t.newLead, value: "new_lead" }, { label: t.whatsapp, value: "whatsapp" }],
          });
          return;
        }
      } catch {
        setStep("quote_done");
        await botSay({ text: t.failed, options: [{ label: t.newLead, value: "new_lead" }, { label: t.whatsapp, value: "whatsapp" }] });
        return;
      }
    }

    // Step-specific
    if (step === "welcome") {
      if (value === "faq") { await showFaqMenu(); }
      else if (value === "quote") {
        setStep("quote_type");
        await botSay({
          text: t.quoteTypeQ,
          options: [
            ...insTypes.map(tp => ({ label: tp, value: `type_${tp}` })),
            { label: t.backMenu, value: "back" },
          ],
        });
      } else if (value === "advisor") {
        await botSay({
          text: t.advisorMsg,
          options: [{ label: t.whatsapp, value: "whatsapp" }, { label: t.backMenu, value: "back" }],
        });
      }
    } else if (step === "faq_menu" || step === "faq_answer") {
      if (value.startsWith("faq_")) {
        const idx = parseInt(value.replace("faq_", ""), 10);
        setStep("faq_answer");
        await botSay({
          text: faq[idx].a,
          options: [
            { label: t.moreFaq, value: "back_faq" },
            { label: t.contactAdv, value: "advisor_from_faq" },
            { label: t.backMenu, value: "back" },
          ],
        });
      } else if (value === "advisor_from_faq") {
        await botSay({
          text: t.advisorMsg,
          options: [{ label: t.whatsapp, value: "whatsapp" }, { label: t.backMenu, value: "back" }],
        });
      }
    } else if (step === "quote_type") {
      if (value.startsWith("type_")) {
        const insType = value.replace("type_", "");
        setLeadData({ type: insType });
        setStep("quote_name");
        await botSay({ text: t.quoteName, input: "text", inputPlaceholder: t.quoteNamePH });
        focusInput();
      }
    } else if (step === "quote_segment") {
      if (value === "segment_b2c" || value === "segment_b2b") {
        const segment = value === "segment_b2b" ? "b2b" : "b2c";
        setLeadData(prev => ({ ...prev, marketSegment: segment, company: "" }));
        if (segment === "b2b") {
          setStep("quote_company");
          await botSay({ text: t.quoteCompany, input: "text", inputPlaceholder: t.quoteCompany });
          focusInput();
        } else {
          setStep("quote_method");
          await botSay({ text: t.quoteMethod, options: [{ label: t.methodEmail, value: "method_email" }, { label: t.methodPhone, value: "method_phone" }, { label: "WhatsApp", value: "method_whatsapp" }] });
        }
      }
    } else if (step === "quote_method") {
      if (value === "method_email" || value === "method_phone" || value === "method_whatsapp") {
        const method = value.replace("method_", "");
        setLeadData(prev => ({ ...prev, preferredContactMethod: method, phone: "" }));
        if (method === "email") await askConsent();
        else {
          setStep("quote_phone");
          await botSay({ text: t.quotePhone, input: "tel", inputPlaceholder: t.quotePhonePH });
          focusInput();
        }
      }
    }

  };

  // ── Text input handler ──
  const handleSend = async () => {
    const val = input.trim();
    if (!val || botTyping) return;
    setInput("");
    clearLastOptions();
    pushUser(val);

    if (step === "quote_name") {
      if (val.length < 2 || val.length > 160) {
        await botSay({ text: lang === "es" ? "Ingresa un nombre válido." : "Please enter a valid name.", input: "text", inputPlaceholder: t.quoteNamePH });
        return;
      }
      setLeadData(prev => ({ ...prev, name: val }));
      setStep("quote_email");
      await botSay({ text: t.quoteEmail, input: "email", inputPlaceholder: t.quoteEmailPH });
      focusInput();
    } else if (step === "quote_email") {
      if (val.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        await botSay({ text: lang === "es" ? "Ingresa un correo válido." : "Please enter a valid email address.", input: "email", inputPlaceholder: t.quoteEmailPH });
        return;
      }
      setLeadData(prev => ({ ...prev, email: val }));
      setStep("quote_segment");
      await botSay({ text: t.quoteSegment, options: [{ label: t.personal, value: "segment_b2c" }, { label: t.business, value: "segment_b2b" }] });
    } else if (step === "quote_company") {
      if (val.length > 200) {
        await botSay({ text: lang === "es" ? "El nombre de la empresa debe tener hasta 200 caracteres." : "The company name must be at most 200 characters.", input: "text", inputPlaceholder: t.quoteCompany });
        return;
      }
      setLeadData(prev => ({ ...prev, company: val }));
      setStep("quote_method");
      await botSay({ text: t.quoteMethod, options: [{ label: t.methodEmail, value: "method_email" }, { label: t.methodPhone, value: "method_phone" }, { label: "WhatsApp", value: "method_whatsapp" }] });
    } else if (step === "quote_phone") {
      const digits = val.match(/\d/g)?.length ?? 0;
      if (!/^[\d\s+\-()]{7,64}$/.test(val) || digits < 7 || digits > 32) {
        await botSay({ text: lang === "es" ? "Ingresa un teléfono válido." : "Please enter a valid phone number.", input: "tel", inputPlaceholder: t.quotePhonePH });
        return;
      }
      setLeadData(prev => ({ ...prev, phone: val }));
      await askConsent();
    }
  };

  const lastMsg = messages[messages.length - 1];
  const showInput = lastMsg?.input != null && !botTyping;
  const canGoBack = showInput && (step === "quote_name" || step === "quote_phone" || step === "quote_email" || step === "quote_company");
  const quoteStep = ({ quote_type: 1, quote_name: 2, quote_email: 3, quote_segment: 4, quote_company: 5, quote_method: 5, quote_phone: 6, quote_consent: 7, quote_done: 7 } as Record<string, number>)[step] ?? 0;
  const inQuote = quoteStep > 0;

  const handleStarClick = async (rating: number) => {
    if (starRating !== null) return;
    setStarRating(rating);
    setMessages(prev => {
      const copy = [...prev];
      for (let i = copy.length - 1; i >= 0; i--) {
        if (copy[i].stars) { copy[i] = { ...copy[i], stars: false }; break; }
      }
      return copy;
    });
    pushUser("⭐".repeat(rating));
    await botSay({ text: t.ratedThanks }, 500);
  };

  return (
    <>
      {/* ── Backdrop ── */}
      <div
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-300"
        style={{ opacity: open ? 1 : 0, pointerEvents: open ? "auto" : "none" }}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />

      {/* ── Floating trigger button + quick chips ── */}
      {!quoteVisible && !open && <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-2">
        <div className="relative">
          <button
            onClick={() => {
              setOpen(true);
              trackEvent("chat_opened");
              if (messages.length === 0 && !botTyping) void showWelcome();
            }}
            className={`relative w-14 h-14 rounded-full shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-all duration-200 overflow-hidden ${open ? "bg-gold" : "bg-white border-2 border-gold/30"}`}
            aria-label={open ? t.closeChat : t.openChat}
          >
            {open
              ? <X size={22} className="text-navy-deep relative z-10" />
              : <Image src="/imagenOficial.png" alt="NovaSeguros" fill className="object-contain p-1.5" unoptimized />}
          </button>
        </div>
      </div>}

      {/* ── Drawer panel ── */}
      <div
        className="fixed inset-y-0 right-0 z-50 flex flex-col w-full sm:w-[420px] bg-navy-deep border-l border-gold/15 shadow-2xl transition-transform duration-300 ease-in-out"
        style={{ transform: open ? "translateX(0)" : "translateX(100%)" }}
        aria-hidden={!open}
        inert={!open}
        role="dialog"
        aria-modal="true"
        aria-label={lang === "es" ? "Asistente Nova" : "Nova assistant"}
      >
        {/* Header */}
        <div className="bg-gradient-to-b from-[#0D0D0D] to-navy-deep border-b border-gold/10 px-5 py-4 flex flex-col shrink-0">
          <div className="flex items-center gap-4">
            {/* Circular avatar with online dot */}
            <div className="relative shrink-0">
              <div className="w-[52px] h-[52px] rounded-full bg-white shadow-[0_0_0_2px_rgba(201,168,76,0.35)] overflow-hidden">
                <Image src="/imagenOficial.png" alt="Nova" width={52} height={52} className="w-full h-full object-contain p-1" unoptimized />
              </div>
              <span className="absolute bottom-0.5 right-0.5 w-3 h-3 rounded-full bg-green-400 border-2 border-[#0D0D0D]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-display text-xl text-cream font-semibold leading-none tracking-wide">Nova</p>
              <p className="text-silver/60 text-xs mt-1.5 leading-none">
                NovaSeguros &middot; <span className="text-green-400 font-medium">{t.online}</span> &middot; {currentTime}
              </p>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-silver/50 hover:text-cream hover:bg-white/[0.08] transition-all shrink-0"
              aria-label={t.closeChat}
            >
              <X size={18} />
            </button>
          </div>
          {/* Quote progress bar */}
          {inQuote && (
            <div className="mt-3">
              <div className="flex justify-between text-[10px] text-silver/60 mb-1">
                <span>{lang === "es" ? "Cotización" : "Quote"}</span>
                <span>{lang === "es" ? `Paso ${quoteStep} de 7` : `Step ${quoteStep} of 7`}</span>
              </div>
              <div className="h-1 bg-navy-light/30 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gold rounded-full transition-all duration-500"
                  style={{ width: `${(quoteStep / 7) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Messages */}
        <div
          role="log"
          aria-live="polite"
          aria-label={lang === "es" ? "Mensajes del chat" : "Chat messages"}
          className="flex-1 overflow-y-auto px-5 py-5 space-y-4 bg-[#111111]">
          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex gap-2.5 nova-msg-in ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}
            >
              {/* Bot avatar */}
              {msg.role === "bot" && (
                <div className="w-8 h-8 rounded-full bg-white shadow-[0_0_0_1.5px_rgba(201,168,76,0.3)] overflow-hidden shrink-0 mt-0.5">
                  <Image src="/imagenOficial.png" alt="Nova" width={32} height={32} className="w-full h-full object-contain p-0.5" unoptimized />
                </div>
              )}
              <div className={`flex flex-col gap-2 min-w-0 flex-1 ${msg.role === "user" ? "items-end" : "items-start"}`}>
                {/* Bubble */}
                {msg.text && (
                  <div
                    className={`max-w-[88%] px-4 py-2.5 rounded-3xl text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-gradient-to-br from-gold to-gold-dark text-navy-deep rounded-tr-md font-medium shadow-[0_4px_15px_rgba(201,168,76,0.25)]"
                        : "bg-white/[0.06] text-cream border border-white/[0.08] rounded-tl-md"
                    }`}
                    {...(msg.role === "bot"
                      ? { dangerouslySetInnerHTML: { __html: renderText(msg.text) } }
                      : { children: msg.text }
                    )}
                  />
                )}
                {msg.privacyLink && (
                  <a href="/privacidad" target="_blank" rel="noopener noreferrer" className="text-sm text-gold underline">{t.privacy}</a>
                )}
                {/* Star rating widget */}
                {msg.stars && (
                  <div className="flex gap-1.5 mt-0.5 ml-0.5">
                    {[1, 2, 3, 4, 5].map(star => (
                      <button
                        key={star}
                        onClick={() => handleStarClick(star)}
                        disabled={starRating !== null}
                        className={`transition-transform hover:scale-125 disabled:cursor-default ${
                          star <= (starRating ?? 0) ? "text-gold" : "text-silver/30 hover:text-gold/60"
                        }`}
                        aria-label={`${star} ${lang === "es" ? "estrellas" : "stars"}`}
                      >
                        <Star size={24} fill={star <= (starRating ?? 0) ? "currentColor" : "none"} strokeWidth={1.5} />
                      </button>
                    ))}
                  </div>
                )}
                {/* Options — chips for insurance types, regular buttons for others */}
                {msg.options && (
                  <div className="flex flex-col gap-2 w-full">
                    {msg.options.some(o => o.value.startsWith("type_")) && (
                      <div className="grid grid-cols-2 gap-2">
                        {msg.options.filter(o => o.value.startsWith("type_")).map(opt => (
                          <button
                            key={opt.value}
                            onClick={() => handleOption(opt.value, opt.label)}
                            disabled={botTyping || submitting}
                            className="flex items-center gap-2 text-sm px-3 py-2.5 rounded-xl border border-gold/25 text-cream bg-navy-light/20 hover:bg-gold/15 hover:border-gold/50 transition-all disabled:opacity-40"
                          >
                            <span className="text-lg leading-none">{INS_ICONS[opt.label] ?? "🔹"}</span>
                            <span className="truncate">{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {msg.options.filter(o => !o.value.startsWith("type_")).map(opt => (
                      <button
                        key={opt.value}
                        onClick={() => handleOption(opt.value, opt.label)}
                        disabled={botTyping || submitting}
                        className="text-left text-sm px-4 py-2.5 rounded-xl border border-gold/30 text-gold hover:bg-gold/10 transition-all disabled:opacity-40"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {/* Typing indicator — framer-motion wave */}
          <AnimatePresence>
            {botTyping && (
              <motion.div
                key="typing"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.2 }}
                className="flex gap-2.5 items-center"
              >
                <div className="w-8 h-8 rounded-full bg-white shadow-[0_0_0_1.5px_rgba(201,168,76,0.3)] overflow-hidden shrink-0">
                  <Image src="/imagenOficial.png" alt="Nova" width={32} height={32} className="w-full h-full object-contain p-0.5" unoptimized />
                </div>
                <div className="bg-white/[0.06] border border-white/[0.08] rounded-3xl rounded-tl-md px-4 py-3.5 flex gap-1.5 items-center">
                  {[0, 1, 2].map((i) => (
                    <motion.span
                      key={i}
                      className="block w-1.5 h-1.5 rounded-full bg-gold/70"
                      style={{ boxShadow: "0 0 6px rgba(200,169,110,0.6)" }}
                      animate={{ y: [0, -5, 0] }}
                      transition={{ duration: 0.7, delay: i * 0.15, repeat: Infinity, ease: "easeInOut" }}
                    />
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {submitting && !botTyping && (
            <div className="flex gap-2.5 items-center nova-msg-in">
              <div className="w-8 h-8 rounded-full bg-white shadow-[0_0_0_1.5px_rgba(201,168,76,0.3)] overflow-hidden shrink-0">
                <Image src="/imagenOficial.png" alt="Nova" width={32} height={32} className="w-full h-full object-contain p-0.5" unoptimized />
              </div>
              <div className="bg-white/[0.06] border border-white/[0.08] rounded-3xl rounded-tl-md px-4 py-2.5">
                <Loader2 size={16} className="text-gold animate-spin" />
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Text input */}
        {showInput && (
          <div className="border-t border-gold/[0.07] bg-[#0D0D0D] px-4 py-4 flex gap-2 shrink-0">
            {canGoBack && (
              <button
                onClick={goBack}
                className="w-10 h-10 rounded-2xl border border-gold/25 flex items-center justify-center text-gold hover:bg-gold/10 transition-colors shrink-0"
                aria-label={t.backStep}
                title={t.backStep}
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <input
              ref={inputRef}
              type={lastMsg.input ?? "text"}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleSend()}
              placeholder={lastMsg.inputPlaceholder ?? t.placeholder}
              aria-label={lastMsg.inputPlaceholder ?? t.placeholder}
              className="flex-1 bg-white/[0.05] border border-white/[0.08] rounded-2xl px-4 py-2.5 text-sm text-cream placeholder:text-silver/30 outline-none focus:border-gold/40 focus:bg-white/[0.08] transition-all"
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || botTyping}
              className="w-10 h-10 rounded-2xl bg-gold flex items-center justify-center disabled:opacity-30 hover:bg-gold-light transition-colors shrink-0 shadow-[0_4px_12px_rgba(201,168,76,0.3)]"
              aria-label={t.send}
            >
              <Send size={16} className="text-navy-deep" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
