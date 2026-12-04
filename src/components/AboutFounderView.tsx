import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Compass,
  HelpCircle,
  Lightbulb,
  Milestone,
  Package,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import { FounderContentConfig } from '../types';
import { AppView } from './Navbar';
import { BundleBayLogo } from './BundleBayLogo';

interface AboutFounderViewProps {
  founderContent?: FounderContentConfig;
  onExploreBundleBay: () => void;
  onNavigate?: (view: AppView) => void;
}

const FALLBACK_FOUNDER_CONTENT: FounderContentConfig = {
  founderName: 'Prince Opoku',
  alias: 'Prixon',
  roleTitle: 'Founder · BundleBay Ghana',
  heroHeadline: 'Prixon — the One and Only Prince Opoku.',
  heroSubheadline: 'Young mind. Big ideas. Building beyond boundaries.',
  heroQuote: "A young genius with a builder's mindset.",
  aboutBundleBayTitle: 'What BundleBay Stands For',
  aboutBundleBayBody:
    "BundleBay is Ghana's straightforward mobile data marketplace for MTN, Telecel, and AT bundles — built around upfront pricing, Paystack MoMo verification, number-eligibility checks, and live cross-device order tracking with zero guesswork.",
  storyTitle: 'Built from Curiosity, Focus & Real-World Utility',
  storyBody1:
    'Prince Opoku — known as Prixon — is a 15-year-old third-year high school student in Ghana and the founder behind BundleBay. Rather than waiting years to start creating, Prince chose to turn everyday friction in buying mobile data into a focused engineering project.',
  storyBody2:
    "A young genius with a builder's mindset. That mindset drives every part of BundleBay: clean structure, dependable payments, transparent delivery timelines, and customer tools that respect people's time.",
  mindsetTitle: 'Systems First, Execution Over Hype',
  mindsetBody:
    'Great products do not begin with loud promises—they begin by noticing what slows people down and methodically removing each obstacle. From verifying MTN numbers before checkout to separating verified payment accounting from carrier delivery, every detail is engineered to earn lasting trust.',
  missionTitle: 'Reliable Access Across Every Ghanaian Network',
  missionBody:
    'BundleBay exists to give students, creators, remote workers, and households straightforward access to MTN, Telecel, and AT bundles with honest ETAs, price-drop alerts, live order tracking, and structured support tickets whenever help is needed.',
  founderNote:
    'Thank you for trusting BundleBay with your everyday connectivity. Every bundle you order, every alert you set, and every feedback message you send pushes me to keep building sharper, faster, and fairer digital tools from right here in Ghana.',
  milestones: [
    {
      phase: 'Phase 01 · Early Curiosity',
      title: 'Discovering How Everyday Digital Tools Work',
      description:
        'Exploring web systems, interfaces, and practical software problem-solving from first principles.'
    },
    {
      phase: 'Phase 02 · Recognizing a Local Gap',
      title: 'Making Mobile Data Simpler & More Transparent',
      description:
        'Observing how friends, students, and everyday buyers needed fairer bundle pricing and clearer order tracking.'
    },
    {
      phase: 'Phase 03 · Building BundleBay',
      title: 'Engineering a Trusted Ghanaian Data Storefront',
      description:
        'Designing BundleBay with verified MoMo checkout, upfront ETA clarity, wallet top-ups, and dedicated customer tracking.'
    },
    {
      phase: 'Phase 04 · Looking Ahead',
      title: 'Expanding Reliability & Smart Customer Tools',
      description:
        'Continuously refining carrier automation, agent storefronts, price alerts, and responsive support across Ghana.'
    }
  ]
};

