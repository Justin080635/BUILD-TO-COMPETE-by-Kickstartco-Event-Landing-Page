import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { eventConfig } from '../config/eventConfig';
import { Reveal } from './Reveal';

interface FaqSectionProps {
  mode?: 'mini' | 'full';
}

export function FaqSection({ mode = 'mini' }: FaqSectionProps) {
  const { faq } = eventConfig;
  const shouldReduceMotion = useReducedMotion();
  const isMini = mode === 'mini';

  const visibleItems = isMini ? faq.items.slice(0, faq.miniLimit) : faq.items;
  const [openId, setOpenId] = useState<string | null>(visibleItems[0]?.id ?? null);

  const toggleItem = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      id="faq"
      className="bg-[#F5F3FF] py-20 text-[#0A0A0F] sm:py-28 lg:py-32"
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <Reveal>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#5B21B6]">
            {faq.kicker}
          </p>
          {isMini ? (
            <h2 className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-tight text-[#0A0A0F] text-balance sm:text-4xl lg:text-5xl">
              {faq.miniHeadline}
            </h2>
          ) : (
            <h1 className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-tight text-[#0A0A0F] text-balance sm:text-4xl lg:text-5xl">
              {faq.headline}
            </h1>
          )}
          {!isMini && (
            <p className="mt-4 max-w-xl text-base text-[#0A0A0F]/72">
              {faq.subhead}
            </p>
          )}
        </Reveal>

        <div className="mt-10 divide-y divide-[#0A0A0F]/12 border-y border-[#0A0A0F]/12 sm:mt-12">
          {visibleItems.map((item, idx) => {
            const isOpen = openId === item.id;
            const panelId = `faq-panel-${mode}-${item.id}`;
            const buttonId = `faq-button-${mode}-${item.id}`;

            return (
              <motion.div
                key={item.id}
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
                whileInView={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: shouldReduceMotion ? 0.35 : 0.48,
                  delay: shouldReduceMotion ? 0 : idx * 0.08,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="py-1"
              >
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleItem(item.id)}
                    className="flex min-h-[60px] w-full items-center justify-between gap-4 py-4 text-left transition-colors hover:text-[#5B21B6]"
                  >
                    <span className="flex flex-wrap items-baseline gap-2.5 pr-4">
                      <span className="font-display text-lg font-bold tracking-tight sm:text-xl">
                        {item.question}
                      </span>
                      {item.badge && (
                        <span className="font-mono text-xs font-semibold text-[#5B21B6]">
                          · {item.badge}
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-[#5B21B6] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </h3>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  hidden={!isOpen}
                  className="pb-6 pr-8"
                >
                  <p className="text-sm leading-relaxed text-[#0A0A0F]/75 sm:text-base">
                    {item.answer}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>

        {isMini && (
          <div className="mt-8">
            <Link
              to="/faq"
              className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#5B21B6] underline decoration-[#5B21B6]/40 underline-offset-4 transition-colors hover:text-[#0A0A0F] hover:decoration-[#0A0A0F]"
            >
              <span>{faq.moreLinkLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
