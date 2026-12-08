import { TICKET_NUMBER_REGEX } from './ticketGenerator';

const ATTRIBUTION_STORAGE_KEY = 'btc_session_attribution_v1';
const VISIT_LOGGED_KEY = 'btc_visit_logged_v1';
const FORM_STARTED_KEY = 'btc_form_started_v1';

export interface UtmParams {
  source: string;
  medium: string;
  campaign: string;
}

export interface SessionAttribution {
  utm: UtmParams;
  ref: string;
  referrer: string;
  landingPath: string;
}

function emptyAttribution(): SessionAttribution {
  return {
    utm: {
      source: '',
      medium: '',
      campaign: '',
    },
    ref: '',
    referrer: '',
    landingPath: '/',
  };
}

function sanitizeParam(raw: string | null, maxLen = 200): string {
  return (raw ?? '').trim().slice(0, maxLen);
}

function sanitizeRefTicket(raw: string | null): string {
  const candidate = (raw ?? '').trim().toUpperCase();
  return TICKET_NUMBER_REGEX.test(candidate) ? candidate : '';
}

/**
 * Captures UTM params, ?ref=, referrer, and landing path on first page load into sessionStorage.
 * If already captured in this browser session, preserves the first-touch values while allowing
 * an explicit ?ref= ticket parameter (or /ticket/:number visit) to populate `ref` if previously empty.
 */
export function captureFirstTouchAttribution(): SessionAttribution {
  if (typeof window === 'undefined') {
    return emptyAttribution();
  }

  const params = new URLSearchParams(window.location.search);
  const urlRef = sanitizeRefTicket(params.get('ref'));
  const urlUtmSource = sanitizeParam(params.get('utm_source'), 200);
  const urlUtmMedium = sanitizeParam(params.get('utm_medium'), 200);
  const urlUtmCampaign = sanitizeParam(params.get('utm_campaign'), 200);

  let existing: SessionAttribution | null = null;
  try {
    const raw = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (raw) {
      existing = JSON.parse(raw) as SessionAttribution;
    }
  } catch {
    existing = null;
  }

  if (existing && typeof existing === 'object' && existing.utm) {
    let changed = false;
    const updated: SessionAttribution = {
      utm: {
        source: existing.utm.source || urlUtmSource,
        medium: existing.utm.medium || urlUtmMedium,
        campaign: existing.utm.campaign || urlUtmCampaign,
      },
      ref: existing.ref || urlRef,
      referrer: existing.referrer || (document.referrer ?? '').trim().slice(0, 500),
      landingPath: existing.landingPath || `${window.location.pathname}${window.location.search}`.slice(0, 300),
    };

    if (
      updated.ref !== existing.ref ||
      updated.utm.source !== existing.utm.source ||
      updated.utm.medium !== existing.utm.medium ||
      updated.utm.campaign !== existing.utm.campaign
    ) {
      changed = true;
    }

    if (changed) {
      try {
        window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore restricted storage
      }
    }
    return updated;
  }

  const firstTouch: SessionAttribution = {
    utm: {
      source: urlUtmSource,
      medium: urlUtmMedium,
      campaign: urlUtmCampaign,
    },
    ref: urlRef,
    referrer: (document.referrer ?? '').trim().slice(0, 500),
    landingPath: `${window.location.pathname}${window.location.search}`.slice(0, 300) || '/',
  };

  try {
    window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(firstTouch));
  } catch {
    // Ignore restricted storage
  }

  return firstTouch;
}

export function setAttributionRefIfEmpty(ticketNumber: string): void {
  if (typeof window === 'undefined') return;
  const cleanRef = sanitizeRefTicket(ticketNumber);
  if (!cleanRef) return;

  const current = captureFirstTouchAttribution();
  if (current.ref) return;

  const next: SessionAttribution = {
    ...current,
    ref: cleanRef,
  };

  try {
    window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore restricted storage
  }
}

export function getSessionAttribution(): SessionAttribution {
  return captureFirstTouchAttribution();
}

export function normalizeChannelSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 64);

  return cleaned || 'direct';
}

/**
 * Normalised channel priority:
 * 1) UTM source if present
 * 2) ref (ticket number) if present
 * 3) self-reported answer if present
 * 4) "direct"
 */
export function resolveAttributionChannel(params: {
  utmSource?: string;
  ref?: string;
  selfReportedSource?: string;
}): string {
  const utmSource = (params.utmSource ?? '').trim();
  if (utmSource) {
    return normalizeChannelSlug(utmSource);
  }

  const ref = (params.ref ?? '').trim();
  if (ref) {
    return normalizeChannelSlug(ref);
  }

  const selfReported = (params.selfReportedSource ?? '').trim();
  if (selfReported) {
    return normalizeChannelSlug(selfReported);
  }

  return 'direct';
}

export function getTodayIsoDay(): string {
  return new Date().toISOString().slice(0, 10);
}

export function claimVisitLoggingSlot(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.sessionStorage.getItem(VISIT_LOGGED_KEY) === '1') {
      return false;
    }
    window.sessionStorage.setItem(VISIT_LOGGED_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

export function claimFormStartedLoggingSlot(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.sessionStorage.getItem(FORM_STARTED_KEY) === '1') {
      return false;
    }
    window.sessionStorage.setItem(FORM_STARTED_KEY, '1');
    return true;
  } catch {
    return false;
  }
}
