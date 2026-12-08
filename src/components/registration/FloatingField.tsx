import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, Check } from 'lucide-react';

interface FloatingFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  type?: 'text' | 'email' | 'tel';
  autoComplete?: string;
  inputMode?: 'text' | 'email' | 'tel';
  placeholder?: string;
  error?: string;
  showValidation?: boolean;
  isValid?: boolean;
  maxLength?: number;
  multiline?: boolean;
  rows?: number;
  leftAdornment?: ReactNode;
  footerSlot?: ReactNode;
}

export function FloatingField({
  id,
  label,
  value,
  onChange,
  onBlur,
  type = 'text',
  autoComplete,
  inputMode,
  placeholder,
  error,
  showValidation = false,
  isValid = false,
  maxLength,
  multiline = false,
  rows = 3,
  leftAdornment,
  footerSlot,
}: FloatingFieldProps) {
  const [focused, setFocused] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  const hasError = Boolean(showValidation && error);
  const showCheck = Boolean(showValidation && isValid && !hasError);
  const isFloating = focused || value.length > 0 || Boolean(leftAdornment);

  const sharedInputClasses =
    'w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30 sm:text-base';

  return (
    <div className="w-full">
      <motion.div
        animate={
          hasError && !shouldReduceMotion
            ? { x: [0, -6, 6, -4, 4, 0] }
            : { x: 0 }
        }
        transition={{ duration: 0.35, ease: 'easeInOut' }}
        className={`relative rounded-2xl border bg-[#0A0A0F]/85 transition-shadow duration-200 ${
          focused
            ? 'border-[#8B5CF6] shadow-[0_0_0_3px_rgba(139,92,246,0.22),0_0_26px_rgba(139,92,246,0.18)]'
            : hasError
            ? 'border-[#DDD6FE]/65 shadow-[0_0_0_2px_rgba(221,214,254,0.14)]'
            : 'border-white/15 hover:border-white/25'
        }`}
      >
        <div className={`flex ${multiline ? 'items-start' : 'items-center'} gap-2 px-4`}>
          {leftAdornment && (
            <div className="shrink-0 border-r border-white/12 pr-2.5">{leftAdornment}</div>
          )}

          <div className={`relative flex-1 ${multiline ? 'pb-3 pt-6' : 'min-h-[56px] pb-2 pt-5'}`}>
            <label
              htmlFor={id}
              className={`pointer-events-none absolute left-0 origin-left transition-all duration-150 ${
                isFloating
                  ? 'top-2 text-[11px] font-semibold tracking-wide text-[#A78BFA]'
                  : multiline
                  ? 'top-4 text-sm text-white/55'
                  : 'top-1/2 -translate-y-1/2 text-sm text-white/55'
              }`}
            >
              {label}
            </label>

            {multiline ? (
              <textarea
                id={id}
                rows={rows}
                value={value}
                maxLength={maxLength}
                placeholder={focused ? placeholder : ''}
                onFocus={() => setFocused(true)}
                onBlur={() => {
                  setFocused(false);
                  onBlur?.();
                }}
                onChange={(e) => onChange(e.target.value)}
                aria-invalid={hasError}
                aria-describedby={hasError ? `${id}-error` : undefined}
                className={`${sharedInputClasses} resize-none leading-relaxed`}
              />
            ) : (
              <input
                id={id}
                type={type}
                value={value}
                autoComplete={autoComplete}
                inputMode={inputMode}
                maxLength={maxLength}
                placeholder={isFloating ? placeholder : ''}
                onFocus={() => setFocused(true)}
                onBlur={() => {
                  setFocused(false);
                  onBlur?.();
                }}
                onChange={(e) => onChange(e.target.value)}
                aria-invalid={hasError}
                aria-describedby={hasError ? `${id}-error` : undefined}
                className={`${sharedInputClasses} h-7`}
              />
            )}
          </div>

          <AnimatePresence>
            {showCheck && (
              <motion.span
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                aria-hidden="true"
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#5B21B6]/45 text-[#DDD6FE] ${
                  multiline ? 'mt-4' : ''
                }`}
              >
                <Check className="h-3.5 w-3.5" />
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        {/* Animated border draw-in along bottom edge on focus */}
        <motion.span
          aria-hidden="true"
          initial={false}
          animate={{ scaleX: focused ? 1 : 0, opacity: focused ? 1 : 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute inset-x-4 bottom-0 h-[2px] origin-center rounded-full bg-gradient-to-r from-[#5B21B6] via-[#8B5CF6] to-[#DDD6FE]"
        />
      </motion.div>

      <div aria-live="polite" className="min-h-[20px]">
        <AnimatePresence mode="wait">
          {hasError ? (
            <motion.p
              key="error"
              id={`${id}-error`}
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-[#DDD6FE]"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A78BFA]" aria-hidden="true" />
              <span>{error}</span>
            </motion.p>
          ) : footerSlot ? (
            <motion.div
              key="footer"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-1.5"
            >
              {footerSlot}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
