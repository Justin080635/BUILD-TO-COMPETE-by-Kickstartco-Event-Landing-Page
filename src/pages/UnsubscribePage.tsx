import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { CheckCircle2, Loader2, MailX, ShieldCheck } from 'lucide-react';
import { SEO } from '../components/SEO';
import { eventConfig } from '../config/eventConfig';
import { db } from '../lib/firebase';

const TOKEN_REGEX = /^[a-zA-Z0-9_-]{32,128}$/;
const REG_ID_REGEX = /^[a-f0-9]{64}$/;

export function UnsubscribePage() {
  const [searchParams] = useSearchParams();
  const registrationId = (searchParams.get('rid') ?? '').trim().toLowerCase();
  const token = (searchParams.get('t') ?? '').trim();
  const logId = (searchParams.get('lid') ?? '').trim();

  const validParams = REG_ID_REGEX.test(registrationId) && TOKEN_REGEX.test(token);
  const localDoneKey = validParams ? `btc_unsub_done_${token.slice(0, 16)}` : '';

  const [status, setStatus] = useState<'idle' | 'processing' | 'done' | 'invalid' | 'error'>(() => {
    if (!validParams) return 'invalid';
    try {
      if (localDoneKey && localStorage.getItem(localDoneKey) === '1') {
        return 'done';
      }
    } catch {
      // Ignore storage error
    }
    return 'idle';
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const performUnsubscribe = async () => {
    if (!validParams) {
      setStatus('invalid');
      return;
    }

    setStatus('processing');
    setErrorMessage(null);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'unsubscribeTokens', token), {
        registrationId,
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'registrations', registrationId), {
        unsubscribed: true,
        unsubscribedAt: serverTimestamp(),
      });

      if (logId && /^[a-zA-Z0-9_-]{1,128}$/.test(logId)) {
        const eventRef = doc(collection(db, 'email_events'));
        batch.set(eventRef, {
          type: 'unsubscribe',
          logId,
          registrationId,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      try {
        localStorage.setItem(localDoneKey, '1');
      } catch {
        // Ignore storage errors
      }
      setStatus('done');
    } catch (err) {
      // If token was already redeemed earlier in another browser/session, the token create fails with permission-denied.
      const code = typeof (err as { code?: unknown })?.code === 'string' ? (err as { code: string }).code : '';
      if (code === 'permission-denied') {
        setErrorMessage(
          'This unsubscribe link has already been processed or could not be verified. If you still receive emails, contact hello@kickstartco.org.'
        );
      } else {
        setErrorMessage('Could not update your email preferences right now. Please try again.');
      }
      setStatus('error');
    }
  };

  useEffect(() => {
    if (status === 'idle' && validParams) {
      void performUnsubscribe();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <SEO
        title={`Unsubscribe | ${eventConfig.brand.eventName}`}
        description={`Manage email preferences for ${eventConfig.brand.eventName}.`}
        path="/unsubscribe"
        noindex
      />

      <section className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4 py-16 text-white">
        <div className="w-full rounded-[28px] border border-white/15 bg-[#12121B] p-7 text-center shadow-[0_24px_80px_rgba(91,33,182,0.22)] sm:p-9">
          {status === 'processing' && (
            <>
              <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#8B5CF6]" aria-hidden="true" />
              <h1 className="mt-4 font-display text-2xl font-bold text-white">
                Updating preferences...
              </h1>
              <p className="mt-2 text-sm text-white/65">
                Removing your email from {eventConfig.brand.eventName} reminders.
              </p>
            </>
          )}

          {status === 'done' && (
            <>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#5B21B6]/30 text-[#DDD6FE]">
                <CheckCircle2 className="h-6 w-6 text-[#A78BFA]" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-display text-2xl font-bold text-white">
                You&apos;ve been unsubscribed
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-white/70">
                You will no longer receive sequence or campaign emails for{' '}
                {eventConfig.brand.eventName}. Your conference pass stays valid if you decide to join
                live.
              </p>
              <Link
                to="/"
                className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white px-5 text-xs font-semibold text-[#0A0A0F] hover:bg-[#F5F3FF]"
              >
                Return to {eventConfig.brand.eventName}
              </Link>
            </>
          )}

          {status === 'invalid' && (
            <>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5 text-white/70">
                <MailX className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-display text-2xl font-bold text-white">
                Invalid unsubscribe link
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-white/70">
                Please use the unsubscribe link at the bottom of any {eventConfig.brand.eventName}{' '}
                email, or write to{' '}
                <a
                  href={`mailto:${eventConfig.brand.contactEmail}`}
                  className="text-[#A78BFA] underline"
                >
                  {eventConfig.brand.contactEmail}
                </a>
                .
              </p>
            </>
          )}

          {status === 'error' && (
            <>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#5B21B6]/25 text-[#DDD6FE]">
                <ShieldCheck className="h-6 w-6 text-[#A78BFA]" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-display text-2xl font-bold text-white">
                Email preferences
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-white/70">{errorMessage}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void performUnsubscribe()}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#7C3AED] px-5 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                >
                  Retry unsubscribe
                </button>
                <Link
                  to="/"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/15 px-5 text-xs font-semibold text-white/80 hover:bg-white/5"
                >
                  Back to site
                </Link>
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
}
