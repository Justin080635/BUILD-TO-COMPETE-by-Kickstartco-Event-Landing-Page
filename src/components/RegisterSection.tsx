import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { eventConfig } from '../config/eventConfig';
import { useEventSettings } from '../contexts/EventSettingsContext';
import { CountUpNumber } from './CountUpNumber';
import { RegistrationFlow } from './registration/RegistrationFlow';
import { Reveal } from './Reveal';

export function RegisterSection() {
  const { registration, howItWorks } = eventConfig;
  const settings = useEventSettings();
  const sectionRef = useRef<HTMLElement>(null);
  const shouldReduceMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.92', 'center 0.55'],
  });

  const glowOpacity = useTransform(
    scrollYProgress,
    [0, 1],
    shouldReduceMotion ? [0.65, 0.65] : [0.18, 0.9]
  );
  const glowScale = useTransform(
    scrollYProgress,
    [0, 1],
    shouldReduceMotion ? [1, 1] : [0.85, 1.08]
  );
  const cardY = useTransform(
    scrollYProgress,
    [0, 1],
    shouldReduceMotion ? [0, 0] : [36, 0]
  );
  const cardScale = useTransform(
    scrollYProgress,
    [0, 1],
    shouldReduceMotion ? [1, 1] : [0.96, 1]
  );
  const cardOpacity = useTransform(
    scrollYProgress,
    [0, 1],
    shouldReduceMotion ? [1, 1] : [0.55, 1]
  );

  return (
    <section
      id="register"
      ref={sectionRef}
      className="relative overflow-hidden bg-[#0A0A0F] py-20 text-white scroll-mt-16 sm:py-28 lg:py-32"
    >
      {/* Background purple glow intensifying as the section enters view */}
      <motion.div
        aria-hidden="true"
        style={{ opacity: glowOpacity, scale: glowScale }}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[540px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(139,92,246,0.34)_0%,rgba(91,33,182,0.16)_42%,transparent_72%)] blur-3xl"
      />

      <div className="relative z-10 mx-auto max-w-2xl px-4 sm:px-6">
        <Reveal className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A78BFA]">
            {registration.kicker}
          </p>
          <h2 className="mt-3 font-display text-3xl font-extrabold leading-[1.08] tracking-tight text-white text-balance sm:text-4xl lg:text-5xl">
            {registration.headline}
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-sm text-white/70 sm:text-base">
            {settings.dateLabel} · {settings.timeLabel} · Virtual · Free
          </p>

          {/* Count-up compact event strip */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-[#DDD6FE]/85">
            {howItWorks.highlights.map((stat, idx) => (
              <div key={stat.label} className="flex items-center gap-6">
                {idx > 0 && (
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                )}
                <span>
                  <CountUpNumber
                    value={stat.value}
                    prefix={stat.prefix}
                    suffix={stat.suffix}
                    className="font-mono font-semibold text-white"
                  />
                </span>
              </div>
            ))}
          </div>
        </Reveal>

        <motion.div
          id="register-box"
          style={
            shouldReduceMotion
              ? undefined
              : { y: cardY, scale: cardScale, opacity: cardOpacity }
          }
          className="mt-10"
        >
          <RegistrationFlow />
        </motion.div>
      </div>
    </section>
  );
}
