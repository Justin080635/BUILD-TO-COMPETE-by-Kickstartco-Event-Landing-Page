import { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useReducedMotion } from 'motion/react';

interface CountUpNumberProps {
  value: number;
  padZero?: boolean;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  duration?: number;
}

export function CountUpNumber({
  value,
  padZero = false,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
  duration = 0.7,
}: CountUpNumberProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, amount: 0.2 });
  const shouldReduceMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState<number>(() =>
    shouldReduceMotion ? value : 0
  );
  const hasCountedRef = useRef(false);

  useEffect(() => {
    if (shouldReduceMotion) {
      setDisplayValue(value);
      hasCountedRef.current = true;
      return;
    }

    if (!isInView) return;

    const startFrom = hasCountedRef.current ? displayValue : 0;
    const animDuration = hasCountedRef.current ? 0.22 : Math.min(duration, 0.75);
    hasCountedRef.current = true;
    const factor = 10 ** decimals;

    const controls = animate(startFrom, value, {
      duration: animDuration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        setDisplayValue(Math.round(latest * factor) / factor);
      },
    });

    return () => controls.stop();
  }, [isInView, value, shouldReduceMotion, duration, decimals]);

  const formatted = padZero
    ? String(Math.max(0, Math.round(displayValue))).padStart(2, '0')
    : decimals > 0
    ? displayValue.toFixed(decimals)
    : String(Math.round(displayValue));

  return (
    <motion.span
      ref={ref}
      initial={shouldReduceMotion ? { opacity: 0 } : undefined}
      whileInView={shouldReduceMotion ? { opacity: 1 } : undefined}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.4 }}
      className={`tabular-nums ${className}`}
    >
      {prefix}
      {formatted}
      {suffix}
    </motion.span>
  );
}