export const AboutFounderView: React.FC<AboutFounderViewProps> = ({
  founderContent,
  onExploreBundleBay,
  onNavigate
}) => {
  const c: FounderContentConfig = {
    ...FALLBACK_FOUNDER_CONTENT,
    ...(founderContent || {}),
    milestones:
      founderContent?.milestones && founderContent.milestones.length > 0
        ? founderContent.milestones
        : FALLBACK_FOUNDER_CONTENT.milestones
  };

  return (
    <div className="min-h-screen bb-page-canvas text-slate-900 dark:text-slate-100 pb-24">
      {/* Theme Hero Header */}
      <section className="relative overflow-hidden bb-hero-card pt-8 pb-20 sm:pt-12 sm:pb-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-white/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-white/10 blur-3xl"
        />

        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <button
              type="button"
              onClick={onExploreBundleBay}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bb-hero-chip border text-xs font-semibold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Marketplace</span>
            </button>

            <span className="text-[11px] font-mono uppercase tracking-[0.18em] bb-hero-subtext">
              About BundleBay &amp; Founder
            </span>
          </div>

          <div className="max-w-3xl space-y-4">
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]">
              {c.heroHeadline}
            </h1>

            <p className="text-base sm:text-xl font-medium bb-hero-subtext max-w-2xl leading-relaxed">
              {c.heroSubheadline}
            </p>

            <div className="pt-1 flex items-center gap-3">
              <span className="h-5 w-0.5 bg-current rounded-full shrink-0 opacity-75" />
              <p className="text-sm font-semibold">
                {c.heroQuote}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-12 relative z-10 space-y-8">
        {/* Identity + Platform & Founder Overview Split Card */}
        <section className="bb-surface-card rounded-3xl border bb-card-border shadow-lg overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Left Brand Monogram Showcase */}
            <div className="md:col-span-4 bb-hero-card p-6 sm:p-8 flex flex-col items-center justify-between text-center gap-6">
              <div className="w-full flex flex-col items-center pt-2">
                <div className="p-5 rounded-3xl bb-hero-chip border shadow-lg mb-5">
                  <BundleBayLogo size="xl" />
                </div>
                <h2 className="font-display text-lg font-extrabold">
                  {c.founderName}
                  {c.alias ? ` (${c.alias})` : ''}
                </h2>
                <p className="text-xs font-semibold bb-hero-subtext mt-1">
                  {c.roleTitle}
                </p>
              </div>

              <div className="w-full pt-5 border-t border-current/15 grid grid-cols-1 gap-2.5 text-left text-xs bb-hero-subtext">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500 dark:text-emerald-300 shrink-0" />
                  <span>Paystack MoMo &amp; Wallet Checkout</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>MTN, Telecel &amp; AT Direct Dispatch</span>
                </div>
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 shrink-0" />
                  <span>No-Sign-In Cross-Device Tracking</span>
                </div>
              </div>
            </div>

            {/* Right Story & Platform Overview */}
            <div className="md:col-span-8 p-6 sm:p-10 space-y-6">
              {/* About BundleBay */}
              <div className="space-y-2.5 pb-6 border-b bb-card-border">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider bb-theme-text">
                  <ShieldCheck className="w-4 h-4" />
                  <span>About BundleBay Ghana</span>
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white tracking-tight">
                  {c.aboutBundleBayTitle}
                </h3>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  {c.aboutBundleBayBody}
                </p>
              </div>

              {/* Meet the Founder */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider bb-theme-text">
                  <UserCheck className="w-4 h-4" />
                  <span>Meet {c.founderName}</span>
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white tracking-tight">
                  {c.storyTitle}
                </h3>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  {c.storyBody1}
                </p>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  {c.storyBody2}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Engineering Mindset & Current Mission */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="bb-surface-card rounded-2xl border bb-card-border p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bb-nav-active border flex items-center justify-center shrink-0">
                <Lightbulb className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider bb-theme-text">
                  Builder Approach
                </p>
                <h3 className="font-display text-lg font-extrabold text-slate-950 dark:text-white">
                  {c.mindsetTitle}
                </h3>
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {c.mindsetBody}
            </p>
          </section>

          <section className="bb-surface-card rounded-2xl border bb-card-border p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bb-nav-active border flex items-center justify-center shrink-0">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider bb-theme-text">
                  Our Mission
                </p>
                <h3 className="font-display text-lg font-extrabold text-slate-950 dark:text-white">
                  {c.missionTitle}
                </h3>
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {c.missionBody}
            </p>
          </section>
        </div>

        {/* The Journey Timeline Grid */}
        <section className="bb-surface-card rounded-3xl border bb-card-border p-6 sm:p-10 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b bb-card-border">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider bb-theme-text mb-1">
                <Milestone className="w-4 h-4" />
                <span>Building Timeline</span>
              </div>
              <h2 className="font-display text-2xl font-extrabold text-slate-950 dark:text-white">
                Journey &amp; Key Milestones
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {c.milestones.length} Milestones
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {c.milestones.map((item, idx) => (
              <div
                key={`${item.phase}-${idx}`}
                className="flex gap-4 p-5 rounded-2xl bb-surface-tint border bb-card-border"
              >
                <div className="w-9 h-9 rounded-xl bb-btn-cta font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </div>
                <div className="space-y-1 min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider bb-theme-text">
                    {item.phase}
                  </p>
                  <h4 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white">
                    {item.title}
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Closing Note from Founder + Action Strip */}
        <section className="bb-hero-card border rounded-3xl shadow-xl p-6 sm:p-10 space-y-6">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider bb-hero-subtext">
            <Award className="w-4 h-4" />
            <span>A Note from the Founder</span>
          </div>

          <blockquote className="text-base sm:text-xl font-medium leading-relaxed max-w-3xl">
            &ldquo;{c.founderNote}&rdquo;
          </blockquote>

          <div className="pt-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 border-t border-current/15">
            <div>
              <p className="font-display italic text-xl font-bold bb-hero-subtext">
                — {c.founderName}
                {c.alias ? ` (${c.alias})` : ''}
              </p>
              <p className="text-xs bb-hero-subtext opacity-85 mt-0.5">{c.roleTitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('faq')}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-xl bb-hero-chip border font-semibold text-xs transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>Delivery Guide &amp; FAQ</span>
                </button>
              )}

              <button
                type="button"
                onClick={onExploreBundleBay}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bb-btn-hero font-bold text-xs sm:text-sm shadow-lg transition-colors cursor-pointer group"
              >
                <span>Explore Data Bundles</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
