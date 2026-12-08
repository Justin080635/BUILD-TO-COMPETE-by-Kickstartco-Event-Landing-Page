import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowLeft } from 'lucide-react';
import { eventConfig } from '../config/eventConfig';
import { CurvedDivider } from '../components/CurvedDivider';
import { FaqSection } from '../components/FaqSection';
import { Reveal } from '../components/Reveal';
import { SEO } from '../components/SEO';

export function FaqPage() {
  const { faq, brand, seo } = eventConfig;
  const routeSeo = seo.routes.faq;

  return (
    <>
      <SEO
        title={routeSeo.title}
        description={routeSeo.description}
        path="/faq"
        type={routeSeo.type}
      />
      <section className="bg-[#0A0A0F] pb-6 pt-12 text-white sm:pt-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <Link
            to="/"
            className="inline-flex min-h-[40px] items-center gap-2 text-xs font-semibold text-[#DDD6FE]/80 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to {brand.eventName}</span>
          </Link>
        </div>
      </section>

      <CurvedDivider from="dark" to="light" />

      <FaqSection mode="full" />

      <section className="bg-[#F5F3FF] pb-20 text-[#0A0A0F] sm:pb-24">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <Reveal>
            <div className="flex flex-col items-start justify-between gap-5 rounded-[28px] border border-[#5B21B6]/15 bg-white p-7 sm:flex-row sm:items-center sm:p-8">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-[#0A0A0F]">
                  {faq.ctaHeadline}
                </h2>
                <p className="mt-1 text-sm text-[#0A0A0F]/70">
                  {eventConfig.hero.dateLabel} · {eventConfig.hero.statsSummary}
                </p>
              </div>
              <Link
                to="/#register"
                className="cta-glow inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-2xl border border-[#C4B5FD]/45 bg-gradient-to-b from-[#9F7AEA] via-[#7C3AED] to-[#5B21B6] px-6 py-3 text-sm font-semibold text-white transition-transform duration-150 hover:-translate-y-0.5"
              >
                <span>{faq.ctaLabel}</span>
                <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      <CurvedDivider from="light" to="dark" />
    </>
  );
}
