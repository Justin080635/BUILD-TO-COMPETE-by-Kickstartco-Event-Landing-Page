import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  dispatchViaGmailSmtp,
  getGmailConnectionStatus,
  injectTrackingIntoEmailHtml,
  probeEmailEngineMode,
  recordPublicEmailEvent,
  startEmailSchedulerIfServerMode,
  TRANSPARENT_GIF_BUFFER,
  verifyTrackingSignature,
  type EmailTrackingMeta,
} from './server/emailEngine.ts';
import {
  requireAdminMiddleware,
  syncCustomClaimsIfEnabled,
  verifyAdminRequest,
  verifyAppCheckMiddleware,
  type AdminRole,
  type VerifiedAdminContext,
} from './server/firebaseVerify.ts';
import {
  applySecurityHeaders,
  createFailedAttemptTracker,
  createIpRateLimiter,
  extractClientIp,
  extractDeviceSummary,
} from './server/security.ts';
import {
  EMAIL_HTML_MAX_BYTES,
  renderEmailDocument,
  type EmailBlock,
  type MergeTagValues,
} from './src/utils/emailBuilder.ts';
import { eventConfig } from './src/config/eventConfig.ts';
import {
  renderRobotsTxt,
  renderSeoHeadMarkup,
  renderSitemapXml,
  resolveRouteSeo,
  type ResolvedSeoMetadata,
} from './src/utils/seo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProd = process.env.NODE_ENV === 'production';
const PORT = isProd ? Number(process.env.PORT) || 3000 : 3000;

const TICKET_ID_REGEX = /^BTC-2026-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/;

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseAppletConfig: FirebaseAppletConfig | null = null;
try {
  firebaseAppletConfig = JSON.parse(
    fs.readFileSync(firebaseConfigPath, 'utf-8')
  ) as FirebaseAppletConfig;
} catch {
  firebaseAppletConfig = null;
}

interface SeoPublicSettingsCache {
  datesConfirmed: boolean;
  dateLabel: string;
  timeLabel: string;
  fetchedAt: number;
}

let cachedPublicSettings: SeoPublicSettingsCache | null = null;

async function fetchFirestorePublicDoc(
  docPath: string,
  timeoutMs = 1200
): Promise<Record<string, { stringValue?: string; booleanValue?: boolean }> | null> {
  if (!firebaseAppletConfig?.projectId) return null;
  const dbId = firebaseAppletConfig.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseAppletConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/${docPath}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      fields?: Record<string, { stringValue?: string; booleanValue?: boolean }>;
    };
    return payload.fields ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPublicSettingsForSeo(): Promise<{
  datesConfirmed: boolean;
  dateLabel: string;
  timeLabel: string;
}> {
  const now = Date.now();
  if (cachedPublicSettings && now - cachedPublicSettings.fetchedAt < 30_000) {
    return cachedPublicSettings;
  }

  const fields = await fetchFirestorePublicDoc('settings/public', 1200);
  const resolved: SeoPublicSettingsCache = {
    datesConfirmed: fields?.datesConfirmed?.booleanValue === true,
    dateLabel: fields?.dateLabel?.stringValue?.trim() || eventConfig.hero.dateLabel,
    timeLabel: fields?.timeLabel?.stringValue?.trim() || eventConfig.hero.timeLabel,
    fetchedAt: now,
  };
  cachedPublicSettings = resolved;
  return resolved;
}

async function fetchPublicTicketFirstName(ticketNumber: string): Promise<string | null> {
  if (!TICKET_ID_REGEX.test(ticketNumber)) return null;
  const fields = await fetchFirestorePublicDoc(`tickets/${encodeURIComponent(ticketNumber)}`, 1200);
  const firstName = fields?.firstName?.stringValue?.trim();
  return firstName || null;
}

