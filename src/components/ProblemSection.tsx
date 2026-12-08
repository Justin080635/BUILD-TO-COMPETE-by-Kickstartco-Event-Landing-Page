import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'motion/react';
import { eventConfig } from '../config/eventConfig';
import { Reveal } from './Reveal';

interface HighlightWordProps {
  word: string;
  range: [number, number];
  progress: MotionValue<number>;
  isBold?: boolean;
}

function HighlightWord({ word, range, progress, isBold }: HighlightWordProps) {
  const opacity = useTransform(progress, range, [0.22, 1]);

  return (
    <motion.span
      style={{ opacity }}
      className={isBold ? 'text-[#0A0A0F]' : 'text-[#0A0A0F]'}
    >
      {word}{' '}
    </motion.span>
  );
}

export function ProblemSection() {
  const { problem } = eventConfig;
  const containerRef = useRef<HTMLDivElement>(null);
  const shouldReduceMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 0.85', 'end 0.45'],
  });

  const sentencesWords = problem.sentences.map((sentence) => sentence.split(/\s+/));
  const boldWords = problem.boldLine.split(/\s+/);
  const totalWords =
    sentencesWords.reduce((acc, words) => acc + words.length, 0) + boldWords.length;

  let runningIndex = 0;

  return (
    <section
      id="problem"
      className="bg-[#F5F3FF] py-20 text-[#0A0A0F] sm:py-28 lg:py-32"
    >
      <div ref={containerRef} className="mx-auto max-w-4xl px-4 sm:px-6">
        <Reveal>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#5B21B6]">
            {problem.kicker}
          </p>
          <h2 className="mt-4 font-display text-3xl font-bold leading-[1.08] tracking-tight text-[#0A0A0F] text-balance sm:text-4xl lg:text-5xl">
            {problem.headline}
          </h2>
        </Reveal>

        {shouldReduceMotion ? (
          <Reveal delay={0.08} className="mt-8 space-y-5">
            {problem.sentences.map((sentence) => (
              <p
                key={sentence}
                className="text-lg leading-relaxed text-[#0A0A0F]/80 sm:text-xl"
              >
                {sentence}
              </p>
            ))}
            <p className="pt-2 font-display text-xl font-bold leading-snug tracking-tight text-[#5B21B6] sm:text-2xl">
              {problem.boldLine}
            </p>
          </Reveal>
        ) : (
          <div className="mt-8 space-y-5">
            {sentencesWords.map((words, sIdx) => (
              <p
                key={sIdx}
                className="text-lg leading-relaxed text-[#0A0A0F] sm:text-xl"
              >
                {words.map((word, wIdx) => {
                  const start = (runningIndex / totalWords) * 0.88;
                  const end = Math.min(1, start + 0.14);
                  runningIndex += 1;

                  return (
                    <HighlightWord
                      key={`${sIdx}-${wIdx}`}
                      word={word}
                      range={[start, end]}
                      progress={scrollYProgress}
                    />
                  );
                })}
              </p>
            ))}

            <p className="pt-2 font-display text-xl font-bold leading-snug tracking-tight sm:text-2xl">
              {boldWords.map((word, wIdx) => {
                const start = (runningIndex / totalWords) * 0.88;
                const end = Math.min(1, start + 0.14);
                runningIndex += 1;

                return (
                  <HighlightWord
                    key={`bold-${wIdx}`}
                    word={word}
                    range={[start, end]}
                    progress={scrollYProgress}
                    isBold
                  />
                );
              })}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
