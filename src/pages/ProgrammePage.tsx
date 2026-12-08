import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowLeft, Clock, FileText } from 'lucide-react';
import { eventConfig, type DayCurriculum } from '../config/eventConfig';
import { useEventSettings } from '../contexts/EventSettingsContext';
import { CountUpNumber } from '../components/CountUpNumber';
import { CurvedDivider } from '../components/CurvedDivider';
import { Reveal } from '../components/Reveal';
import { SEO } from '../components/SEO';

function getDayStyles(variant: DayCurriculum['cardVariant']) {
  if (variant === 'white') {
    return {
      container: 'bg-white text-[#0A0A0F] border border-[#5B21B6]/15',
      kicker: 'text-[#5B21B6]',
      muted: 'text-[#0A0A0F]/72',
      divider: 'border-[#0A0A0F]/10',
      bullet: 'bg-[#5B21B6]',
      worksheetBg: 'bg-[#F5F3FF] text-[#0A0A0F] border border-[#5B21B6]/15',
      worksheetIcon: 'text-[#5B21B6]',
    };
  }
  if (variant === 'purple') {
    return {
      container:
        'bg-gradient-to-b from-[#6D28D9] to-[#5B21B6] text-white border border-[#8B5CF6]/50 shadow-[0_24px_60px_rgba(91,33,182,0.3)]',
      kicker: 'text-[#DDD6FE]',
      muted: 'text-white/85',
      divider: 'border-white/15',
      bullet: 'bg-white',
      worksheetBg: 'bg-[#0A0A0F]/30 text-white border border-white/15',
      worksheetIcon: 'text-[#DDD6FE]',
    };
  }
  return {
    container: 'bg-[#12121B] text-white border border-white/15',
    kicker: 'text-[#A78BFA]',
    muted: 'text-white/75',
    divider: 'border-white/12',
    bullet: 'bg-[#8B5CF6]',
    worksheetBg: 'bg-white/[0.04] text-white border border-white/12',
    worksheetIcon: 'text-[#A78BFA]',
  };
}

