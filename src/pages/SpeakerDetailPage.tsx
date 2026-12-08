import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDownRight, ArrowLeft, User } from 'lucide-react';
import {
  eventConfig,
  getSpeakerOgImagePath,
  isSpeakerBioApproved,
} from '../config/eventConfig';
import { buildSpeakerPersonJsonLd } from '../utils/seo';
import { CurvedDivider } from '../components/CurvedDivider';
import { Reveal } from '../components/Reveal';
import { SEO } from '../components/SEO';

export function SpeakerDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { speakers, seo } = eventConfig;
  const [imageFailed, setImageFailed] = useState(false);

  const speaker = speakers.list.find((item) => item.id === slug);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  if (!speaker) {
    return (
      <>
        <SEO
          title={`Speaker Not Found | ${seo.siteName}`}
          description={speakers.notFoundBody}
          path={slug ? `/speakers/${slug}` : '/speakers'}
          type="profile"
          noindex
        />
        <section className="bg-[#0A0A0F] py-20 text-white sm:py-28">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
            <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {speakers.notFoundTitle}
            </h1>
            <p className="mt-3 text-base text-white/72">{speakers.notFoundBody}</p>
            <Link
              to="/#speakers"
              className="mt-7 inline-flex min-h-[46px] items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{speakers.backLabel}</span>
            </Link>
          </div>
        </section>
      </>
    );
  }

  const bioApproved = isSpeakerBioApproved(speaker);
  const ogImagePath = getSpeakerOgImagePath(speaker);
  const personJsonLd = buildSpeakerPersonJsonLd(speaker, origin);

  return (
    <>
      <SEO
        title={`${speaker.name}: Speaker at ${seo.siteName}`}
        description={speaker.teaser}
        path={`/speakers/${speaker.id}`}
        image={ogImagePath}
        type="profile"
        noindex={!bioApproved}
        jsonLd={personJsonLd}
      />
      <section className="relative overflow-hidden bg-[#0A0A0F] py-16 text-white sm:py-24">
        <div
          aria-hidden="true"
          className="dot-grid-bg pointer-events-none absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_78%)]"
        />

        <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6">
          <Link
            to="/#speakers"
            className="inline-flex min-h-[40px] items-center gap-2 text-xs font-semibold text-[#DDD6FE]/85 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{speakers.backLabel}</span>
          </Link>

          <div className="mt-8 grid gap-10 md:grid-cols-12 md:items-start lg:gap-12">
            <Reveal className="md:col-span-5">
              <div className="relative aspect-[3/4] overflow-hidden rounded-[28px] border border-white/15 bg-[#12121B]">
                {!imageFailed ? (
                  <img
                    src={speaker.image}
                    alt={`${speaker.name} — ${speaker.imageStatus}`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setImageFailed(true)}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
                    <User className="h-12 w-12 text-[#8B5CF6]/60" aria-hidden="true" />
                    <span className="mt-3 text-xs font-medium text-white/60">
                      {speaker.name} · {speaker.imageStatus}
                    </span>
                  </div>
                )}
              </div>
              <p className="mt-3 text-xs font-medium text-white/55">{speaker.imageStatus}</p>
            </Reveal>

            <Reveal delay={0.08} className="md:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A78BFA]">
                {speaker.role}
              </p>
              <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                {speaker.name}
              </h1>
              <p className="mt-4 text-base leading-relaxed text-[#DDD6FE]/90 sm:text-lg">
                {speaker.teaser}
              </p>

              <div className="mt-8 border-t border-white/12 pt-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/55">
                  Session Topic
                </p>
                <p className="mt-2 text-base font-medium text-white">{speaker.sessionFocus}</p>
              </div>

              <div className="mt-6 border-t border-white/12 pt-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/55">
                  Biography
                </p>
                <p className="mt-2 text-sm leading-relaxed text-white/78 sm:text-base">
                  {speaker.bio}
                </p>
              </div>

              <div className="mt-6 border-t border-white/12 pt-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/55">
                  Past Work
                </p>
                <ul className="mt-3 space-y-2.5">
                  {speaker.pastWork.map((entry) => (
                    <li
                      key={entry}
                      className="flex items-start gap-3 text-sm leading-relaxed text-white/75 sm:text-base"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8B5CF6]"
                      />
                      <span>{entry}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <CurvedDivider from="dark" to="light" />

      <section className="bg-[#F5F3FF] py-16 text-[#0A0A0F] sm:py-20">
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0A0A0F] sm:text-3xl">
              {speakers.registerCtaHeadline}
            </h2>
            <p className="mt-1.5 text-sm text-[#0A0A0F]/70">
              {eventConfig.hero.dateLabel} · {eventConfig.hero.timeLabel} · Free Virtual Access
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/#speakers"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl border border-[#5B21B6]/20 bg-white px-5 py-3 text-sm font-semibold text-[#0A0A0F] transition-colors hover:border-[#5B21B6]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{speakers.backLabel}</span>
            </Link>

            <Link
              to="/#register"
              className="cta-glow inline-flex min-h-[46px] items-center gap-2 rounded-2xl border border-[#C4B5FD]/45 bg-gradient-to-b from-[#9F7AEA] via-[#7C3AED] to-[#5B21B6] px-6 py-3 text-sm font-semibold text-white transition-transform duration-150 hover:-translate-y-0.5"
            >
              <span>{speakers.registerCtaLabel}</span>
              <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <CurvedDivider from="light" to="dark" />
    </>
  );
}
