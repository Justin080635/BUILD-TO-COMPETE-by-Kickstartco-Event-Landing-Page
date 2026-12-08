import { useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { ArrowDownRight, ArrowRight } from 'lucide-react';
import { eventConfig } from '../config/eventConfig';
import { useEventSettings } from '../contexts/EventSettingsContext';
import { useCountdown } from '../hooks/useCountdown';
import { CountUpNumber } from './CountUpNumber';
import type { HeroTestImage, HeroTestRenderConfig } from './HeroTester';

interface RingPosition {
  id: string;
  cx: number;
  cy: number;
  featured?: boolean;
  floatX: number;
  floatY: number;
  duration: number;
  delay: number;
}

const HERO_RINGS: RingPosition[] = [
  { id: 'r1', cx: 8, cy: 18, floatX: 7, floatY: -9, duration: 9.5, delay: 0.2 },
  { id: 'r2', cx: 21, cy: 14, floatX: -6, floatY: 8, duration: 11.2, delay: 1.1 },
  { id: 'r3', cx: 36, cy: 11, floatX: 8, floatY: 6, duration: 10.4, delay: 0.6 },
  { id: 'r4', cx: 64, cy: 11, floatX: -8, floatY: -7, duration: 12.0, delay: 1.8 },
  { id: 'r5', cx: 79, cy: 15, floatX: 6, floatY: 9, duration: 9.8, delay: 0.4 },
  { id: 'r6', cx: 92, cy: 20, floatX: -7, floatY: -8, duration: 11.6, delay: 2.1 },
  { id: 'r7', cx: 12, cy: 40, floatX: 9, floatY: 7, duration: 10.8, delay: 1.4 },
  { id: 'r8', cx: 26, cy: 36, floatX: -7, floatY: -9, duration: 12.4, delay: 0.9 },
  { id: 'r9', cx: 74, cy: 36, floatX: 7, floatY: -8, duration: 10.1, delay: 1.6 },
  { id: 'r10', cx: 88, cy: 41, floatX: -8, floatY: 8, duration: 11.9, delay: 0.3 },
  { id: 'r11', cx: 8, cy: 64, floatX: 6, floatY: -10, duration: 9.6, delay: 2.3 },
  { id: 'r12', cx: 22, cy: 66, floatX: -8, floatY: 7, duration: 12.2, delay: 0.8 },
  { id: 'r13', cx: 78, cy: 60, featured: true, floatX: 5, floatY: -11, duration: 7.5, delay: 0 },
  { id: 'r14', cx: 91, cy: 66, floatX: -6, floatY: -8, duration: 10.6, delay: 1.5 },
  { id: 'r15', cx: 16, cy: 84, floatX: 8, floatY: -7, duration: 11.4, delay: 0.5 },
  { id: 'r16', cx: 36, cy: 86, floatX: -6, floatY: -9, duration: 10.0, delay: 1.9 },
  { id: 'r17', cx: 64, cy: 86, floatX: 7, floatY: 7, duration: 12.6, delay: 1.2 },
  { id: 'r18', cx: 84, cy: 84, floatX: -7, floatY: -8, duration: 9.9, delay: 0.7 },
];

const HERO_MOTES = [
  { id: 'm1', x: 14, y: 28, size: 4, duration: 8.5, delay: 0.2 },
  { id: 'm2', x: 84, y: 24, size: 3, duration: 9.8, delay: 1.4 },
  { id: 'm3', x: 19, y: 74, size: 3.5, duration: 7.9, delay: 0.8 },
  { id: 'm4', x: 75, y: 52, size: 4.5, duration: 8.2, delay: 2.0 },
  { id: 'm5', x: 88, y: 76, size: 3, duration: 10.4, delay: 0.5 },
  { id: 'm6', x: 29, y: 82, size: 3, duration: 9.1, delay: 1.7 },
  { id: 'm7', x: 70, y: 80, size: 4, duration: 8.8, delay: 2.4 },
];

function HeroPurpleGlowLayers({
  ringsDriftY,
  featuredDriftY,
  isPhoneFrame,
  shouldReduceMotion,
}: {
  ringsDriftY: MotionValue<number>;
  featuredDriftY: MotionValue<number>;
  isPhoneFrame: boolean;
  shouldReduceMotion: boolean;
}) {
  return (
    <>
      {/* Ambient breathing top spotlight beam */}
      <motion.div
        aria-hidden="true"
        animate={
          shouldReduceMotion
            ? undefined
            : {
                opacity: [0.8, 1, 0.8],
                scale: [1, 1.06, 1],
              }
        }
        transition={{ duration: 8.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -top-32 left-1/2 h-[520px] w-[680px] -translate-x-1/2 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.28)_0%,rgba(91,33,182,0.12)_40%,transparent_72%)] blur-2xl"
      />

      {/* Soft lateral ambient violet mist */}
      <motion.div
        aria-hidden="true"
        animate={
          shouldReduceMotion
            ? undefined
            : {
                x: [0, 24, -14, 0],
                y: [0, -18, 12, 0],
                opacity: [0.55, 0.85, 0.55],
              }
        }
        transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute right-[8%] top-[24%] h-[280px] w-[280px] rounded-full bg-[#7C3AED]/18 blur-[100px] sm:h-[360px] sm:w-[360px]"
      />

      {/* Saturated market ring field: gently drifting dim rings with ONE glowing magnetic purple ring */}
      <motion.div
        aria-hidden="true"
        style={{ y: ringsDriftY }}
        className="pointer-events-none absolute inset-0 mx-auto max-w-7xl"
      >
        {HERO_RINGS.map((ring) => {
          if (ring.featured) {
            return (
              <motion.div
                key={ring.id}
                style={{
                  left: `${ring.cx}%`,
                  top: `${ring.cy}%`,
                  y: featuredDriftY,
                }}
                className={`absolute h-[76px] w-[76px] -translate-x-1/2 -translate-y-1/2 ${
                  isPhoneFrame ? '' : 'sm:h-[92px] sm:w-[92px]'
                }`}
              >
                <motion.div
                  animate={
                    shouldReduceMotion
                      ? undefined
                      : {
                          x: [0, ring.floatX, -ring.floatX * 0.6, 0],
                          y: [0, ring.floatY, -ring.floatY * 0.5, 0],
                          scale: [1, 1.05, 0.98, 1],
                        }
                  }
                  transition={{
                    duration: ring.duration,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className="relative h-full w-full rounded-full border-2 border-[#A78BFA] bg-[#8B5CF6]/18 shadow-[0_0_64px_rgba(139,92,246,0.9),0_0_26px_rgba(139,92,246,0.65),inset_0_0_22px_rgba(139,92,246,0.4)]"
                >
                  {/* Slow rotating dashed orbital highlight */}
                  {!shouldReduceMotion && (
                    <motion.span
                      animate={{ rotate: 360 }}
                      transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
                      className="absolute -inset-3 rounded-full border border-dashed border-[#C4B5FD]/40"
                    />
                  )}
                  {shouldReduceMotion && (
                    <span className="absolute -inset-3 rounded-full border border-[#8B5CF6]/35" />
                  )}

                  {/* Staggered expanding sonar pulse waves */}
                  {!shouldReduceMotion && (
                    <>
                      <motion.span
                        animate={{
                          scale: [1, 1.85],
                          opacity: [0.55, 0],
                        }}
                        transition={{
                          duration: 3.6,
                          repeat: Infinity,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="absolute inset-0 rounded-full border border-[#A78BFA]/70"
                      />
                      <motion.span
                        animate={{
                          scale: [1, 1.85],
                          opacity: [0.45, 0],
                        }}
                        transition={{
                          duration: 3.6,
                          delay: 1.8,
                          repeat: Infinity,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="absolute inset-0 rounded-full border border-[#8B5CF6]/60"
                      />
                    </>
                  )}
                </motion.div>
              </motion.div>
            );
          }

          return (
            <div
              key={ring.id}
              style={{
                left: `${ring.cx}%`,
                top: `${ring.cy}%`,
              }}
              className={`absolute h-[76px] w-[76px] -translate-x-1/2 -translate-y-1/2 ${
                isPhoneFrame ? '' : 'sm:h-[92px] sm:w-[92px]'
              }`}
            >
              <motion.div
                animate={
                  shouldReduceMotion
                    ? undefined
                    : {
                        x: [0, ring.floatX, -ring.floatX * 0.6, 0],
                        y: [0, ring.floatY, -ring.floatY * 0.5, 0],
                        opacity: [0.55, 1, 0.7, 0.55],
                      }
                }
                transition={{
                  duration: ring.duration,
                  delay: ring.delay,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="h-full w-full rounded-full border border-white/[0.09]"
              />
            </div>
          );
        })}

        {/* Sparse drifting violet light motes around the periphery */}
        {!shouldReduceMotion &&
          HERO_MOTES.map((mote) => (
            <motion.span
              key={mote.id}
              style={{
                left: `${mote.x}%`,
                top: `${mote.y}%`,
                width: `${mote.size}px`,
                height: `${mote.size}px`,
              }}
              animate={{
                y: [0, -26, 0],
                x: [0, 10, -8, 0],
                opacity: [0.15, 0.65, 0.15],
              }}
              transition={{
                duration: mote.duration,
                delay: mote.delay,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className="absolute rounded-full bg-[#C4B5FD] shadow-[0_0_12px_rgba(167,139,250,0.85)]"
            />
          ))}
      </motion.div>

      {/* Curved purple light arc rising from bottom edge */}
      <motion.div
        aria-hidden="true"
        animate={
          shouldReduceMotion
            ? undefined
            : {
                opacity: [0.78, 1, 0.78],
                scale: [1, 1.025, 1],
              }
        }
        transition={{ duration: 7.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -bottom-56 left-1/2 h-[380px] w-[145%] -translate-x-1/2 rounded-[100%] bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.4)_0%,rgba(91,33,182,0.2)_35%,transparent_72%)] blur-2xl"
      />
      <motion.div
        aria-hidden="true"
        animate={
          shouldReduceMotion
            ? undefined
            : {
                opacity: [0.65, 0.95, 0.65],
              }
        }
        transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -bottom-52 left-1/2 h-[360px] w-[140%] -translate-x-1/2 rounded-[100%] border-t-[1.5px] border-[#A78BFA]/75 shadow-[0_-18px_80px_rgba(139,92,246,0.45)]"
      />
    </>
  );
}

function HeroTestImageBackdrop({
  image,
  parallaxY,
  shouldReduceMotion,
}: {
  image: HeroTestImage;
  parallaxY: MotionValue<number>;
  shouldReduceMotion: boolean;
}) {
  const topFadeAlpha = Math.max(0, Math.min(1, image.settings.topFade / 100));
  const midFadeAlpha = Math.max(0, Math.min(1, (image.settings.topFade * 0.55) / 100));
  const darknessAlpha = Math.max(0, Math.min(0.8, image.settings.darkness / 100));
  const useParallax = image.settings.parallax && !shouldReduceMotion;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div
        style={{ y: useParallax ? parallaxY : 0 }}
        className="absolute -inset-y-14 inset-x-0"
      >
        <img
          src={image.url}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          style={{
            objectPosition: `50% ${image.settings.verticalPos}%`,
            transform: `scale(${image.settings.zoom / 100})`,
            transformOrigin: `50% ${image.settings.verticalPos}%`,
          }}
        />
      </motion.div>

      <div
        className="absolute inset-0"
        style={{
          backgroundColor: `rgba(10, 10, 15, ${darknessAlpha.toFixed(3)})`,
        }}
      />

      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(to bottom, rgba(10, 10, 15, ${topFadeAlpha.toFixed(
            3
          )}) 0%, rgba(10, 10, 15, ${midFadeAlpha.toFixed(3)}) 44%, transparent 80%)`,
        }}
      />
    </div>
  );
}

export function Hero({ testOverlay = null }: { testOverlay?: HeroTestRenderConfig | null }) {
  const heroRef = useRef<HTMLElement>(null);
  const shouldReduceMotion = useReducedMotion();
  const settings = useEventSettings();
  const countdown = useCountdown(settings.countdownTargetIso);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const ringsDriftY = useTransform(scrollYProgress, [0, 1], [0, shouldReduceMotion ? 0 : 88]);
  const featuredDriftY = useTransform(scrollYProgress, [0, 1], [0, shouldReduceMotion ? 0 : -56]);
  const imageParallaxY = useTransform(scrollYProgress, [0, 1], [-28, shouldReduceMotion ? -28 : 48]);

  const prefixWords = eventConfig.hero.headlinePrefix.trim().split(/\s+/);
  const accentWithSuffix = `${eventConfig.hero.headlineAccent}${eventConfig.hero.headlineSuffix}`;

  const scrollToRegister = () => {
    document.getElementById('register')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const isPhoneFrame = Boolean(testOverlay?.active && testOverlay.deviceMode === 'phone');
  const isCompare = Boolean(
    testOverlay?.active &&
      testOverlay.compareMode &&
      (testOverlay.compareLeftImage || testOverlay.compareRightImage)
  );
  const primaryTestImage = testOverlay?.active ? testOverlay.primaryImage : null;
  const showDefaultPurpleGlow = !testOverlay?.active
    ? true
    : isCompare
    ? false
    : primaryTestImage
    ? primaryTestImage.settings.purpleGlow
    : true;

  const sectionContent = (
    <section
      id="top"
      ref={heroRef}
      className={
        isPhoneFrame
          ? 'relative overflow-hidden bg-[#0A0A0F] pb-16 pt-16'
          : 'relative overflow-hidden bg-[#0A0A0F] pb-16 pt-16 sm:pb-24 sm:pt-24 lg:pt-28'
      }
    >
      {/* Background Photo Layer(s) — active only under ?herotest=1 */}
      {isCompare && testOverlay ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-1/2 overflow-hidden"
          >
            {testOverlay.compareLeftImage && (
              <HeroTestImageBackdrop
                image={testOverlay.compareLeftImage}
                parallaxY={imageParallaxY}
                shouldReduceMotion={Boolean(shouldReduceMotion)}
              />
            )}
            {testOverlay.compareLeftImage?.settings.purpleGlow && (
              <HeroPurpleGlowLayers
                ringsDriftY={ringsDriftY}
                featuredDriftY={featuredDriftY}
                isPhoneFrame={isPhoneFrame}
                shouldReduceMotion={Boolean(shouldReduceMotion)}
              />
            )}
            <span className="absolute left-3 top-3 z-20 max-w-[85%] truncate rounded-md border border-white/20 bg-black/70 px-2 py-0.5 font-mono text-[10px] text-white/90">
              A: {testOverlay.compareLeftImage?.name ?? 'Default'}
            </span>
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-1/2 overflow-hidden border-l border-white/35"
          >
            {testOverlay.compareRightImage && (
              <HeroTestImageBackdrop
                image={testOverlay.compareRightImage}
                parallaxY={imageParallaxY}
                shouldReduceMotion={Boolean(shouldReduceMotion)}
              />
            )}
            {testOverlay.compareRightImage?.settings.purpleGlow && (
              <HeroPurpleGlowLayers
                ringsDriftY={ringsDriftY}
                featuredDriftY={featuredDriftY}
                isPhoneFrame={isPhoneFrame}
                shouldReduceMotion={Boolean(shouldReduceMotion)}
              />
            )}
            <span className="absolute right-3 top-3 z-20 max-w-[85%] truncate rounded-md border border-white/20 bg-black/70 px-2 py-0.5 font-mono text-[10px] text-white/90">
              B: {testOverlay.compareRightImage?.name ?? 'Default'}
            </span>
          </div>
        </>
      ) : (
        primaryTestImage && (
          <HeroTestImageBackdrop
            image={primaryTestImage}
            parallaxY={imageParallaxY}
            shouldReduceMotion={Boolean(shouldReduceMotion)}
          />
        )
      )}

      {/* Subtle dot-grid texture */}
      <div
        aria-hidden="true"
        className="dot-grid-bg pointer-events-none absolute inset-0 opacity-55 [mask-image:radial-gradient(ellipse_at_center,black_22%,transparent_78%)]"
      />

      {showDefaultPurpleGlow && (
        <HeroPurpleGlowLayers
          ringsDriftY={ringsDriftY}
          featuredDriftY={featuredDriftY}
          isPhoneFrame={isPhoneFrame}
          shouldReduceMotion={Boolean(shouldReduceMotion)}
        />
      )}

      <div
        className={
          isPhoneFrame
            ? 'relative z-10 mx-auto max-w-5xl px-4 text-center'
            : 'relative z-10 mx-auto max-w-5xl px-4 text-center sm:px-6'
        }
      >
        {/* Clean unboxed typographic metadata */}
        <p className="text-xs font-semibold tracking-[0.16em] text-[#DDD6FE] uppercase">
          {eventConfig.hero.pillBadge}
        </p>

        {/* Masked word-by-word reveal headline (max 8 words) */}
        <h1
          className={`mx-auto mt-6 max-w-4xl font-display font-extrabold leading-[1.04] tracking-[-0.03em] text-balance ${
            isPhoneFrame
              ? 'text-[2.35rem]'
              : 'text-[clamp(2.35rem,5.8vw,4.75rem)]'
          }`}
        >
          {prefixWords.map((word, index) => (
            <span
              key={`${word}-${index}`}
              className="mr-[0.26em] inline-block overflow-hidden pb-1 align-bottom"
            >
              <motion.span
                initial={shouldReduceMotion ? { opacity: 0 } : { y: '110%', opacity: 0 }}
                animate={shouldReduceMotion ? { opacity: 1 } : { y: '0%', opacity: 1 }}
                transition={{
                  duration: shouldReduceMotion ? 0.35 : 0.52,
                  delay: shouldReduceMotion ? 0 : index * 0.055,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="inline-block bg-gradient-to-b from-white via-white to-[#DDD6FE] bg-clip-text text-transparent"
              >
                {word}
              </motion.span>
            </span>
          ))}
          <span className="inline-block overflow-hidden pb-1 align-bottom">
            <motion.span
              initial={shouldReduceMotion ? { opacity: 0 } : { y: '110%', opacity: 0 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { y: '0%', opacity: 1 }}
              transition={{
                duration: shouldReduceMotion ? 0.35 : 0.56,
                delay: shouldReduceMotion ? 0 : prefixWords.length * 0.055,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="inline-block text-[#8B5CF6]"
            >
              {accentWithSuffix}
            </motion.span>
          </span>
        </h1>

        {/* Concise audience line directly below headline (max 2 lines) */}
        <p
          className={`mx-auto mt-5 max-w-xl text-base leading-relaxed text-white/85 ${
            isPhoneFrame ? '' : 'sm:text-lg'
          }`}
        >
          {eventConfig.hero.audienceLine}
        </p>

        <p className="mt-3 text-sm font-medium text-[#DDD6FE]/80">
          {eventConfig.brand.host} Presents
          <span aria-hidden="true" className="mx-2 text-[#8B5CF6]">·</span>
          {settings.dateLabel}
          {!settings.datesConfirmed && (
            <span className="ml-1.5 text-xs text-[#A78BFA]">(TO CONFIRM)</span>
          )}
          <span aria-hidden="true" className="mx-2 text-[#8B5CF6]">·</span>
          {settings.timeLabel}
        </p>

        {/* Single primary CTA button + secondary text link */}
        <div
          className={`mt-8 flex flex-col items-center justify-center gap-4 ${
            isPhoneFrame ? '' : 'sm:flex-row sm:gap-6'
          }`}
        >
          <button
            type="button"
            onClick={scrollToRegister}
            className={`cta-glow relative inline-flex min-h-[48px] w-full items-center justify-center gap-2 overflow-hidden rounded-2xl border border-[#C4B5FD]/45 bg-gradient-to-b from-[#9F7AEA] via-[#7C3AED] to-[#5B21B6] px-7 py-3.5 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-transform duration-150 hover:-translate-y-0.5 whitespace-nowrap ${
              isPhoneFrame ? '' : 'sm:w-auto'
            }`}
          >
            {eventConfig.hero.primaryCta}
            <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <Link
            to="/programme"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-white/80 underline-offset-4 transition-colors hover:text-white hover:underline whitespace-nowrap"
          >
            <span>{eventConfig.hero.secondaryCta}</span>
            <ArrowRight className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
          </Link>
        </div>

        {/* Bottom glass stats bar holding count-up live countdown + event summary */}
        <div
          className={`mx-auto mt-14 max-w-3xl rounded-2xl border border-white/15 bg-white/[0.04] px-5 py-4 backdrop-blur-md ${
            isPhoneFrame ? '' : 'sm:mt-16 sm:px-7 sm:py-5'
          }`}
        >
          <div
            className={`flex flex-col items-center justify-between gap-4 ${
              isPhoneFrame ? '' : 'sm:flex-row'
            }`}
          >
            <div className={isPhoneFrame ? 'text-center' : 'text-center sm:text-left'}>
              <p className="text-xs font-medium text-white/60">
                {settings.datesConfirmed
                  ? `Starts ${settings.dateLabel}`
                  : `Target ${settings.dateLabel} (TO CONFIRM)`}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-white">
                {eventConfig.hero.statsSummary}
              </p>
            </div>

            <div
              aria-label="Countdown to Build to Compete"
              className={`flex items-center gap-3 ${isPhoneFrame ? '' : 'sm:gap-5'}`}
            >
              {[
                { label: 'Days', value: countdown.days },
                { label: 'Hours', value: countdown.hours },
                { label: 'Mins', value: countdown.minutes },
                { label: 'Secs', value: countdown.seconds },
              ].map((unit, idx) => (
                <div
                  key={unit.label}
                  className={`flex items-center gap-3 ${isPhoneFrame ? '' : 'sm:gap-5'}`}
                >
                  {idx > 0 && (
                    <span aria-hidden="true" className="text-base font-medium text-white/25">
                      :
                    </span>
                  )}
                  <div className="min-w-[44px] text-center">
                    <div
                      className={`font-mono text-xl font-semibold tracking-tight text-white tabular-nums ${
                        isPhoneFrame ? '' : 'sm:text-2xl'
                      }`}
                    >
                      <CountUpNumber value={unit.value} padZero duration={0.65} />
                    </div>
                    <div className="text-[11px] font-medium text-white/55">{unit.label}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );

  if (isPhoneFrame) {
    return (
      <div className="bg-[#07070B] py-4">
        <div className="mx-auto w-[390px] max-w-full overflow-hidden rounded-3xl border border-white/20 shadow-[0_24px_90px_rgba(0,0,0,0.85)]">
          {sectionContent}
        </div>
      </div>
    );
  }

  return sectionContent;
}