export function ProgrammePage() {
  const { programmePage, curriculum, howItWorks, brand, seo } = eventConfig;
  const routeSeo = seo.routes.programme;
  const settings = useEventSettings();

  return (
    <>
      <SEO
        title={routeSeo.title}
        description={routeSeo.description}
        path="/programme"
        type={routeSeo.type}
      />
      {/* Header Band */}
      <section className="relative overflow-hidden bg-[#0A0A0F] py-16 text-white sm:py-24">
        <div
          aria-hidden="true"
          className="dot-grid-bg pointer-events-none absolute inset-0 opacity-45 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_78%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 h-[420px] w-[620px] -translate-x-1/2 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.22)_0%,transparent_72%)] blur-2xl"
        />

        <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6">
          <Link
            to="/"
            className="inline-flex min-h-[40px] items-center gap-2 text-xs font-semibold text-[#DDD6FE]/80 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to {brand.eventName}</span>
          </Link>

          <Reveal className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A78BFA]">
              {programmePage.kicker}
            </p>
            <h1 className="mt-3 max-w-3xl font-display text-4xl font-extrabold leading-[1.06] tracking-tight text-white text-balance sm:text-5xl">
              {programmePage.headline}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/75 sm:text-lg">
              {programmePage.subhead}
            </p>
          </Reveal>

          <div className="mt-12 grid gap-4 sm:grid-cols-3">
            {howItWorks.highlights.map((item, idx) => (
              <Reveal
                key={item.label}
                delay={idx * 0.08}
                className="rounded-3xl border border-white/12 bg-white/[0.03] p-6"
              >
                <p className="text-xs font-medium text-white/60">{item.label}</p>
                <p className="mt-2 font-display text-3xl font-bold tracking-tight text-white">
                  <CountUpNumber
                    value={item.value}
                    prefix={item.prefix}
                    suffix={item.suffix}
                  />
                </p>
                <p className="mt-2 text-xs leading-relaxed text-white/65">{item.note}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <CurvedDivider from="dark" to="light" />

      {/* Full Day-by-Day Detail + Worksheets */}
      <section className="bg-[#F5F3FF] py-16 text-[#0A0A0F] sm:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <Reveal>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#5B21B6]">
              {curriculum.kicker}
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-tight text-[#0A0A0F] sm:text-4xl">
              {programmePage.daysHeading}
            </h2>
          </Reveal>

          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {curriculum.days.map((day, idx) => {
              const styles = getDayStyles(day.cardVariant);

              return (
                <Reveal key={day.dayNumber} delay={idx * 0.08} className="flex">
                  <article
                    className={`flex w-full flex-col justify-between rounded-[28px] p-7 sm:p-8 ${styles.container}`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-4">
                        <span className={`text-xs font-semibold tracking-wide ${styles.kicker}`}>
                          {day.label}
                        </span>
                        <span className={`font-mono text-xs font-semibold tabular-nums ${styles.muted}`}>
                          {day.dayNumber}
                        </span>
                      </div>

                      <h3 className="mt-4 font-display text-3xl font-bold tracking-tight">
                        {day.title}
                      </h3>

                      <p className={`mt-3 text-sm leading-relaxed ${styles.muted}`}>
                        {day.focus}
                      </p>

                      <div className={`my-6 border-t ${styles.divider}`} />

                      <p className={`text-xs font-semibold tracking-wide ${styles.kicker}`}>
                        Key Outcomes
                      </p>
                      <ul className="mt-3 space-y-3">
                        {day.outcomes.map((outcome) => (
                          <li key={outcome} className="flex items-start gap-3 text-sm leading-relaxed">
                            <span
                              aria-hidden="true"
                              className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${styles.bullet}`}
                            />
                            <span>{outcome}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className={`mt-8 rounded-2xl p-4 ${styles.worksheetBg}`}>
                      <div className="flex items-start gap-3">
                        <FileText className={`mt-0.5 h-4 w-4 shrink-0 ${styles.worksheetIcon}`} aria-hidden="true" />
                        <div>
                          <p className="text-xs font-semibold tracking-wide">
                            Free Worksheet · {day.worksheetTitle}
                          </p>
                          <p className={`mt-1 text-xs leading-relaxed ${styles.muted}`}>
                            {day.worksheetDescription}
                          </p>
                        </div>
                      </div>
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      <CurvedDivider from="light" to="dark" />

      {/* 90-Minute Session Format + Register CTA */}
      <section className="bg-[#0A0A0F] py-16 text-white sm:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <Reveal>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A78BFA]">
              {howItWorks.kicker}
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-tight text-white sm:text-4xl">
              {programmePage.formatHeading}
            </h2>
          </Reveal>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {howItWorks.segments.map((segment, idx) => (
              <Reveal
                key={segment.title}
                delay={idx * 0.08}
                className="rounded-3xl border border-white/12 bg-[#12121B] p-6 sm:p-7"
              >
                <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#A78BFA]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{segment.duration}</span>
                </div>
                <h3 className="mt-3 font-display text-xl font-bold tracking-tight text-white">
                  {segment.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-white/72">
                  {segment.description}
                </p>
              </Reveal>
            ))}
          </div>

          <Reveal delay={0.12}>
            <div className="mt-16 rounded-[32px] border border-[#8B5CF6]/35 bg-gradient-to-b from-[#17112B] to-[#0E0E17] p-8 text-center sm:p-12">
              <h2 className="mx-auto max-w-2xl font-display text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
                {programmePage.ctaHeadline}
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-white/75 sm:text-base">
                {settings.dateLabel} · {settings.timeLabel} · Free virtual access plus daily worksheets.
              </p>
              <Link
                to="/#register"
                className="cta-glow mt-7 inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-[#C4B5FD]/45 bg-gradient-to-b from-[#9F7AEA] via-[#7C3AED] to-[#5B21B6] px-8 py-3.5 text-sm font-semibold text-white transition-transform duration-150 hover:-translate-y-0.5"
              >
                <span>{programmePage.ctaLabel}</span>
                <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
