import type { NextFunction, Request, Response } from 'express';

interface RateBucket {
  timestamps: number[];
}

export function createIpRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = extractClientIp(req) || 'unknown';
    const now = Date.now();
    const cutoff = now - options.windowMs;

    const existing = buckets.get(ip);
    const fresh = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

    if (fresh.length >= options.maxRequests) {
      const oldest = fresh[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        error: options.message,
        retryAfterSeconds,
      });
      return;
    }

    fresh.push(now);
    buckets.set(ip, { timestamps: fresh });

    // Prevent unbounded growth across long uptime
    if (buckets.size > 5000) {
      for (const [key, bucket] of buckets.entries()) {
        if (bucket.timestamps.every((t) => t <= cutoff)) {
          buckets.delete(key);
        }
      }
    }

    next();
  };
}

interface FailedAttemptBucket {
  timestamps: number[];
  blockedUntil: number;
}

export function createFailedAttemptTracker(options: {
  windowMs: number;
  maxFailures: number;
  lockoutMs: number;
}) {
  const buckets = new Map<string, FailedAttemptBucket>();

  function cleanupExpired(now: number) {
    if (buckets.size <= 5000) return;
    const cutoff = now - options.windowMs;
    for (const [key, bucket] of buckets.entries()) {
      const hasRecent = bucket.timestamps.some((t) => t > cutoff);
      if (!hasRecent && bucket.blockedUntil <= now) {
        buckets.delete(key);
      }
    }
  }

  return {
    getRetryAfterSeconds(key: string): number {
      const now = Date.now();
      const bucket = buckets.get(key);
      if (!bucket) return 0;
      if (bucket.blockedUntil > now) {
        return Math.max(1, Math.ceil((bucket.blockedUntil - now) / 1000));
      }
      return 0;
    },
    recordFailure(key: string): { locked: boolean; retryAfterSeconds: number } {
      const now = Date.now();
      const cutoff = now - options.windowMs;
      const existing = buckets.get(key);
      const fresh = existing ? existing.timestamps.filter((t) => t > cutoff) : [];
      fresh.push(now);

      let blockedUntil = existing?.blockedUntil ?? 0;
      if (fresh.length >= options.maxFailures) {
        blockedUntil = now + options.lockoutMs;
      }

      buckets.set(key, { timestamps: fresh, blockedUntil });
      cleanupExpired(now);

      const retryAfterSeconds =
        blockedUntil > now ? Math.max(1, Math.ceil((blockedUntil - now) / 1000)) : 0;
      return {
        locked: retryAfterSeconds > 0,
        retryAfterSeconds,
      };
    },
    reset(key: string): void {
      buckets.delete(key);
    },
  };
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
    ? forwarded.split(',')[0]
    : req.ip || req.socket.remoteAddress || '';
  return raw.trim().slice(0, 64) || 'unknown';
}

export function extractDeviceSummary(req: Request): string {
  const ua = String(req.headers['user-agent'] ?? 'Unknown browser');
  let browser = 'Browser';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/Chrome\//.test(ua) && !/Chromium\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari';

  let os = 'Desktop';
  if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} on ${os}`.slice(0, 180);
}

export function applySecurityHeaders(isProd: boolean) {
  return (req: Request, res: Response, next: NextFunction) => {
    const host = (req.get('host') || '').toLowerCase();
    const isLocalHost = host.startsWith('localhost') || host.startsWith('127.0.0.1');

    // Enforce HTTPS behind reverse proxies in production
    if (isProd && !isLocalHost && req.headers['x-forwarded-proto'] === 'http') {
      res.redirect(301, `https://${req.get('host')}${req.originalUrl}`);
      return;
    }

    const isAiStudioPreviewIframe =
      req.headers['sec-fetch-dest'] === 'iframe' &&
      (host.includes('.run.app') || isLocalHost);

    const frameAncestorsDirective = isAiStudioPreviewIframe
      ? "frame-ancestors 'self' https://aistudio.google.com https://*.google.com;"
      : "frame-ancestors 'none';";

    if (!isAiStudioPreviewIframe) {
      res.setHeader('X-Frame-Options', 'DENY');
    }

    const scriptSrc = isProd
      ? "script-src 'self' https://apis.google.com https://www.google.com https://www.gstatic.com https://www.recaptcha.net;"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.google.com https://www.gstatic.com https://www.recaptcha.net;";

    const csp = [
      "default-src 'self';",
      scriptSrc,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;",
      "font-src 'self' https://fonts.gstatic.com data:;",
      "img-src 'self' data: blob: https://*.googleusercontent.com https://*.gstatic.com;",
      "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://www.google.com https://www.recaptcha.net wss://*.firebaseio.com;",
      "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.google.com https://www.recaptcha.net;",
      "object-src 'none';",
      "base-uri 'self';",
      "form-action 'self';",
      frameAncestorsDirective,
    ].join(' ');

    res.setHeader('Content-Security-Policy', csp);
    res.setHeader('Referrer-Policy', 'strict-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');

    if (
      req.path.startsWith('/admin') ||
      req.path.startsWith('/api/admin') ||
      req.query.herotest === '1'
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Cache-Control', 'no-store');
    }

    next();
  };
}
