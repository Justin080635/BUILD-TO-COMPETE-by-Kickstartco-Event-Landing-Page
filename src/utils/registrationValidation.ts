import type { CalendarSessionConfig } from '../config/eventConfig';

const EMAIL_TYPO_MAP: Record<string, string> = {
  'gamil.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.con': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yhoo.com': 'yahoo.com',
  'yahoo.co': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'hotmal.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outloo.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'icloud.con': 'icloud.com',
  'iclod.com': 'icloud.com',
  'protonmal.com': 'protonmail.com',
};

const NAME_REGEX = /^[\p{L}\s\-']{2,120}$/u;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const E164_REGEX = /^\+[1-9]\d{6,14}$/;

export function validateName(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = raw.trim().replace(/\s+/g, ' ');
  if (normalized.length < 2) {
    return {
      valid: false,
      normalized,
      error: 'Please enter your full name (at least 2 letters).',
    };
  }
  if (normalized.length > 120) {
    return {
      valid: false,
      normalized,
      error: 'Name should be 120 characters or fewer.',
    };
  }
  if (!NAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Please use letters, spaces, or hyphens only.',
    };
  }
  return { valid: true, normalized };
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function getEmailTypoSuggestion(raw: string): string | null {
  const normalized = normalizeEmail(raw);
  const parts = normalized.split('@');
  if (parts.length !== 2) return null;
  const [localPart, domain] = parts;
  if (!localPart || !domain) return null;
  const correctedDomain = EMAIL_TYPO_MAP[domain];
  if (!correctedDomain) return null;
  return `${localPart}@${correctedDomain}`;
}

export function validateEmail(raw: string): {
  valid: boolean;
  normalized: string;
  suggestion: string | null;
  error?: string;
} {
  const normalized = normalizeEmail(raw);
  const suggestion = getEmailTypoSuggestion(normalized);

  if (!normalized) {
    return {
      valid: false,
      normalized,
      suggestion: null,
      error: 'We need your email to send your joining link and worksheets.',
    };
  }
  if (normalized.length > 254 || !EMAIL_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      suggestion,
      error: 'That does not look like a valid email address.',
    };
  }
  return {
    valid: true,
    normalized,
    suggestion,
  };
}

export function normalizeWhatsAppE164(raw: string, selectedDialCode: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Remove spaces, parentheses, hyphens, dots
  const cleaned = trimmed.replace(/[\s\-().]/g, '');

  // Already starts with '+'
  if (cleaned.startsWith('+')) {
    return `+${cleaned.slice(1).replace(/\D/g, '')}`;
  }

  // Starts with 00 international prefix
  if (cleaned.startsWith('00')) {
    return `+${cleaned.slice(2).replace(/\D/g, '')}`;
  }

  const digitsOnly = cleaned.replace(/\D/g, '');
  if (!digitsOnly) return '';

  const dialDigits = selectedDialCode.replace(/\D/g, '');

  // If user pasted country dial code without '+' (e.g. 234803...)
  if (dialDigits && digitsOnly.startsWith(dialDigits) && digitsOnly.length > dialDigits.length + 5) {
    return `+${digitsOnly}`;
  }

  // Local format starting with 0 (e.g. 08031234567 -> +2348031234567)
  const nationalNumber = digitsOnly.startsWith('0') ? digitsOnly.slice(1) : digitsOnly;
  if (!dialDigits) {
    return `+${nationalNumber}`;
  }
  return `+${dialDigits}${nationalNumber}`;
}

export function validateWhatsApp(
  raw: string,
  selectedDialCode: string
): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizeWhatsAppE164(raw, selectedDialCode);

  if (!raw.trim()) {
    return {
      valid: false,
      normalized,
      error: 'Enter your WhatsApp number for timely session reminders.',
    };
  }

  if (!E164_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Please check the digits—for Nigeria, use 080... or +234...',
    };
  }

  // Extra gentle guard for Nigerian local numbers (10 national digits after +234)
  if (normalized.startsWith('+234') && normalized.length !== 14) {
    return {
      valid: false,
      normalized,
      error: 'Nigerian mobile numbers have 10 digits after +234 (e.g. 0803 123 4567).',
    };
  }

  return { valid: true, normalized };
}

export function validateChallenge(
  raw: string,
  minChars = 10,
  maxChars = 300
): { valid: boolean; normalized: string; error?: string } {
  const normalized = raw.trim();
  if (normalized.length < minChars) {
    return {
      valid: false,
      normalized,
      error: `Share at least ${minChars} characters so we can tailor the Q&A.`,
    };
  }
  if (normalized.length > maxChars) {
    return {
      valid: false,
      normalized,
      error: `Please keep this within ${maxChars} characters.`,
    };
  }
  return { valid: true, normalized };
}

export async function sha256Hex(value: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(value);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

const RATE_LIMIT_KEY = 'btc_reg_attempts_v1';
const MAX_ATTEMPTS_WINDOW = 4;
const WINDOW_MS = 5 * 60 * 1000;

export function checkBotRateLimit(): { allowed: boolean; waitSeconds: number } {
  try {
    const raw = window.localStorage.getItem(RATE_LIMIT_KEY);
    if (!raw) return { allowed: true, waitSeconds: 0 };
    const timestamps = (JSON.parse(raw) as number[]).filter(
      (ts) => typeof ts === 'number' && Date.now() - ts < WINDOW_MS
    );
    if (timestamps.length >= MAX_ATTEMPTS_WINDOW) {
      const oldest = Math.min(...timestamps);
      const waitSeconds = Math.max(1, Math.ceil((WINDOW_MS - (Date.now() - oldest)) / 1000));
      return { allowed: false, waitSeconds };
    }
    return { allowed: true, waitSeconds: 0 };
  } catch {
    return { allowed: true, waitSeconds: 0 };
  }
}

export function recordRegistrationAttempt(): void {
  try {
    const raw = window.localStorage.getItem(RATE_LIMIT_KEY);
    const existing = raw ? (JSON.parse(raw) as number[]) : [];
    const recent = existing.filter(
      (ts) => typeof ts === 'number' && Date.now() - ts < WINDOW_MS
    );
    recent.push(Date.now());
    window.localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(recent));
  } catch {
    // Ignore storage quota/privacy mode failures
  }
}

function formatIcsUtc(isoDate: string): string {
  const d = new Date(isoDate);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export function generateConferenceIcs(
  sessions: CalendarSessionConfig[],
  eventName: string,
  hostName: string
): string {
  const nowStamp = formatIcsUtc(new Date().toISOString());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kickstartco//Build To Compete//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(eventName)}`,
  ];

  sessions.forEach((session, idx) => {
    lines.push(
      'BEGIN:VEVENT',
      `UID:build-to-compete-2026-day-${idx + 1}@kickstartco.org`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${formatIcsUtc(session.startIso)}`,
      `DTEND:${formatIcsUtc(session.endIso)}`,
      `SUMMARY:${escapeIcsText(`${eventName} — ${session.dayLabel}: ${session.title}`)}`,
      `DESCRIPTION:${escapeIcsText(`${session.description} Hosted virtually by ${hostName}. Joining link sent via email.`)}`,
      'LOCATION:Virtual (Link sent via email)',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
