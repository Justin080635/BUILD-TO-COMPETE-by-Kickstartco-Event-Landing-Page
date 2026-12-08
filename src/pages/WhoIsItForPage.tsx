import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowLeft, Check } from 'lucide-react';
import { eventConfig } from '../config/eventConfig';
import { useEventSettings } from '../contexts/EventSettingsContext';
import { CurvedDivider } from '../components/CurvedDivider';
import { Reveal } from '../components/Reveal';
import { SEO } from '../components/SEO';

export function WhoIsItForPage() {
  const { whoIsItFor, brand, seo } = eventConfig;
  const routeSeo = seo.routes.whoIsItFor;
  const settings = useEventSettings();

  return (
    <>
      <SEO
        title={routeSeo.title}
        description={routeSeo.description}
        path="/who-is-it-for"
        type={routeSeo.type}
      />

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
              {whoIsItFor.kicker}
            </p>
            <h1 className="mt-3 max-w-3xl font-display text-4xl font-extrabold leading-[1.06] tracking-tight text-white text-balance sm:text-5xl">
              {whoIsItFor.headline}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/75 sm:text-lg">
              {whoIsItFor.subhead}
            </p>
          </Reveal>
        </div>
      </section>

      <CurvedDivider from="dark" to="light" />

      <section className="bg-[#F5F3FF] py-16 text-[#0A0A0F] sm:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-3">
            {whoIsItFor.profiles.map((profile, idx) => (
              <Reveal key={profile.id} delay={idx * 0.08} className="flex">
                <article className="flex w-full flex-col justify-between rounded-[28px] border border-[#5B21B6]/15 bg-white p-7 shadow-[0_14px_40px_rgba(10,10,15,0.06)] sm:p-8">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#5B21B6]">
                      {profile.tag}
                    </span>
                    <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-[#0A0A0F]">
                      {profile.title}
                    </h2>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#0A0A0F]/75">
                      {profile.summary}
                    </p>

                    <div className="my-5 border-t border-[#0A0A0F]/10" />

                    <ul className="space-y-3">
                      {profile.points.map((point) => (
                        <li key={point} className="flex items-start gap-2.5 text-sm leading-relaxed text-[#0A0A0F]/85">
                          <span className="mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#5B21B6]/12 text-[#5B21B6]">
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>

          <Reveal delay={0.12}>
            <div className="mt-14 rounded-[32px] border border-[#8B5CF6]/35 bg-[#0A0A0F] p-8 text-center text-white sm:p-12">
              <h2 className="mx-auto max-w-2xl font-display text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
                {whoIsItFor.ctaHeadline}
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-white/75 sm:text-base">
                {settings.dateLabel} · {settings.timeLabel} · Free Virtual Access
              </p>
              <Link
                to="/#register"
                className="cta-glow mt-7 inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-[#C4B5FD]/45 bg-gradient-to-b from-[#9F7AEA] via-[#7C3AED] to-[#5B21B6] px-8 py-3.5 text-sm font-semibold text-white transition-transform duration-150 hover:-translate-y-0.5"
              >
                <span>{whoIsItFor.ctaLabel}</span>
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
