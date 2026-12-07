import { LangProvider } from "@/lib/i18n";
import dynamic from "next/dynamic";
import LangHtmlSync from "@/components/LangHtmlSync";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import PartnerMarquee from "@/components/PartnerMarquee";
import CertMarquee from "@/components/CertMarquee";
import SectionDivider from "@/components/SectionDivider";
import QuoteForm from "@/components/QuoteForm";
import Footer from "@/components/Footer";
import ScrollProgressBar from "@/components/ScrollProgressBar";
import CookieBanner from "@/components/CookieBanner";
import ScrollDepthTracker from "@/components/ScrollDepthTracker";

// ── Lazy-load heavy below-the-fold components ─────────────────────────────────
const Services        = dynamic(() => import("@/components/Services"));
const WhyUs           = dynamic(() => import("@/components/WhyUs"));
const HowItWorks      = dynamic(() => import("@/components/HowItWorks"));
const Membership      = dynamic(() => import("@/components/Membership"));
const Testimonials    = dynamic(() => import("@/components/Testimonials"));
const AwardsStrip     = dynamic(() => import("@/components/AwardsStrip"));
const FAQ             = dynamic(() => import("@/components/FAQ"));
const ChatBot         = dynamic(() => import("@/components/ChatBot"));

export default function Home() {
  return (
    <LangProvider>
      <LangHtmlSync />
      <ScrollProgressBar />
      <Navbar />
      <CookieBanner />
      <ScrollDepthTracker />
      <main id="main-content" className="noise relative">
        <Hero />
        <PartnerMarquee />
        <CertMarquee />
        <SectionDivider color="#141414" flip className="-mt-1" />
        <HowItWorks />
        <WhyUs />
        <Services />
        <Membership />
        <Testimonials />
        <AwardsStrip />
        <FAQ />
        <QuoteForm />
      </main>
      <Footer />
      <ChatBot />
    </LangProvider>
  );
}
