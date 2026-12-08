import { useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  MailCheck,
  Search,
  Sparkles,
} from 'lucide-react';
import { eventConfig, type SelfReportedSource, type StageOption } from '../../config/eventConfig';
import { useEventSettings } from '../../contexts/EventSettingsContext';
import {
  logFormStarted,
  requestConfirmationResend,
  submitRegistration,
} from '../../services/registrationService';
import {
  checkBotRateLimit,
  normalizeEmail,
  recordRegistrationAttempt,
  validateChallenge,
  validateEmail,
  validateName,
  validateWhatsApp,
} from '../../utils/registrationValidation';
import { FloatingField } from './FloatingField';
import { SuccessPass } from './SuccessPass';

type FlowStatus =
  | 'form'
  | 'submitting'
  | 'morphed'
  | 'success'
  | 'duplicate'
  | 'duplicate_resent';

const STEP_VARIANTS = {
  enter: (dir: number) => ({
    opacity: 0,
    x: dir > 0 ? 28 : -28,
  }),
  center: {
    opacity: 1,
    x: 0,
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir > 0 ? -28 : 28,
  }),
};

export function RegistrationFlow() {
  const { registration } = eventConfig;
  const settings = useEventSettings();
  const shouldReduceMotion = useReducedMotion();
  const mountedAtRef = useRef<number>(Date.now());

  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [flowStatus, setFlowStatus] = useState<FlowStatus>('form');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [issuedTicketNumber, setIssuedTicketNumber] = useState('');

  // Step 1 fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState(registration.countries[0]?.code ?? 'NG');
  const [whatsappInput, setWhatsappInput] = useState('');

  // Step 2 fields
  const [stage, setStage] = useState<StageOption['id'] | ''>('');
  const [industryQuery, setIndustryQuery] = useState('');
  const [selectedIndustry, setSelectedIndustry] = useState('');
  const [customIndustry, setCustomIndustry] = useState('');
  const [hearAbout, setHearAbout] = useState<SelfReportedSource | ''>('');
  const [hearAboutOther, setHearAboutOther] = useState('');
  const [friendReferral, setFriendReferral] = useState('');
  const [challenge, setChallenge] = useState('');

  // Step 3 fields
  const [consentChecked, setConsentChecked] = useState(false);

  // Honeypot anti-bot field
  const [honeypot, setHoneypot] = useState('');

  // Touched tracking (on blur, never aggressive)
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [resending, setResending] = useState(false);

  const markTouched = (field: string) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  };

  const selectedCountry = useMemo(
    () =>
      registration.countries.find((c) => c.code === countryCode) ??
      registration.countries[0],
    [countryCode, registration.countries]
  );

  // Live validation evaluations
  const nameCheck = useMemo(() => validateName(name), [name]);
  const emailCheck = useMemo(() => validateEmail(email), [email]);
  const whatsappCheck = useMemo(
    () => validateWhatsApp(whatsappInput, selectedCountry?.dialCode ?? '+234'),
    [whatsappInput, selectedCountry]
  );

  const resolvedIndustry = useMemo(() => {
    if (selectedIndustry === 'Other') {
      return customIndustry.trim();
    }
    return selectedIndustry;
  }, [selectedIndustry, customIndustry]);

  const industryValid = resolvedIndustry.length >= 2 && resolvedIndustry.length <= 80;
  const hearAboutValid =
    Boolean(hearAbout) &&
    (hearAbout !== 'Other' ||
      (hearAboutOther.trim().length >= 2 && hearAboutOther.trim().length <= 80));

  const challengeCheck = useMemo(
    () =>
      validateChallenge(
        challenge,
        registration.fields.challengeMinChars,
        registration.fields.challengeMaxChars
      ),
    [challenge, registration.fields.challengeMinChars, registration.fields.challengeMaxChars]
  );

  const step1Valid = nameCheck.valid && emailCheck.valid && whatsappCheck.valid;
  const step2Valid = Boolean(stage) && industryValid && hearAboutValid && challengeCheck.valid;
  const step3Valid = step1Valid && step2Valid && consentChecked;

  const filteredIndustries = useMemo(() => {
    const q = industryQuery.trim().toLowerCase();
    if (!q) return registration.industries;
    return registration.industries.filter((ind) => ind.toLowerCase().includes(q));
  }, [industryQuery, registration.industries]);

  const activeStageOption = useMemo(
    () => registration.stageOptions.find((opt) => opt.id === stage),
    [registration.stageOptions, stage]
  );

  const goToStep = (targetStep: number) => {
    if (targetStep === stepIndex) return;
    setDirection(targetStep > stepIndex ? 1 : -1);
    setStepIndex(targetStep);
    setSubmitError(null);
  };

  const handleNext = () => {
    if (stepIndex === 0) {
      setTouched((prev) => ({ ...prev, name: true, email: true, whatsapp: true }));
      if (!step1Valid) return;
      setEmail(emailCheck.normalized);
      goToStep(1);
      return;
    }

    if (stepIndex === 1) {
      setTouched((prev) => ({
        ...prev,
        stage: true,
        industry: true,
        customIndustry: true,
        hearAbout: true,
        hearAboutOther: true,
        challenge: true,
      }));
      if (!step2Valid) return;
      goToStep(2);
    }
  };

  const handleApplyEmailSuggestion = () => {
    if (!emailCheck.suggestion) return;
    setEmail(emailCheck.suggestion);
    markTouched('email');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!step3Valid || flowStatus === 'submitting' || flowStatus === 'morphed') {
      return;
    }

    // Honeypot + minimum human interaction time check
    if (honeypot.trim().length > 0 || Date.now() - mountedAtRef.current < 1200) {
      setSubmitError('Please review your details and try submitting again.');
      return;
    }

    const rateCheck = checkBotRateLimit();
    if (!rateCheck.allowed) {
      setSubmitError(
        `Too many recent attempts. Please wait ${rateCheck.waitSeconds}s before trying again.`
      );
      return;
    }

    recordRegistrationAttempt();
    setFlowStatus('submitting');

    try {
      const result = await submitRegistration({
        name: nameCheck.normalized,
        email: emailCheck.normalized,
        whatsapp: whatsappCheck.normalized,
        stage: stage as StageOption['id'],
        industry: resolvedIndustry,
        challenge: challengeCheck.normalized,
        selfReportedSource: hearAbout as SelfReportedSource,
        selfReportedOther: hearAboutOther,
        friendReferral,
      });

      if (result.status === 'duplicate') {
        setFlowStatus('duplicate');
        return;
      }

      setIssuedTicketNumber(result.ticketNumber);

      // Morph submit button into checkmark, then reveal Attendee Pass
      setFlowStatus('morphed');
      window.setTimeout(
        () => {
          setFlowStatus('success');
        },
        shouldReduceMotion ? 150 : 620
      );
    } catch (err) {
      setFlowStatus('form');
      const fallbackMsg =
        'We could not complete your registration due to a connection issue. Please try again.';
      setSubmitError(err instanceof Error && err.message ? err.message : fallbackMsg);
    }
  };

  const handleResendConfirmation = async () => {
    if (resending) return;
    setResending(true);
    setSubmitError(null);

    try {
      await requestConfirmationResend(emailCheck.normalized);
      setFlowStatus('duplicate_resent');
    } catch {
      setSubmitError('Could not queue your resend request right now. Please try again.');
    } finally {
      setResending(false);
    }
  };

  if (flowStatus === 'success' && issuedTicketNumber) {
    return (
      <>
        <Helmet>
          <meta name="robots" content="noindex, nofollow" />
        </Helmet>
        <SuccessPass
          fullName={nameCheck.normalized}
          email={emailCheck.normalized}
          ticketNumber={issuedTicketNumber}
        />
      </>
    );
  }

  if (!settings.registrationOpen) {
    return (
      <div className="relative overflow-hidden rounded-[28px] border border-[#8B5CF6]/35 bg-[#12121B] p-7 text-center text-white shadow-[0_24px_80px_rgba(91,33,182,0.22)] sm:rounded-[32px] sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A78BFA]">
          {registration.kicker}
        </p>
        <h3 className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Registration is currently closed.
        </h3>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/75">
          Seats for {settings.dateLabel} are currently paused. Join the Kickstartco community to
          receive updates when new seats or session replays open.
        </p>
        {settings.whatsappCommunityUrl && (
          <a
            href={settings.whatsappCommunityUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="cta-glow mt-6 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#C4B5FD]/45 bg-gradient-to-b from-[#9F7AEA] via-[#7C3AED] to-[#5B21B6] px-7 py-3 text-sm font-semibold text-white"
          >
            <span>{registration.whatsappCtaLabel}</span>
          </a>
        )}
      </div>
    );
  }

  const progressFraction =
    flowStatus === 'morphed' ? 1 : (stepIndex + 1) / registration.steps.length;
  const isConfirmationState =
    flowStatus === 'morphed' ||
    flowStatus === 'duplicate' ||
    flowStatus === 'duplicate_resent';

  return (
    <motion.div
      layout={!shouldReduceMotion}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden rounded-[28px] border border-[#8B5CF6]/35 bg-[#12121B] p-6 text-white shadow-[0_24px_80px_rgba(91,33,182,0.22)] sm:rounded-[32px] sm:p-9"
    >
      {isConfirmationState && (
        <Helmet>
          <meta name="robots" content="noindex, nofollow" />
        </Helmet>
      )}
      {/* Top kicker + progress track */}
      <div className="mb-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold tracking-wide text-[#A78BFA]">
            {registration.kicker}
          </p>
          <span className="font-mono text-xs font-medium text-white/55 tabular-nums">
            Step {stepIndex + 1} / {registration.steps.length}
          </span>
        </div>

        {/* Step dots that morph into checkmarks + animated purple glow progress bar */}
        <div className="mt-5">
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <motion.div
              initial={false}
              animate={{ scaleX: progressFraction }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.4, ease: [0.16, 1, 0.3, 1] }}
              style={{ originX: 0 }}
              className="h-full w-full rounded-full bg-gradient-to-r from-[#5B21B6] via-[#8B5CF6] to-[#DDD6FE] shadow-[0_0_16px_rgba(139,92,246,0.85)]"
            />
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {registration.steps.map((step, idx) => {
              const isCompleted =
                idx < stepIndex ||
                (idx === 0 && step1Valid && stepIndex > 0) ||
                (idx === 1 && step2Valid && stepIndex > 1) ||
                flowStatus === 'morphed';
              const isCurrent = idx === stepIndex && flowStatus !== 'morphed';
              const canJump = idx < stepIndex && flowStatus === 'form';

              return (
                <button
                  key={step.id}
                  type="button"
                  disabled={!canJump}
                  onClick={() => canJump && goToStep(idx)}
                  className={`flex min-h-[40px] items-center gap-2 rounded-xl px-2 py-1 text-left transition-colors ${
                    canJump ? 'cursor-pointer hover:bg-white/5' : 'cursor-default'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold transition-all duration-200 ${
                      isCompleted
                        ? 'border-[#8B5CF6] bg-[#8B5CF6] text-white shadow-[0_0_12px_rgba(139,92,246,0.65)]'
                        : isCurrent
                        ? 'border-[#A78BFA] bg-[#5B21B6]/50 text-white shadow-[0_0_12px_rgba(139,92,246,0.4)]'
                        : 'border-white/15 bg-white/[0.03] text-white/45'
                    }`}
                  >
                    <AnimatePresence mode="wait">
                      {isCompleted ? (
                        <motion.span
                          key="check"
                          initial={shouldReduceMotion ? { opacity: 1 } : { scale: 0.4, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.4, opacity: 0 }}
                          transition={{ duration: 0.18 }}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </motion.span>
                      ) : (
                        <motion.span
                          key="num"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                        >
                          {idx + 1}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </span>
                  <span
                    className={`truncate text-xs font-medium ${
                      isCurrent || isCompleted ? 'text-white' : 'text-white/45'
                    }`}
                  >
                    {step.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Duplicate Email Recovery View */}
      {flowStatus === 'duplicate' || flowStatus === 'duplicate_resent' ? (
        <motion.div
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-[#8B5CF6]/35 bg-[#0A0A0F]/80 p-6 sm:p-7"
        >
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5B21B6]/40 text-[#DDD6FE]">
              <MailCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-xl font-bold text-white sm:text-2xl">
                {registration.duplicate.title}
              </h3>
              <p className="mt-1 text-xs font-medium text-[#A78BFA]">{emailCheck.normalized}</p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-white/80">
            {flowStatus === 'duplicate_resent'
              ? registration.duplicate.resendSuccess
              : registration.duplicate.message}
          </p>

          {submitError && (
            <p
              role="alert"
              className="mt-3 flex items-center gap-2 text-xs font-medium text-[#DDD6FE]"
            >
              <AlertCircle className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
              <span>{submitError}</span>
            </p>
          )}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            {flowStatus === 'duplicate' ? (
              <button
                type="button"
                disabled={resending}
                onClick={handleResendConfirmation}
                className="cta-glow inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#8B5CF6] to-[#5B21B6] px-6 py-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                {resending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <span>{registration.buttons.resendConfirmation}</span>
                )}
              </button>
            ) : (
              <a
                href={settings.whatsappCommunityUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="cta-glow inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#8B5CF6] to-[#5B21B6] px-6 py-3 text-sm font-semibold text-white"
              >
                <span>{registration.whatsappCtaLabel}</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                setFlowStatus('form');
                goToStep(0);
              }}
              className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-white/85 hover:bg-white/10"
            >
              {registration.buttons.editEmail}
            </button>
          </div>
        </motion.div>
      ) : (
        <form
          onSubmit={handleSubmit}
          onFocusCapture={() => {
            void logFormStarted();
          }}
          noValidate
        >
          {/* Honeypot field against automated bots */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label htmlFor="company_website">Company website</label>
            <input
              id="company_website"
              name="company_website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          <AnimatePresence mode="wait" custom={direction}>
            {stepIndex === 0 && (
              <motion.div
                key="step-1"
                custom={direction}
                variants={shouldReduceMotion ? undefined : STEP_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-5"
              >
                <div>
                  <h3 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    {registration.steps[0].title}
                  </h3>
                  <p className="mt-1.5 text-sm text-white/70">{registration.steps[0].subtitle}</p>
                </div>

                <FloatingField
                  id="reg-name"
                  label={registration.fields.nameLabel}
                  value={name}
                  onChange={setName}
                  onBlur={() => markTouched('name')}
                  type="text"
                  autoComplete="name"
                  inputMode="text"
                  placeholder={registration.fields.namePlaceholder}
                  maxLength={120}
                  showValidation={Boolean(touched.name)}
                  isValid={nameCheck.valid}
                  error={nameCheck.error}
                />

                <FloatingField
                  id="reg-email"
                  label={registration.fields.emailLabel}
                  value={email}
                  onChange={setEmail}
                  onBlur={() => {
                    markTouched('email');
                    setEmail((prev) => normalizeEmail(prev));
                  }}
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder={registration.fields.emailPlaceholder}
                  maxLength={254}
                  showValidation={Boolean(touched.email)}
                  isValid={emailCheck.valid}
                  error={emailCheck.error}
                  footerSlot={
                    emailCheck.suggestion ? (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#DDD6FE]">
                        <span>
                          Did you mean{' '}
                          <strong className="font-semibold text-white">
                            {emailCheck.suggestion.split('@')[1]}
                          </strong>
                          ?
                        </span>
                        <button
                          type="button"
                          onClick={handleApplyEmailSuggestion}
                          className="rounded-lg border border-[#8B5CF6]/50 bg-[#5B21B6]/35 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#5B21B6]"
                        >
                          Use {emailCheck.suggestion}
                        </button>
                      </div>
                    ) : undefined
                  }
                />

                <FloatingField
                  id="reg-whatsapp"
                  label={registration.fields.whatsappLabel}
                  value={whatsappInput}
                  onChange={setWhatsappInput}
                  onBlur={() => markTouched('whatsapp')}
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder={selectedCountry?.example ?? registration.fields.whatsappPlaceholder}
                  maxLength={24}
                  showValidation={Boolean(touched.whatsapp)}
                  isValid={whatsappCheck.valid}
                  error={whatsappCheck.error}
                  leftAdornment={
                    <label className="flex items-center">
                      <span className="sr-only">Country dial code</span>
                      <select
                        aria-label="Country dial code"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="min-h-[44px] max-w-[112px] cursor-pointer bg-transparent text-xs font-semibold text-[#DDD6FE] outline-none sm:text-sm"
                      >
                        {registration.countries.map((c) => (
                          <option
                            key={c.code}
                            value={c.code}
                            className="bg-[#12121B] text-white"
                          >
                            {c.code} {c.dialCode || '+'}
                          </option>
                        ))}
                      </select>
                    </label>
                  }
                  footerSlot={
                    <p className="text-xs text-white/50">
                      {whatsappCheck.valid
                        ? `Saved as ${whatsappCheck.normalized}`
                        : registration.fields.whatsappHint}
                    </p>
                  }
                />
              </motion.div>
            )}

            {stepIndex === 1 && (
              <motion.div
                key="step-2"
                custom={direction}
                variants={shouldReduceMotion ? undefined : STEP_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-6"
              >
                <div>
                  <h3 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    {registration.steps[1].title}
                  </h3>
                  <p className="mt-1.5 text-sm text-white/70">{registration.steps[1].subtitle}</p>
                </div>

                {/* Selectable Stage Cards (not a dropdown) */}
                <div>
                  <p className="mb-3 text-xs font-semibold tracking-wide text-[#A78BFA]">
                    {registration.fields.stageLabel}
                  </p>
                  <div
                    role="radiogroup"
                    aria-label={registration.fields.stageLabel}
                    className="grid gap-3 sm:grid-cols-3"
                  >
                    {registration.stageOptions.map((option) => {
                      const isSelected = stage === option.id;
                      return (
                        <motion.button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
                          onClick={() => {
                            setStage(option.id);
                            markTouched('stage');
                          }}
                          className={`flex min-h-[48px] flex-col justify-between rounded-2xl border p-4 text-left transition-all duration-200 ${
                            isSelected
                              ? 'border-[#8B5CF6] bg-[#5B21B6]/25 shadow-[0_0_28px_rgba(139,92,246,0.32)]'
                              : 'border-white/15 bg-[#0A0A0F]/65 hover:border-white/30'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="font-display text-sm font-bold text-white">
                              {option.title}
                            </span>
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                isSelected
                                  ? 'border-[#8B5CF6] bg-[#8B5CF6] text-white'
                                  : 'border-white/25'
                              }`}
                            >
                              {isSelected && <Check className="h-3 w-3" aria-hidden="true" />}
                            </span>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-white/70">
                            {option.description}
                          </p>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>

                {/* Searchable Industry Chips + Other */}
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="industry-search"
                      className="text-xs font-semibold tracking-wide text-[#A78BFA]"
                    >
                      {registration.fields.industryLabel}
                    </label>
                    {selectedIndustry && (
                      <span className="text-xs font-medium text-[#DDD6FE]">
                        {selectedIndustry === 'Other' ? 'Custom' : selectedIndustry}
                      </span>
                    )}
                  </div>

                  <div className="relative mt-2.5">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45"
                      aria-hidden="true"
                    />
                    <input
                      id="industry-search"
                      type="search"
                      value={industryQuery}
                      onChange={(e) => setIndustryQuery(e.target.value)}
                      placeholder={registration.fields.industrySearchPlaceholder}
                      className="min-h-[48px] w-full rounded-2xl border border-white/15 bg-[#0A0A0F]/85 pl-10 pr-4 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#8B5CF6] focus:shadow-[0_0_0_3px_rgba(139,92,246,0.2)]"
                    />
                  </div>

                  <div
                    role="radiogroup"
                    aria-label={registration.fields.industryLabel}
                    className="mt-3 flex flex-wrap gap-2"
                  >
                    {filteredIndustries.map((ind) => {
                      const active = selectedIndustry === ind;
                      return (
                        <motion.button
                          key={ind}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                          onClick={() => {
                            setSelectedIndustry(ind);
                            markTouched('industry');
                          }}
                          className={`min-h-[42px] rounded-xl border px-3.5 py-2 text-xs font-medium transition-all ${
                            active
                              ? 'border-[#8B5CF6] bg-[#5B21B6] text-white shadow-[0_0_18px_rgba(139,92,246,0.4)]'
                              : 'border-white/15 bg-white/[0.04] text-white/80 hover:border-white/30 hover:text-white'
                          }`}
                        >
                          {ind}
                        </motion.button>
                      );
                    })}

                    <motion.button
                      type="button"
                      role="radio"
                      aria-checked={selectedIndustry === 'Other'}
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                      onClick={() => {
                        setSelectedIndustry('Other');
                        markTouched('industry');
                      }}
                      className={`min-h-[42px] rounded-xl border px-3.5 py-2 text-xs font-medium transition-all ${
                        selectedIndustry === 'Other'
                          ? 'border-[#8B5CF6] bg-[#5B21B6] text-white shadow-[0_0_18px_rgba(139,92,246,0.4)]'
                          : 'border-white/20 bg-white/[0.04] text-[#DDD6FE] hover:border-white/35'
                      }`}
                    >
                      Other
                    </motion.button>
                  </div>

                  <AnimatePresence>
                    {selectedIndustry === 'Other' && (
                      <motion.div
                        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        className="mt-3"
                      >
                        <FloatingField
                          id="reg-custom-industry"
                          label={registration.fields.industryOtherLabel}
                          value={customIndustry}
                          onChange={setCustomIndustry}
                          onBlur={() => markTouched('customIndustry')}
                          placeholder={registration.fields.industryOtherPlaceholder}
                          maxLength={80}
                          showValidation={Boolean(touched.customIndustry)}
                          isValid={customIndustry.trim().length >= 2}
                          error={
                            customIndustry.trim().length < 2
                              ? 'Please type your industry or business area.'
                              : undefined
                          }
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* How did you hear about us? (single-select required chips) */}
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-xs font-semibold tracking-wide text-[#A78BFA]">
                      {registration.fields.hearAboutLabel}
                    </p>
                    {hearAbout && (
                      <span className="text-xs font-medium text-[#DDD6FE]">
                        {hearAbout === 'Other' ? 'Custom' : hearAbout}
                      </span>
                    )}
                  </div>

                  <div
                    role="radiogroup"
                    aria-label={registration.fields.hearAboutLabel}
                    className="mt-3 flex flex-wrap gap-2"
                  >
                    {registration.hearAboutOptions.map((option) => {
                      const active = hearAbout === option;
                      return (
                        <motion.button
                          key={option}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                          onClick={() => {
                            setHearAbout(option);
                            markTouched('hearAbout');
                          }}
                          className={`min-h-[42px] rounded-xl border px-3.5 py-2 text-xs font-medium transition-all ${
                            active
                              ? 'border-[#8B5CF6] bg-[#5B21B6] text-white shadow-[0_0_18px_rgba(139,92,246,0.4)]'
                              : 'border-white/15 bg-white/[0.04] text-white/80 hover:border-white/30 hover:text-white'
                          }`}
                        >
                          {option}
                        </motion.button>
                      );
                    })}
                  </div>

                  <AnimatePresence>
                    {hearAbout === 'Other' && (
                      <motion.div
                        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        className="mt-3"
                      >
                        <FloatingField
                          id="reg-hear-other"
                          label={registration.fields.hearAboutOtherLabel}
                          value={hearAboutOther}
                          onChange={setHearAboutOther}
                          onBlur={() => markTouched('hearAboutOther')}
                          placeholder={registration.fields.hearAboutOtherPlaceholder}
                          maxLength={80}
                          showValidation={Boolean(touched.hearAboutOther)}
                          isValid={hearAboutOther.trim().length >= 2}
                          error={
                            hearAboutOther.trim().length < 2
                              ? 'Please tell us briefly where you heard about us.'
                              : undefined
                          }
                        />
                      </motion.div>
                    )}

                    {hearAbout === 'A friend or colleague' && (
                      <motion.div
                        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        className="mt-3"
                      >
                        <FloatingField
                          id="reg-friend-ref"
                          label={registration.fields.friendReferralLabel}
                          value={friendReferral}
                          onChange={setFriendReferral}
                          onBlur={() => markTouched('friendReferral')}
                          placeholder={registration.fields.friendReferralPlaceholder}
                          maxLength={120}
                          showValidation={false}
                          isValid
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Biggest Business-Building Challenge Textarea */}
                <div>
                  <FloatingField
                    id="reg-challenge"
                    label={registration.fields.challengeLabel}
                    value={challenge}
                    onChange={setChallenge}
                    onBlur={() => markTouched('challenge')}
                    multiline
                    rows={3}
                    maxLength={registration.fields.challengeMaxChars}
                    placeholder={registration.fields.challengePlaceholder}
                    showValidation={Boolean(touched.challenge)}
                    isValid={challengeCheck.valid}
                    error={challengeCheck.error}
                    footerSlot={
                      <div className="flex items-center justify-between text-xs text-white/50">
                        <span>Minimum {registration.fields.challengeMinChars} characters</span>
                        <span className="font-mono tabular-nums">
                          {challenge.length} / {registration.fields.challengeMaxChars}
                        </span>
                      </div>
                    }
                  />
                </div>
              </motion.div>
            )}

            {stepIndex === 2 && (
              <motion.div
                key="step-3"
                custom={direction}
                variants={shouldReduceMotion ? undefined : STEP_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: shouldReduceMotion ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-6"
              >
                <div>
                  <h3 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    {registration.steps[2].title}
                  </h3>
                  <p className="mt-1.5 text-sm text-white/70">{registration.steps[2].subtitle}</p>
                </div>

                {/* Summary Review Box */}
                <div className="divide-y divide-white/10 rounded-2xl border border-white/15 bg-[#0A0A0F]/75">
                  <div className="flex items-start justify-between gap-4 p-4 sm:p-5">
                    <div className="space-y-1 text-sm">
                      <p className="text-xs font-semibold text-[#A78BFA]">Attendee</p>
                      <p className="font-semibold text-white">{nameCheck.normalized}</p>
                      <p className="text-white/75">{emailCheck.normalized}</p>
                      <p className="font-mono text-xs text-white/65 tabular-nums">
                        {whatsappCheck.normalized}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => goToStep(0)}
                      className="min-h-[40px] rounded-xl border border-white/15 px-3 text-xs font-semibold text-[#DDD6FE] hover:bg-white/10"
                    >
                      Edit
                    </button>
                  </div>

                  <div className="flex items-start justify-between gap-4 p-4 sm:p-5">
                    <div className="space-y-1 text-sm">
                      <p className="text-xs font-semibold text-[#A78BFA]">Stage & Focus</p>
                      <p className="font-semibold text-white">
                        {activeStageOption?.title} · {resolvedIndustry}
                      </p>
                      <p className="text-xs text-white/65">
                        Heard via:{' '}
                        {hearAbout === 'Other' && hearAboutOther.trim()
                          ? `${hearAbout} (${hearAboutOther.trim()})`
                          : hearAbout === 'A friend or colleague' && friendReferral.trim()
                          ? `${hearAbout} (${friendReferral.trim()})`
                          : hearAbout}
                      </p>
                      <p className="text-xs leading-relaxed text-white/70">
                        “{challengeCheck.normalized}”
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className="min-h-[40px] shrink-0 rounded-xl border border-white/15 px-3 text-xs font-semibold text-[#DDD6FE] hover:bg-white/10"
                    >
                      Edit
                    </button>
                  </div>
                </div>

                {/* Consent Checkbox */}
                <label className="flex min-h-[48px] cursor-pointer items-start gap-3.5 rounded-2xl border border-white/15 bg-white/[0.03] p-4 transition-colors hover:border-[#8B5CF6]/45">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    aria-required="true"
                    className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-[#8B5CF6]"
                  />
                  <span className="text-xs leading-relaxed text-white/80 sm:text-sm">
                    {registration.fields.consentLabel}
                  </span>
                </label>
              </motion.div>
            )}
          </AnimatePresence>

          {submitError && (
            <div
              role="alert"
              aria-live="polite"
              className="mt-4 flex items-start gap-2 rounded-xl border border-[#DDD6FE]/30 bg-[#5B21B6]/25 px-4 py-3 text-xs font-medium text-[#F5F3FF]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#A78BFA]" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Action Row */}
          <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            {stepIndex > 0 ? (
              <button
                type="button"
                disabled={flowStatus === 'submitting' || flowStatus === 'morphed'}
                onClick={() => goToStep(stepIndex - 1)}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-white/85 transition-colors hover:bg-white/10 disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{registration.buttons.back}</span>
              </button>
            ) : (
              <p className="text-center text-xs text-white/50 sm:text-left">
                Free access · No payment card required
              </p>
            )}

            {stepIndex < 2 ? (
              <button
                type="button"
                disabled={stepIndex === 0 ? !step1Valid : !step2Valid}
                onClick={handleNext}
                className="cta-glow inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#C4B5FD]/40 bg-gradient-to-b from-[#9F7AEA] via-[#7C3AED] to-[#5B21B6] px-7 py-3 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-all duration-150 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:hover:translate-y-0"
              >
                <span>{registration.buttons.next}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <motion.button
                type="submit"
                disabled={!step3Valid || flowStatus === 'submitting' || flowStatus === 'morphed'}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
                className="cta-glow inline-flex min-h-[52px] min-w-[210px] items-center justify-center gap-2.5 rounded-2xl border border-[#C4B5FD]/45 bg-gradient-to-b from-[#9F7AEA] via-[#7C3AED] to-[#5B21B6] px-8 py-3.5 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-all duration-150 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:hover:translate-y-0"
              >
                <AnimatePresence mode="wait">
                  {flowStatus === 'submitting' ? (
                    <motion.span
                      key="loading"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="inline-flex items-center gap-2"
                    >
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>{registration.buttons.submitting}</span>
                    </motion.span>
                  ) : flowStatus === 'morphed' ? (
                    <motion.span
                      key="morphed"
                      initial={shouldReduceMotion ? { opacity: 1 } : { scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="inline-flex items-center gap-2"
                    >
                      <Check className="h-5 w-5" aria-hidden="true" />
                      <span>{registration.buttons.submitted}</span>
                    </motion.span>
                  ) : (
                    <motion.span
                      key="idle"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="inline-flex items-center gap-2"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>{registration.buttons.submit}</span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            )}
          </div>
        </form>
      )}
    </motion.div>
  );
}
