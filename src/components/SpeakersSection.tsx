import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowUpRight, User } from 'lucide-react';
import { eventConfig, type SpeakerProfile } from '../config/eventConfig';
import { Reveal } from './Reveal';

interface SpeakerCardProps {
  speaker: SpeakerProfile;
  index: number;
  hasFailed: boolean;
  onImageError: (id: string) => void;
  reducedMotion: boolean;
}

function SpeakerCard({
  speaker,
  index,
  hasFailed,
  onImageError,
  reducedMotion,
}: SpeakerCardProps) {
  const imageFrameRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: imageFrameRef,
    offset: ['start end', 'end start'],
  });

  const imageScale = useTransform(
    scrollYProgress,
    [0, 1],
    reducedMotion ? [1, 1] : [1, 1.09]
  );

  const initialRotate = index === 0 ? -2.4 : index === 1 ? 1.8 : -1.8;

  return (
    <motion.div
      initial={
        reducedMotion
          ? { opacity: 0 }
          : { opacity: 0, y: 34, rotate: initialRotate }
      }
      whileInView={
        reducedMotion
          ? { opacity: 1 }
          : { opacity: 1, y: 0, rotate: 0 }
      }
      viewport={{ once: true, amount: 0.18 }}
      transition={{
        duration: reducedMotion ? 0.4 : 0.65,
        delay: reducedMotion ? 0 : index * 0.1,
        ease: [0.16, 1, 0.3, 1],
      }}
    >
      <Link
        to={`/speakers/${speaker.id}`}
        className="group relative block w-full overflow-hidden rounded-[28px] border border-[#5B21B6]/15 bg-[#0A0A0F] text-left shadow-[0_18px_50px_rgba(10,10,15,0.14)] transition-all duration-200 hover:-translate-y-1.5 hover:border-[#8B5CF6]/70 hover:shadow-[0_24px_70px_rgba(139,92,246,0.34)] focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
      >
        <div
          ref={imageFrameRef}
          className="relative aspect-[3/4] w-full overflow-hidden bg-[#0A0A0F]"
        >
          {!hasFailed ? (
            <motion.img
              src={speaker.image}
              alt={`${speaker.name} — ${speaker.imageStatus}`}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => onImageError(speaker.id)}
              style={{ scale: imageScale }}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#1A1330] to-[#0A0A0F] p-6 text-center">
              <User className="h-12 w-12 text-[#8B5CF6]/60" aria-hidden="true" />
              <span className="mt-3 text-xs font-medium text-white/60">
                {speaker.name} · {speaker.imageStatus}
              </span>
            </div>
          )}

          {/* Measured contrast scrim */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#0A0A0F] via-[#0A0A0F]/65 to-transparent"
          />

          {/* Glass name + role strip (face, name, role only) */}
          <div className="absolute inset-x-3 bottom-3 rounded-2xl border border-white/15 bg-[#0A0A0F]/72 p-4 backdrop-blur-md transition-colors duration-200 group-hover:border-[#8B5CF6]/60 group-hover:bg-[#140E24]/85 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate font-display text-xl font-bold tracking-tight text-white">
                  {speaker.name}
                </h3>
                <p className="mt-0.5 truncate text-xs font-medium text-[#DDD6FE]">
                  {speaker.role}
                </p>
              </div>
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/85 transition-colors group-hover:border-[#8B5CF6] group-hover:bg-[#5B21B6] group-hover:text-white">
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

export function SpeakersSection() {
  const { speakers } = eventConfig;
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const markImageFailed = (id: string) => {
    setFailedImages((prev) => ({ ...prev, [id]: true }));
  };

  return (
    <section
      id="speakers"
      className="bg-[#F5F3FF] py-20 text-[#0A0A0F] sm:py-28 lg:py-32"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-xl">
            <Reveal>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#5B21B6]">
                {speakers.kicker}
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-tight text-[#0A0A0F] text-balance sm:text-4xl lg:text-5xl">
                {speakers.headline}
              </h2>
            </Reveal>
          </div>
          <Reveal delay={0.08} className="max-w-sm">
            <p className="text-sm leading-relaxed text-[#0A0A0F]/72 sm:text-base">
              {speakers.subhead}
            </p>
          </Reveal>
        </div>

        <div className="mt-12 grid gap-6 sm:mt-16 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
          {speakers.list.map((speaker, idx) => (
            <SpeakerCard
              key={speaker.id}
              speaker={speaker}
              index={idx}
              hasFailed={Boolean(failedImages[speaker.id])}
              onImageError={markImageFailed}
              reducedMotion={shouldReduceMotion}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
