import {
  collection,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { FirebaseError } from 'firebase/app';
import { db, getAppCheckHeaders, handleFirestoreError, OperationType } from '../lib/firebase';
import type { SelfReportedSource, StageOption } from '../config/eventConfig';
import {
  claimFormStartedLoggingSlot,
  claimVisitLoggingSlot,
  getSessionAttribution,
  getTodayIsoDay,
  resolveAttributionChannel,
  type UtmParams,
} from '../utils/attribution';
import { sha256Hex } from '../utils/registrationValidation';
import {
  captureReferredBy,
  extractFirstName,
  generateCandidateTicketNumber,
  isValidTicketNumber,
  TICKET_NUMBER_REGEX,
} from '../utils/ticketGenerator';

export interface RegistrationSubmissionInput {
  name: string;
  email: string;
  whatsapp: string;
  stage: StageOption['id'];
  industry: string;
  challenge: string;
  selfReportedSource: SelfReportedSource;
  selfReportedOther: string;
  friendReferral: string;
}

export interface RegistrationRecord {
  name: string;
  email: string;
  whatsapp: string;
  stage: StageOption['id'];
  industry: string;
  challenge: string;
  selfReportedSource: SelfReportedSource;
  selfReportedOther: string;
  friendReferral: string;
  utm: UtmParams;
  referredBy: string;
  referrer: string;
  landingPath: string;
  channel: string;
  ticketNumber: string;
  consentAt: ReturnType<typeof serverTimestamp>;
  createdAt: ReturnType<typeof serverTimestamp>;
  attendance: {
    day1: false;
    day2: false;
    day3: false;
  };
  emailStatus: 'pending';
  sequence: 'A';
  unsubscribed: false;
  unsubscribedAt: null;
  unsubscribeToken: string;
}

function generateUnsubscribeToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface PublicTicketRecord {
  ticketNumber: string;
  firstName: string;
  registrationId: string;
}

export type RegistrationResult =
  | { status: 'created'; id: string; ticketNumber: string; firstName: string }
  | { status: 'duplicate'; email: string };

/**
 * Logs one lightweight visit per browser session to visits/{day}/channels/{channel}.
 * Safe to invoke on mount; fails silently so telemetry never interrupts visitor UX.
 */
export async function logSessionVisit(): Promise<void> {
  if (!claimVisitLoggingSlot()) return;

  const attribution = getSessionAttribution();
  const day = getTodayIsoDay();
  const channel = resolveAttributionChannel({
    utmSource: attribution.utm.source,
    ref: attribution.ref,
  });

  const channelRef = doc(db, 'visits', day, 'channels', channel);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(channelRef);
      if (!snap.exists()) {
        tx.set(channelRef, {
          day,
          channel,
          count: 1,
          formStarts: 0,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const data = snap.data();
      const prevCount = typeof data.count === 'number' ? data.count : 0;
      const prevStarts = typeof data.formStarts === 'number' ? data.formStarts : 0;
      tx.update(channelRef, {
        day,
        channel,
        count: prevCount + 1,
        formStarts: prevStarts,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    console.warn('Visit telemetry skipped:', err);
  }
}

/**
 * Logs one form_started event per browser session across visits/{day}/channels/{channel}
 * and funnel_events/{eventId}. Fails silently so telemetry never blocks form entry.
 */
export async function logFormStarted(): Promise<void> {
  if (!claimFormStartedLoggingSlot()) return;

  const attribution = getSessionAttribution();
  const day = getTodayIsoDay();
  const channel = resolveAttributionChannel({
    utmSource: attribution.utm.source,
    ref: attribution.ref,
  });

  const channelRef = doc(db, 'visits', day, 'channels', channel);
  const eventRef = doc(collection(db, 'funnel_events'));

  try {
    await Promise.all([
      runTransaction(db, async (tx) => {
        const snap = await tx.get(channelRef);
        if (!snap.exists()) {
          tx.set(channelRef, {
            day,
            channel,
            count: 0,
            formStarts: 1,
            updatedAt: serverTimestamp(),
          });
          return;
        }

        const data = snap.data();
        const prevCount = typeof data.count === 'number' ? data.count : 0;
        const prevStarts = typeof data.formStarts === 'number' ? data.formStarts : 0;
        tx.update(channelRef, {
          day,
          channel,
          count: prevCount,
          formStarts: prevStarts + 1,
          updatedAt: serverTimestamp(),
        });
      }),
      setDoc(eventRef, {
        type: 'form_started',
        day,
        channel,
        utm: attribution.utm,
        referredBy: attribution.ref,
        landingPath: attribution.landingPath,
        createdAt: serverTimestamp(),
      }),
    ]);
  } catch (err) {
    console.warn('Form start telemetry skipped:', err);
  }
}

export async function submitRegistration(
  input: RegistrationSubmissionInput
): Promise<RegistrationResult> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const registrationId = await sha256Hex(normalizedEmail);
  const firstName = extractFirstName(input.name);
  const attribution = getSessionAttribution();
  const docPath = `registrations/${registrationId}`;

  const cleanOther =
    input.selfReportedSource === 'Other'
      ? input.selfReportedOther.trim().slice(0, 80)
      : '';
  const cleanFriendReferral =
    input.selfReportedSource === 'A friend or colleague'
      ? input.friendReferral.trim().slice(0, 120)
      : '';

  // Server IP rate-limit & App Check preflight gate
  try {
    const appCheckHeaders = await getAppCheckHeaders();
    const gateRes = await fetch('/api/public/register-check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...appCheckHeaders,
      },
      body: '{}',
    });
    if (gateRes.status === 429) {
      const payload = (await gateRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(
        payload.error || 'Too many registration attempts from this network. Please wait a few minutes.'
      );
    }
    if (gateRes.status === 401) {
      throw new Error('Verification failed. Please reload the page and try again.');
    }
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Too many') || err.message.includes('Verification'))) {
      throw err;
    }
  }

  try {
    const issuedTicketNumber = await runTransaction(db, async (tx) => {
      let chosenTicket = '';

      for (let attempt = 0; attempt < 6; attempt += 1) {
        const candidate = generateCandidateTicketNumber();
        const ticketSnap = await tx.get(doc(db, 'tickets', candidate));
        if (!ticketSnap.exists()) {
          chosenTicket = candidate;
          break;
        }
      }

      if (!chosenTicket) {
        throw new Error('Could not reserve a unique ticket number. Please try again.');
      }

      // Use ?ref= / session attribution first; fallback to manually entered ticket code if valid
      const sessionRef = attribution.ref || captureReferredBy(chosenTicket);
      const friendTicketCandidate = cleanFriendReferral.toUpperCase();
      const manualFriendRef =
        TICKET_NUMBER_REGEX.test(friendTicketCandidate) &&
        friendTicketCandidate !== chosenTicket
          ? friendTicketCandidate
          : '';
      const resolvedReferredBy =
        sessionRef && sessionRef !== chosenTicket ? sessionRef : manualFriendRef;

      const resolvedChannel = resolveAttributionChannel({
        utmSource: attribution.utm.source,
        ref: resolvedReferredBy,
        selfReportedSource: input.selfReportedSource,
      });

      const registrationPayload: RegistrationRecord = {
        name: input.name.trim(),
        email: normalizedEmail,
        whatsapp: input.whatsapp.trim(),
        stage: input.stage,
        industry: input.industry.trim(),
        challenge: input.challenge.trim(),
        selfReportedSource: input.selfReportedSource,
        selfReportedOther: cleanOther,
        friendReferral: cleanFriendReferral,
        utm: attribution.utm,
        referredBy: resolvedReferredBy,
        referrer: attribution.referrer,
        landingPath: attribution.landingPath,
        channel: resolvedChannel,
        ticketNumber: chosenTicket,
        consentAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        attendance: {
          day1: false,
          day2: false,
          day3: false,
        },
        emailStatus: 'pending',
        sequence: 'A',
        unsubscribed: false,
        unsubscribedAt: null,
        unsubscribeToken: generateUnsubscribeToken(),
      };

      const publicTicketPayload = {
        ticketNumber: chosenTicket,
        firstName,
        registrationId,
        createdAt: serverTimestamp(),
      };

      const registrationStatPayload = {
        stage: input.stage,
        industry: input.industry.trim(),
        channel: resolvedChannel,
        selfReportedSource: input.selfReportedSource,
        referredBy: resolvedReferredBy,
        attendance: {
          day1: false,
          day2: false,
          day3: false,
        },
        emailStatus: 'pending' as const,
        createdAt: serverTimestamp(),
      };

      tx.set(doc(db, 'registrations', registrationId), registrationPayload);
      tx.set(doc(db, 'tickets', chosenTicket), publicTicketPayload);
      tx.set(doc(db, 'registration_stats', registrationId), registrationStatPayload);

      return chosenTicket;
    });

    return {
      status: 'created',
      id: registrationId,
      ticketNumber: issuedTicketNumber,
      firstName,
    };
  } catch (error) {
    // Because registrations/{id} is keyed by email SHA-256 and public update is denied,
    // a duplicate registration triggers permission-denied inside the transaction.
    if (
      error instanceof FirebaseError &&
      (error.code === 'permission-denied' || error.message.includes('Missing or insufficient permissions'))
    ) {
      return { status: 'duplicate', email: normalizedEmail };
    }

    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function fetchPublicTicket(ticketNumber: string): Promise<PublicTicketRecord | null> {
  const normalized = ticketNumber.trim().toUpperCase();
  if (!isValidTicketNumber(normalized)) {
    return null;
  }

  const docPath = `tickets/${normalized}`;
  try {
    const snapshot = await getDoc(doc(db, 'tickets', normalized));
    if (!snapshot.exists()) {
      return null;
    }
    const data = snapshot.data();
    return {
      ticketNumber: String(data.ticketNumber ?? normalized),
      firstName: String(data.firstName ?? 'Founder'),
      registrationId: String(data.registrationId ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function requestConfirmationResend(email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const resendRef = doc(collection(db, 'confirmation_resends'));
  const docPath = `confirmation_resends/${resendRef.id}`;

  try {
    await setDoc(resendRef, {
      email: normalizedEmail,
      requestedAt: serverTimestamp(),
      status: 'pending',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}