function resolvePublicOrigin(req: express.Request): string {
  const configuredOrigin = (process.env.APP_URL || process.env.PUBLIC_SITE_URL || '').trim();
  if (configuredOrigin) {
    return configuredOrigin.replace(/\/+$/, '');
  }
  const forwardedHost = req.headers['x-forwarded-host'];
  const rawHost = Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : typeof forwardedHost === 'string'
    ? forwardedHost.split(',')[0]
    : req.get('host') || `localhost:${PORT}`;
  const cleanHost = rawHost.trim();
  const isLocalHost =
    cleanHost.startsWith('localhost') ||
    cleanHost.startsWith('127.0.0.1') ||
    cleanHost.startsWith('0.0.0.0');

  if (!isLocalHost) {
    return `https://${cleanHost}`;
  }
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = Array.isArray(forwardedProto)
    ? forwardedProto[0]
    : typeof forwardedProto === 'string'
    ? forwardedProto.split(',')[0]
    : req.protocol || 'http';
  return `${proto}://${cleanHost}`;
}

function injectSeoIntoHtml(html: string, meta: ResolvedSeoMetadata): string {
  const headMarkup = renderSeoHeadMarkup(meta);
  if (/<!--SEO_HEAD_START-->[\s\S]*?<!--SEO_HEAD_END-->/.test(html)) {
    return html.replace(
      /<!--SEO_HEAD_START-->[\s\S]*?<!--SEO_HEAD_END-->/,
      `<!--SEO_HEAD_START-->\n    ${headMarkup}\n    <!--SEO_HEAD_END-->`
    );
  }
  return html
    .replace(/<title>.*?<\/title>/is, '')
    .replace(/<\/head>/i, `    ${headMarkup}\n  </head>`);
}

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  // Neutralize spreadsheet formula triggers on untrusted attendee strings
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');

  app.use(applySecurityHeaders(isProd));
  app.use(express.json({ limit: '512kb' }));

  const publicRegistrationLimiter = createIpRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 8,
    message: 'Too many registration attempts from this network. Please try again in a few minutes.',
  });

  const adminAuthLimiter = createIpRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 30,
    message: 'Too many admin sign-in requests. Please wait before trying again.',
  });

  const adminFailedAttemptTracker = createFailedAttemptTracker({
    windowMs: 15 * 60 * 1000,
    maxFailures: 5,
    lockoutMs: 15 * 60 * 1000,
  });

  const adminActionLimiter = createIpRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 90,
    message: 'Rate limit reached for admin operations. Slow down slightly.',
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      appCheckEnforced: process.env.FIREBASE_APP_CHECK_ENFORCE === 'true',
      gmailConfigured: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
      adminEnvConfigured: Boolean((process.env.ADMIN_EMAILS ?? '').trim()),
    });
  });

  // Public registration rate-limit + App Check preflight gate
  app.post(
    '/api/public/register-check',
    publicRegistrationLimiter,
    verifyAppCheckMiddleware,
    (_req, res) => {
      res.json({ allowed: true });
    }
  );

  // Admin Google ID token + allowlist/role verification endpoint (rate-limited on repeated failed attempts)
  app.post(
    '/api/admin/auth/session',
    adminAuthLimiter,
    verifyAppCheckMiddleware,
    async (req, res) => {
      const ip = extractClientIp(req);
      const device = extractDeviceSummary(req);

      const lockedSeconds = adminFailedAttemptTracker.getRetryAfterSeconds(ip);
      if (lockedSeconds > 0) {
        res.setHeader('Retry-After', String(lockedSeconds));
        res.status(429).json({
          authorized: false,
          code: 'TOO_MANY_FAILED_ATTEMPTS',
          error: 'Too many failed sign-in attempts. Please wait before trying again.',
          retryAfterSeconds: lockedSeconds,
          ip,
          device,
        });
        return;
      }

      const result = await verifyAdminRequest(req);

      if (!result.ok) {
        const failure = adminFailedAttemptTracker.recordFailure(ip);
        if (failure.locked) {
          res.setHeader('Retry-After', String(failure.retryAfterSeconds));
          res.status(429).json({
            authorized: false,
            code: 'TOO_MANY_FAILED_ATTEMPTS',
            error: 'Too many failed sign-in attempts. Please wait before trying again.',
            retryAfterSeconds: failure.retryAfterSeconds,
            ip,
            device,
          });
          return;
        }

        res.status(result.status).json({
          authorized: false,
          code: result.code,
          error: result.message,
          ip,
          device,
        });
        return;
      }

      adminFailedAttemptTracker.reset(ip);

      const claimsSync = await syncCustomClaimsIfEnabled({
        email: result.admin.email,
        role: result.admin.role,
      });

      res.json({
        authorized: true,
        role: result.admin.role,
        status: result.admin.status,
        expiresAtMs: result.admin.expiresAtMs,
        revokedAtMs: result.admin.revokedAtMs,
        authSource: result.admin.authSource,
        customClaimsReady: true,
        customClaimsSynced: claimsSync.synced,
        authTime: result.admin.authTime,
        ip,
        device,
      });
    }
  );

  // Owner-only custom claim & token revocation sync (runs when ENABLE_FIREBASE_CUSTOM_CLAIMS=true)
  app.post(
    '/api/admin/team/sync-claims',
    adminActionLimiter,
    verifyAppCheckMiddleware,
    requireAdminMiddleware({ allowedRoles: ['owner'], maxAuthAgeSeconds: 600 }),
    async (req, res) => {
      const { email, role, revoked } = (req.body ?? {}) as {
        email?: unknown;
        role?: unknown;
        revoked?: unknown;
      };

      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Valid teammate email is required.' });
        return;
      }

      const validRoles: AdminRole[] = ['owner', 'admin', 'editor', 'checkin', 'viewer'];
      const cleanRole =
        typeof role === 'string' && validRoles.includes(role as AdminRole)
          ? (role as AdminRole)
          : null;

      const syncRes = await syncCustomClaimsIfEnabled({
        email: cleanEmail,
        role: cleanRole,
        revoked: Boolean(revoked),
      });

      res.json({
        ok: true,
        ...syncRes,
      });
    }
  );

  // Metadata endpoint for client-recorded audit log entries
  app.get(
    '/api/admin/client-meta',
    adminActionLimiter,
    verifyAppCheckMiddleware,
    requireAdminMiddleware(),
    (req, res) => {
      res.json({
        ip: extractClientIp(req),
        device: extractDeviceSummary(req),
      });
    }
  );

  // Email engine mode (Server vs Dispatcher) + safe Gmail connection status
  app.get(
    '/api/admin/email/status',
    adminActionLimiter,
    verifyAppCheckMiddleware,
    requireAdminMiddleware({ allowedRoles: ['owner', 'admin', 'editor'] }),
    async (_req, res) => {
      const modeInfo = await probeEmailEngineMode();
      const gmailInfo = getGmailConnectionStatus();
      res.json({
        mode: modeInfo.mode,
        reason: modeInfo.reason ?? null,
        gmailConnected: gmailInfo.gmailConnected,
        senderEmail: gmailInfo.senderEmail,
      });
    }
  );

  // Open tracking pixel (1x1 transparent GIF, signed HMAC check)
  app.get('/api/email/open/:logIdFile', async (req, res) => {
    const rawFile = String(req.params.logIdFile || '');
    const logId = rawFile.replace(/\.gif$/i, '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    const sig = typeof req.query.sig === 'string' ? req.query.sig : '';
    const rid = typeof req.query.rid === 'string' ? req.query.rid : '';
    const tid = typeof req.query.tid === 'string' ? req.query.tid : '';
    const seq = typeof req.query.seq === 'string' ? req.query.seq : '';
    const ch = typeof req.query.ch === 'string' ? req.query.ch : '';
    const st = typeof req.query.st === 'string' ? req.query.st : '';

    if (logId && verifyTrackingSignature(['open', logId, rid, tid, seq, ch, st], sig)) {
      void recordPublicEmailEvent({
        type: 'open',
        logId,
        registrationId: rid,
        templateId: tid,
        sequence: seq,
        channel: ch,
        stage: st,
      });
    }

    res
      .status(200)
      .set({
        'Content-Type': 'image/gif',
        'Content-Length': String(TRANSPARENT_GIF_BUFFER.length),
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        Pragma: 'no-cache',
      })
      .end(TRANSPARENT_GIF_BUFFER);
  });

  // Signed click redirect (HMAC-verified + http/https scheme validation prevents open redirects)
  app.get('/api/email/click', async (req, res) => {
    const rawUrl = typeof req.query.u === 'string' ? req.query.u.trim() : '';
    const logId = typeof req.query.e === 'string' ? req.query.e.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) : '';
    const sig = typeof req.query.sig === 'string' ? req.query.sig.trim() : '';
    const rid = typeof req.query.rid === 'string' ? req.query.rid : '';
    const tid = typeof req.query.tid === 'string' ? req.query.tid : '';
    const seq = typeof req.query.seq === 'string' ? req.query.seq : '';
    const ch = typeof req.query.ch === 'string' ? req.query.ch : '';
    const st = typeof req.query.st === 'string' ? req.query.st : '';

    let parsedUrl: URL | null = null;
    try {
      const candidate = new URL(rawUrl);
      if (candidate.protocol === 'https:' || candidate.protocol === 'http:') {
        parsedUrl = candidate;
      }
    } catch {
      parsedUrl = null;
    }

    if (
      !parsedUrl ||
      !logId ||
      !verifyTrackingSignature(['click', logId, rawUrl, rid, tid, seq, ch, st], sig)
    ) {
      res.status(400).send('Invalid or expired link.');
      return;
    }

    void recordPublicEmailEvent({
      type: 'click',
      logId,
      registrationId: rid,
      templateId: tid,
      sequence: seq,
      channel: ch,
      stage: st,
      url: parsedUrl.toString(),
    });

    res.redirect(302, parsedUrl.toString());
  });

  // Unified protected Gmail SMTP sending endpoint (/api/send and /api/admin/email/send)
  const handleSendEmailRequest: express.RequestHandler = async (req, res) => {
    const adminContext = (req as express.Request & { adminContext?: VerifiedAdminContext }).adminContext;
    const {
      to,
      subject,
      preheader,
      blocks,
      mergeValues,
      text,
      html,
      replyTo,
      senderName,
      eventDateLabel,
      kind,
      tracking,
    } = (req.body ?? {}) as {
      to?: unknown;
      subject?: unknown;
      preheader?: unknown;
      blocks?: unknown;
      mergeValues?: Partial<MergeTagValues>;
      text?: unknown;
      html?: unknown;
      replyTo?: unknown;
      senderName?: unknown;
      eventDateLabel?: unknown;
      kind?: unknown;
      tracking?: Partial<EmailTrackingMeta>;
    };

    if (kind === 'campaign' && adminContext?.role !== 'owner' && adminContext?.role !== 'admin') {
      res.status(403).json({
        error: 'Only Owners and Admins can send campaigns.',
        code: 'INSUFFICIENT_ROLE',
      });
      return;
    }

    const recipient = typeof to === 'string' ? to.trim().toLowerCase() : '';
    if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipient)) {
      res.status(400).json({ error: 'Valid recipient email is required.' });
      return;
    }

    const cleanSenderName =
      typeof senderName === 'string' && senderName.trim()
        ? senderName.trim().slice(0, 120)
        : 'Kickstartco';
    const cleanSubjectInput = typeof subject === 'string' ? subject.trim().slice(0, 200) : '';
    let finalSubject = cleanSubjectInput;
    let finalText = typeof text === 'string' ? text.slice(0, 40000) : '';
    let finalHtml = typeof html === 'string' ? html.slice(0, 95000) : '';

    if (Array.isArray(blocks) && blocks.length > 0) {
      const rendered = renderEmailDocument({
        subject: cleanSubjectInput || 'BUILD TO COMPETE',
        preheader: typeof preheader === 'string' ? preheader : '',
        blocks: blocks as EmailBlock[],
        senderName: cleanSenderName,
        eventDateLabel:
          typeof eventDateLabel === 'string' && eventDateLabel.trim()
            ? eventDateLabel.trim()
            : '14 – 16 December 2026',
        values: mergeValues
          ? {
              firstName: String(mergeValues.firstName ?? 'Founder'),
              ticketNumber: String(mergeValues.ticketNumber ?? 'BTC-2026-TEST01'),
              ticketLink: String(mergeValues.ticketLink ?? `${resolvePublicOrigin(req)}/ticket/BTC-2026-TEST01`),
              whatsappLink: String(mergeValues.whatsappLink ?? eventConfig.registration.whatsappCommunityUrl),
              eventDate: String(mergeValues.eventDate ?? '14 – 16 December 2026'),
              unsubscribeLink: String(mergeValues.unsubscribeLink ?? `${resolvePublicOrigin(req)}/unsubscribe`),
            }
          : undefined,
      });

      finalSubject = rendered.subject;
      finalText = rendered.text;
      finalHtml = rendered.html;
    }

    if (!finalSubject || (!finalText && !finalHtml)) {
      res.status(400).json({ error: 'Subject and email content are required.' });
      return;
    }

    if (Buffer.byteLength(finalHtml, 'utf8') >= EMAIL_HTML_MAX_BYTES) {
      res.status(400).json({ error: 'Email HTML size exceeds the 90KB deliverability limit.' });
      return;
    }

    const origin = resolvePublicOrigin(req);
    const trackingMeta =
      tracking && typeof tracking.logId === 'string' && tracking.logId.trim()
        ? {
            logId: tracking.logId.trim().slice(0, 128),
            registrationId: typeof tracking.registrationId === 'string' ? tracking.registrationId : '',
            templateId: typeof tracking.templateId === 'string' ? tracking.templateId : '',
            sequence: typeof tracking.sequence === 'string' ? tracking.sequence : '',
            channel: typeof tracking.channel === 'string' ? tracking.channel : '',
            stage: typeof tracking.stage === 'string' ? tracking.stage : '',
          }
        : undefined;

    if (finalHtml && trackingMeta) {
      finalHtml = injectTrackingIntoEmailHtml({
        html: finalHtml,
        origin,
        tracking: trackingMeta,
      });
    }

    const { gmailConnected } = getGmailConnectionStatus();
    if (!gmailConnected) {
      res.status(503).json({
        error:
          'Gmail sending credentials (GMAIL_USER and GMAIL_APP_PASSWORD) are not configured on the server yet.',
        code: 'GMAIL_NOT_CONFIGURED',
      });
      return;
    }

    const result = await dispatchViaGmailSmtp({
      to: recipient,
      subject: finalSubject,
      text: finalText,
      html: finalHtml,
      senderName: cleanSenderName,
      replyTo: typeof replyTo === 'string' ? replyTo : undefined,
    });

    if (!result.sent) {
      res.status(result.bounced ? 422 : 502).json({
        sent: false,
        bounced: result.bounced,
        code: result.bounced ? 'EMAIL_BOUNCED' : 'GMAIL_SEND_FAILED',
        error:
          result.error ||
          'Failed to send email via Gmail SMTP. Check GMAIL_USER and GMAIL_APP_PASSWORD.',
      });
      return;
    }

    res.json({
      sent: true,
      bounced: false,
      messageId: result.messageId,
      actorRole: adminContext?.role,
    });
  };

  app.post(
    '/api/send',
    adminActionLimiter,
    verifyAppCheckMiddleware,
    requireAdminMiddleware({ allowedRoles: ['owner', 'admin', 'editor'] }),
    handleSendEmailRequest
  );

  app.post(
    '/api/admin/email/send',
    adminActionLimiter,
    verifyAppCheckMiddleware,
    requireAdminMiddleware({ allowedRoles: ['owner', 'admin', 'editor'] }),
    handleSendEmailRequest
  );

  // Protected CSV export endpoint requiring recent re-authentication (<= 10 min)
  app.post(
    '/api/admin/export-csv',
    adminActionLimiter,
    verifyAppCheckMiddleware,
    requireAdminMiddleware({ allowedRoles: ['owner', 'admin'], maxAuthAgeSeconds: 600 }),
    (req, res) => {
      const { headers, rows } = (req.body ?? {}) as {
        headers?: unknown;
        rows?: unknown;
      };

      if (!Array.isArray(headers) || headers.length === 0 || headers.length > 25) {
        res.status(400).json({ error: 'Invalid CSV column selection.' });
        return;
      }
      if (!Array.isArray(rows) || rows.length > 10000) {
        res.status(400).json({ error: 'Invalid CSV dataset.' });
        return;
      }

      const safeHeaders = headers.map((h) => String(h).slice(0, 64));
      const lines = [safeHeaders.map(escapeCsvCell).join(',')];

      for (const row of rows) {
        if (!Array.isArray(row)) continue;
        lines.push(
          safeHeaders.map((_h, idx) => escapeCsvCell(row[idx] ?? '')).join(',')
        );
      }

      res
        .status(200)
        .set({
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="btc-export-${new Date().toISOString().slice(0, 10)}.csv"`,
        })
        .send(lines.join('\r\n'));
    }
  );

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolvePublicOrigin(req);
    res
      .status(200)
      .set({
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      })
      .send(renderSitemapXml(origin));
  });

  app.get('/robots.txt', (req, res) => {
    const origin = resolvePublicOrigin(req);
    res
      .status(200)
      .set({
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      })
      .send(renderRobotsTxt(origin));
  });

  let vite: import('vite').ViteDevServer | null = null;
  if (!isProd) {
    const { createServer } = await import('vite');
    vite = await createServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist'), { index: false }));
  }

  async function renderHtmlWithSeo(req: express.Request, ticketFirstName?: string | null) {
    const templatePath = isProd
      ? path.resolve(__dirname, 'dist', 'index.html')
      : path.resolve(__dirname, 'index.html');

    let template = fs.readFileSync(templatePath, 'utf-8');
    if (vite) {
      template = await vite.transformIndexHtml(req.originalUrl, template);
    }

    const origin = resolvePublicOrigin(req);
    const publicSettings = await fetchPublicSettingsForSeo();
    const seoMeta = resolveRouteSeo({
      pathname: req.path,
      origin,
      datesConfirmed: publicSettings.datesConfirmed,
      dateLabel: publicSettings.dateLabel,
      timeLabel: publicSettings.timeLabel,
      ticketFirstName,
    });

    return {
      html: injectSeoIntoHtml(template, seoMeta),
      noindex: seoMeta.noindex,
    };
  }

  app.get('/ticket/:ticketNumber', async (req, res, next) => {
    try {
      const rawTicket = String(req.params.ticketNumber || '').trim().toUpperCase();
      const firstName = TICKET_ID_REGEX.test(rawTicket)
        ? await fetchPublicTicketFirstName(rawTicket)
        : null;
      const { html } = await renderHtmlWithSeo(req, firstName);
      res
        .status(200)
        .set({
          'Content-Type': 'text/html; charset=utf-8',
          'X-Robots-Tag': 'noindex, nofollow',
        })
        .end(html);
    } catch (error) {
      next(error);
    }
  });

  app.get(['/admin', '/admin/*', '/unsubscribe'], async (req, res, next) => {
    try {
      const { html } = await renderHtmlWithSeo(req);
      res
        .status(200)
        .set({
          'Content-Type': 'text/html; charset=utf-8',
          'X-Robots-Tag': 'noindex, nofollow',
        })
        .end(html);
    } catch (error) {
      next(error);
    }
  });

  app.get('*', async (req, res, next) => {
    try {
      const { html, noindex } = await renderHtmlWithSeo(req);
      const headers: Record<string, string> = {
        'Content-Type': 'text/html; charset=utf-8',
      };
      if (noindex) {
        headers['X-Robots-Tag'] = 'noindex, nofollow';
      }
      res.status(200).set(headers).end(html);
    } catch (error) {
      next(error);
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
    void startEmailSchedulerIfServerMode();
  });
}

void startServer();

