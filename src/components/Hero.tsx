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
import { HeroChess3DBackground } from './HeroChess3DBackground';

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
              <HeroChess3DBackground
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
              <HeroChess3DBackground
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

      {showDefaultPurpleGlow && (
        <HeroChess3DBackground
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
