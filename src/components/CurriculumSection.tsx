import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { eventConfig, type DayCurriculum } from '../config/eventConfig';
import { Reveal } from './Reveal';

function getCardStyles(variant: DayCurriculum['cardVariant']) {
  if (variant === 'white') {
    return {
      container: 'bg-white text-[#0A0A0F] border border-white/90 shadow-[0_24px_60px_rgba(0,0,0,0.4)]',
      kicker: 'text-[#5B21B6]',
      muted: 'text-[#0A0A0F]/75',
      number: 'text-[#0A0A0F]/45',
    };
  }
  if (variant === 'purple') {
    return {
      container:
        'bg-gradient-to-b from-[#6D28D9] to-[#5B21B6] text-white border border-[#8B5CF6]/50 shadow-[0_24px_60px_rgba(91,33,182,0.45)]',
      kicker: 'text-[#DDD6FE]',
      muted: 'text-white/85',
      number: 'text-white/55',
    };
  }
  return {
    container:
      'bg-[#13131E] text-white border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.65)]',
    kicker: 'text-[#A78BFA]',
    muted: 'text-white/80',
    number: 'text-white/45',
  };
}

interface StickyDayCardProps {
  day: DayCurriculum;
  index: number;
  total: number;
  progress: MotionValue<number>;
  reducedMotion: boolean;
}

function StickyDayCard({
  day,
  index,
  total,
  progress,
  reducedMotion,
}: StickyDayCardProps) {
  const styles = getCardStyles(day.cardVariant);

  // Each card scales slightly down as the next card arrives over it
  const targetScale = 1 - (total - 1 - index) * 0.045;
  const rangeStart = index / total;
  const scale = useTransform(progress, [rangeStart, 1], [1, targetScale]);
  const opacity = useTransform(
    progress,
    [rangeStart, 1],
    [1, index === total - 1 ? 1 : 0.88]
  );

  if (reducedMotion) {
    return (
      <Reveal delay={index * 0.08}>
        <article className={`rounded-[28px] p-7 sm:rounded-[32px] sm:p-10 ${styles.container}`}>
          <div className="flex items-baseline justify-between gap-4">
            <span className={`text-xs font-semibold tracking-wide ${styles.kicker}`}>
              {day.label}
            </span>
            <span className={`font-mono text-xs font-semibold tabular-nums ${styles.number}`}>
              {day.dayNumber}
            </span>
          </div>
          <h3 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">
            {day.title}
          </h3>
          <p className={`mt-3 max-w-2xl text-base leading-relaxed sm:text-lg ${styles.muted}`}>
            {day.oneLiner}
          </p>
        </article>
      </Reveal>
    );
  }

  return (
    <div
      style={{ top: `calc(5.25rem + ${index * 16}px)` }}
      className="sticky pb-8 sm:pb-10"
    >
      <motion.article
        style={{ scale, opacity, transformOrigin: 'top center' }}
        className={`rounded-[28px] p-7 sm:rounded-[32px] sm:p-10 ${styles.container}`}
      >
        <div className="flex items-baseline justify-between gap-4">
          <span className={`text-xs font-semibold tracking-wide ${styles.kicker}`}>
            {day.label}
          </span>
          <span className={`font-mono text-xs font-semibold tabular-nums ${styles.number}`}>
            {day.dayNumber}
          </span>
        </div>

        <h3 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {day.title}
        </h3>

        <p className={`mt-3 max-w-2xl text-base leading-relaxed sm:text-lg ${styles.muted}`}>
          {day.oneLiner}
        </p>
      </motion.article>
    </div>
  );
}

export function CurriculumSection() {
  const { curriculum } = eventConfig;
  const stackRef = useRef<HTMLDivElement>(null);
  const shouldReduceMotion = Boolean(useReducedMotion());

  const { scrollYProgress } = useScroll({
    target: stackRef,
    offset: ['start 0.2', 'end 0.85'],
  });

  return (
    <section
      id="curriculum"
      className="bg-[#0A0A0F] py-20 text-white sm:py-28 lg:py-32"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <Reveal>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A78BFA]">
            {curriculum.kicker}
          </p>
          <h2 className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-tight text-white text-balance sm:text-4xl lg:text-5xl">
            {curriculum.headline}
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
            {curriculum.subhead}
          </p>
        </Reveal>

        <div
          ref={stackRef}
          className={`mt-12 ${shouldReduceMotion ? 'space-y-5' : 'space-y-12 pb-6 sm:space-y-16'}`}
        >
          {curriculum.days.map((day, idx) => (
            <StickyDayCard
              key={day.dayNumber}
              day={day}
              index={idx}
              total={curriculum.days.length}
              progress={scrollYProgress}
              reducedMotion={shouldReduceMotion}
            />
          ))}
        </div>

        <div className="mt-8 flex justify-start sm:mt-10">
          <Link
            to="/programme"
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#DDD6FE] underline decoration-[#8B5CF6]/55 underline-offset-4 transition-colors hover:text-white hover:decoration-[#A78BFA]"
          >
            <span>{curriculum.moreLinkLabel}</span>
            <ArrowRight className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
