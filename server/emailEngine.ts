import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';
import {
  EMAIL_HTML_MAX_BYTES,
  renderEmailDocument,
  type EmailBlock,
  type MergeTagValues,
} from '../src/utils/emailBuilder.ts';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
const firebaseConfig: FirebaseAppletConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });

const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
const adminDb: Firestore = getFirestore(adminApp, databaseId);

// 1x1 transparent GIF buffer
export const TRANSPARENT_GIF_BUFFER = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

export type EmailEngineMode = 'server' | 'dispatcher';

interface ModeProbeCache {
  mode: EmailEngineMode;
  reason?: string;
  probedAt: number;
}

let cachedMode: ModeProbeCache | null = null;
let schedulerHandle: ReturnType<typeof setInterval> | null = null;
let schedulerRunning = false;

function getTrackingSecret(): Buffer {
  const seed =
    process.env.EMAIL_TRACKING_SECRET?.trim() ||
    process.env.GMAIL_APP_PASSWORD?.trim() ||
    `${firebaseConfig.projectId}:${firebaseConfig.apiKey ?? 'local'}:btc-email`;
  return crypto.createHash('sha256').update(seed).digest();
}

export function signTrackingPayload(parts: string[]): string {
  return crypto
    .createHmac('sha256', getTrackingSecret())
    .update(parts.join('|'))
    .digest('base64url')
    .slice(0, 32);
}

export function verifyTrackingSignature(parts: string[], providedSig: string): boolean {
  if (!providedSig || typeof providedSig !== 'string') return false;
  const expected = signTrackingPayload(parts);
  const a = Buffer.from(expected);
  const b = Buffer.from(providedSig.trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function probeEmailEngineMode(force = false): Promise<{
  mode: EmailEngineMode;
  reason?: string;
}> {
  const now = Date.now();
  if (!force && cachedMode && now - cachedMode.probedAt < 5 * 60 * 1000) {
    return { mode: cachedMode.mode, reason: cachedMode.reason };
  }

  try {
    await adminDb.collection('settings').doc('public').get();
    cachedMode = { mode: 'server', probedAt: now };
    return { mode: 'server' };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Admin Firestore access unavailable';
    const isPermissionIssue =
      rawMsg.includes('PERMISSION_DENIED') ||
      rawMsg.includes('Could not load the default credentials') ||
      rawMsg.includes('UNAUTHENTICATED') ||
      rawMsg.includes('403') ||
      rawMsg.includes('7 ');

    cachedMode = {
      mode: 'dispatcher',
      reason: isPermissionIssue
        ? 'Starter Tier detected (server Admin Firestore requires IAM credentials; dispatcher mode active).'
        : 'Server Firestore probe unavailable; dispatcher mode active.',
      probedAt: now,
    };
    return { mode: 'dispatcher', reason: cachedMode.reason };
  }
}

export function getGmailConnectionStatus(): {
  gmailConnected: boolean;
  senderEmail: string | null;
} {
  const user = process.env.GMAIL_USER?.trim() || '';
  const pass = process.env.GMAIL_APP_PASSWORD?.trim() || '';
  const connected = Boolean(user && pass);
  return {
    gmailConnected: connected,
    senderEmail: connected ? user : null,
  };
}

export interface EmailTrackingMeta {
  logId: string;
  registrationId?: string;
  templateId?: string;
  sequence?: string;
  channel?: string;
  stage?: string;
}

export function injectTrackingIntoEmailHtml(params: {
  html: string;
  origin: string;
  tracking?: EmailTrackingMeta;
}): string {
  if (!params.tracking?.logId || !params.origin) {
    return params.html;
  }

  const {
    logId,
    registrationId = '',
    templateId = '',
    sequence = '',
    channel = '',
    stage = '',
  } = params.tracking;

  const cleanOrigin = params.origin.replace(/\/+$/, '');

  // Rewrite external http(s) anchor links except /unsubscribe (keep unsubscribe direct & reliable)
  const rewrittenHtml = params.html.replace(
    /<a\b([^>]*?)href=(["'])(https?:\/\/[^"']+)\2([^>]*)>/gi,
    (fullMatch, before, quote, rawHref, after) => {
      const decodedHref = rawHref
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");

      if (decodedHref.includes('/unsubscribe')) {
        return fullMatch;
      }

      const sig = signTrackingPayload([
        'click',
        logId,
        decodedHref,
        registrationId,
        templateId,
        sequence,
        channel,
        stage,
      ]);

      const clickParams = new URLSearchParams({
        e: logId,
        u: decodedHref,
        sig,
      });
      if (registrationId) clickParams.set('rid', registrationId);
      if (templateId) clickParams.set('tid', templateId);
      if (sequence) clickParams.set('seq', sequence);
      if (channel) clickParams.set('ch', channel);
      if (stage) clickParams.set('st', stage);

      const trackedUrl = `${cleanOrigin}/api/email/click?${clickParams.toString()}`;
      return `<a${before}href=${quote}${trackedUrl}${quote}${after}>`;
    }
  );

  const openSig = signTrackingPayload([
    'open',
    logId,
    registrationId,
    templateId,
    sequence,
    channel,
    stage,
  ]);
  const openParams = new URLSearchParams({ sig: openSig });
  if (registrationId) openParams.set('rid', registrationId);
  if (templateId) openParams.set('tid', templateId);
  if (sequence) openParams.set('seq', sequence);
  if (channel) openParams.set('ch', channel);
  if (stage) openParams.set('st', stage);

  const pixelUrl = `${cleanOrigin}/api/email/open/${encodeURIComponent(
    logId
  )}.gif?${openParams.toString()}`;
  const pixelTag = `<img src="${pixelUrl}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;opacity:0;" />`;

  if (/<\/body>/i.test(rewrittenHtml)) {
    return rewrittenHtml.replace(/<\/body>/i, `${pixelTag}\n</body>`);
  }
  return `${rewrittenHtml}\n${pixelTag}`;
}

export async function dispatchViaGmailSmtp(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  senderName?: string;
  replyTo?: string;
}): Promise<{
  sent: boolean;
  bounced: boolean;
  messageId?: string;
  error?: string;
}> {
  const gmailUser = process.env.GMAIL_USER?.trim() || '';
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim() || '';

  if (!gmailUser || !gmailPass) {
    return {
      sent: false,
      bounced: false,
      error: 'Gmail SMTP credentials (GMAIL_USER and GMAIL_APP_PASSWORD) are not configured.',
    };
  }

  const cleanSenderName = (params.senderName || 'Build to Compete · Kickstartco')
    .trim()
    .replace(/"/g, '')
    .slice(0, 120);
  const cleanReplyTo =
    params.replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(params.replyTo.trim())
      ? params.replyTo.trim()
      : gmailUser;

  try {
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    });

    const info = await transporter.sendMail({
      from: `"${cleanSenderName}" <${gmailUser}>`,
      to: params.to.trim().toLowerCase(),
      replyTo: cleanReplyTo,
      subject: params.subject,
      text: params.text || undefined,
      html: params.html || undefined,
    });

    if (Array.isArray(info.rejected) && info.rejected.length > 0) {
      return {
        sent: false,
        bounced: true,
        error: `Recipient rejected by SMTP server: ${info.rejected.join(', ')}`,
      };
    }

    return {
      sent: true,
      bounced: false,
      messageId: info.messageId,
    };
  } catch (err) {
    const smtpErr = err as { responseCode?: number; code?: string; response?: string; message?: string };
    const responseCode = Number(smtpErr?.responseCode ?? 0);
    const rawMsg = String(smtpErr?.response || smtpErr?.message || 'SMTP send failed');
    const isPermanentBounce =
      (responseCode >= 500 && responseCode < 600) ||
      smtpErr?.code === 'EENVELOPE' ||
      /550|551|552|553|554|user unknown|no such user|mailbox unavailable/i.test(rawMsg);

    return {
      sent: false,
      bounced: isPermanentBounce,
      error: rawMsg.slice(0, 260),
    };
  }
}

export async function recordPublicEmailEvent(params: {
  type: 'open' | 'click';
  logId: string;
  registrationId?: string;
  templateId?: string;
  sequence?: string;
  channel?: string;
  stage?: string;
  url?: string;
}): Promise<void> {
  const eventId = `ev_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
  const cleanLogId = params.logId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanLogId) return;

  const { mode } = await probeEmailEngineMode();

  if (mode === 'server') {
    try {
      await adminDb.collection('email_events').doc(eventId).set({
        type: params.type,
        logId: cleanLogId,
        registrationId: (params.registrationId ?? '').slice(0, 64),
        templateId: (params.templateId ?? '').slice(0, 128),
        sequence: (params.sequence ?? '').slice(0, 24),
        channel: (params.channel ?? '').slice(0, 64),
        stage: (params.stage ?? '').slice(0, 32),
        ...(params.url ? { url: params.url.slice(0, 1000) } : {}),
        createdAt: FieldValue.serverTimestamp(),
      });

      const logRef = adminDb.collection('email_logs').doc(cleanLogId);
      if (params.type === 'open') {
        await logRef.set(
          {
            status: 'opened',
            openedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      } else if (params.type === 'click') {
        await logRef.set(
          {
            clickedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      }
      return;
    } catch {
      // Fall through cleanly to public create-only REST commit
    }
  }

  // Dispatcher mode fallback: Firestore REST documents:commit with REQUEST_TIME transform (matches public create rule)
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId) return;

  const docName = `projects/${firebaseConfig.projectId}/databases/${databaseId}/documents/email_events/${eventId}`;
  const fields: Record<string, { stringValue: string }> = {
    type: { stringValue: params.type },
    logId: { stringValue: cleanLogId },
  };
  if (params.registrationId) fields.registrationId = { stringValue: params.registrationId.slice(0, 64) };
  if (params.templateId) fields.templateId = { stringValue: params.templateId.slice(0, 128) };
  if (params.sequence) fields.sequence = { stringValue: params.sequence.slice(0, 24) };
  if (params.channel) fields.channel = { stringValue: params.channel.slice(0, 64) };
  if (params.stage) fields.stage = { stringValue: params.stage.slice(0, 32) };
  if (params.url) fields.url = { stringValue: params.url.slice(0, 1000) };

  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:commit?key=${encodeURIComponent(
    firebaseConfig.apiKey
  )}`;

  try {
    await fetch(commitUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        writes: [
          {
            currentDocument: { exists: false },
            update: {
              name: docName,
              fields,
            },
            updateTransforms: [
              {
                fieldPath: 'createdAt',
                setToServerValue: 'REQUEST_TIME',
              },
            ],
          },
        ],
      }),
    });
  } catch {
    // Non-blocking tracking write
  }
}

async function runServerSchedulerTick(): Promise<void> {
  if (schedulerRunning) return;
  schedulerRunning = true;

  try {
    const { mode } = await probeEmailEngineMode();
    if (mode !== 'server') return;

    const { gmailConnected } = getGmailConnectionStatus();
    if (!gmailConnected) return;

    const origin = (process.env.APP_URL || process.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');

    // Load live settings
    const [publicSnap, opsSnap] = await Promise.all([
      adminDb.collection('settings').doc('public').get(),
      adminDb.collection('settings').doc('operations').get(),
    ]);

    const publicData = publicSnap.exists ? publicSnap.data() ?? {} : {};
    const opsData = opsSnap.exists ? opsSnap.data() ?? {} : {};

    const eventDateLabel =
      typeof publicData.dateLabel === 'string' && publicData.dateLabel.trim()
        ? publicData.dateLabel.trim()
        : '14 – 16 December 2026';
    const whatsappLink =
      typeof publicData.whatsappCommunityUrl === 'string' && publicData.whatsappCommunityUrl.trim()
        ? publicData.whatsappCommunityUrl.trim()
        : 'https://chat.whatsapp.com/KickstartcoBuildToCompete';

    const senderName =
      typeof opsData.senderName === 'string' && opsData.senderName.trim()
        ? opsData.senderName.trim()
        : 'Kickstartco';
    const replyTo =
      typeof opsData.replyToEmail === 'string' && opsData.replyToEmail.trim()
        ? opsData.replyToEmail.trim()
        : undefined;
    const dailyCap =
      typeof opsData.dailyEmailCap === 'number' && Number.isFinite(opsData.dailyEmailCap)
        ? Math.max(0, opsData.dailyEmailCap)
        : 400;

    if (dailyCap <= 0) return;

    // 1. Reconcile Sequence A pending enrollments (if Sequence A has active templates)
    const seqASnap = await adminDb.collection('emailSequences').doc('A').get();
    const seqAActive = seqASnap.exists ? seqASnap.data()?.active !== false : true;
    const templatesSnap = await adminDb.collection('emailTemplates').get();

    const templateMap = new Map<string, Record<string, unknown>>();
    const activeSeqATemplates: Array<{ id: string; data: Record<string, unknown> }> = [];

    for (const docSnap of templatesSnap.docs) {
      const data = docSnap.data();
      templateMap.set(docSnap.id, data);
      if (data.sequence === 'A' && data.active === true) {
        activeSeqATemplates.push({ id: docSnap.id, data });
      }
    }

    if (seqAActive && activeSeqATemplates.length > 0) {
      const pendingRegsSnap = await adminDb
        .collection('registrations')
        .where('emailStatus', '==', 'pending')
        .limit(100)
        .get();

      for (const regSnap of pendingRegsSnap.docs) {
        const regData = regSnap.data();
        if (regData.unsubscribed === true) continue;
        const regEmail = String(regData.email ?? '').trim().toLowerCase();
        if (!regEmail) continue;

        const createdMs =
          regData.createdAt instanceof Timestamp ? regData.createdAt.toMillis() : Date.now();

        for (const tpl of activeSeqATemplates) {
          const queueId = `${regSnap.id}__${tpl.id}`;
          const queueRef = adminDb.collection('emailQueue').doc(queueId);
          const existingQ = await queueRef.get();
          if (existingQ.exists) continue;

          const dayOffset = Number(tpl.data.dayOffset ?? 0);
          const sendAtMs = createdMs + Math.max(0, dayOffset) * 24 * 60 * 60 * 1000;
          await queueRef.set({
            registrationId: regSnap.id,
            templateId: tpl.id,
            sequence: 'A',
            to: regEmail,
            subject: String(tpl.data.subject ?? 'BUILD TO COMPETE'),
            sendAt: Timestamp.fromMillis(sendAtMs),
            status: 'pending',
            retries: 0,
            createdBy: 'scheduler@system',
            createdAt: FieldValue.serverTimestamp(),
          });
        }
      }
    }

    // 2. Count sent today toward daily cap
    const startOfUtcDay = new Date();
    startOfUtcDay.setUTCHours(0, 0, 0, 0);
    const todayLogsSnap = await adminDb
      .collection('email_logs')
      .where('sentAt', '>=', Timestamp.fromDate(startOfUtcDay))
      .get();
    let sentToday = 0;
    for (const d of todayLogsSnap.docs) {
      const st = d.data().status;
      if (st === 'sent' || st === 'opened' || st === 'bounced') sentToday += 1;
    }
    const remainingCap = Math.max(0, dailyCap - sentToday);
    if (remainingCap === 0) return;

    // 3. Process due queue items (oldest sendAt first, spread batch <= 15 per 5m tick)
    const nowMs = Date.now();
    const queueSnap = await adminDb
      .collection('emailQueue')
      .where('status', 'in', ['pending', 'failed'])
      .get();

    const dueItems = queueSnap.docs
      .filter((docSnap) => {
        const d = docSnap.data();
        const retries = Number(d.retries ?? 0);
        if (d.status === 'failed' && retries >= 3) return false;
        const sendAtMs = d.sendAt instanceof Timestamp ? d.sendAt.toMillis() : 0;
        const nextRetryMs = d.nextRetryAt instanceof Timestamp ? d.nextRetryAt.toMillis() : 0;
        return sendAtMs <= nowMs && (d.status === 'pending' || nextRetryMs <= nowMs);
      })
      .sort((a, b) => {
        const ams = a.data().sendAt instanceof Timestamp ? a.data().sendAt.toMillis() : 0;
        const bms = b.data().sendAt instanceof Timestamp ? b.data().sendAt.toMillis() : 0;
        return ams - bms;
      })
      .slice(0, Math.min(remainingCap, 15));

    for (const itemSnap of dueItems) {
      const q = itemSnap.data();
      const regSnap = await adminDb.collection('registrations').doc(String(q.registrationId)).get();
      if (!regSnap.exists || regSnap.data()?.unsubscribed === true || regSnap.data()?.emailStatus === 'bounced') {
        await itemSnap.ref.update({ status: 'skipped' });
        continue;
      }

      const tpl = templateMap.get(String(q.templateId));
      if (!tpl) {
        await itemSnap.ref.update({ status: 'skipped', lastError: 'Template missing' });
        continue;
      }

      const reg = regSnap.data() ?? {};
      const unsubToken =
        typeof reg.unsubscribeToken === 'string' && reg.unsubscribeToken.length >= 32
          ? reg.unsubscribeToken
          : crypto.randomBytes(24).toString('hex');
      if (reg.unsubscribeToken !== unsubToken) {
        await regSnap.ref.update({ unsubscribeToken: unsubToken });
      }

      const ticketNumber = String(reg.ticketNumber ?? '');
      const firstName = String(reg.name ?? 'Founder').trim().split(/\s+/)[0] || 'Founder';
      const baseOrigin = origin || 'https://buildtocompete.kickstartco.org';
      const logId = `log_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;

      const mergeValues: MergeTagValues = {
        firstName,
        ticketNumber,
        ticketLink: `${baseOrigin}/ticket/${encodeURIComponent(ticketNumber)}`,
        whatsappLink,
        eventDate: eventDateLabel,
        unsubscribeLink: `${baseOrigin}/unsubscribe?rid=${encodeURIComponent(regSnap.id)}&t=${encodeURIComponent(
          unsubToken
        )}&lid=${encodeURIComponent(logId)}`,
      };

      const blocks = Array.isArray(tpl.blocks) ? (tpl.blocks as EmailBlock[]) : [];
      const rendered = renderEmailDocument({
        subject: String(tpl.subject ?? 'BUILD TO COMPETE'),
        preheader: String(tpl.preheader ?? ''),
        blocks,
        senderName,
        eventDateLabel,
        values: mergeValues,
      });

      if (rendered.htmlBytes >= EMAIL_HTML_MAX_BYTES) {
        await itemSnap.ref.update({
          status: 'failed',
          retries: 3,
          lastError: 'Rendered HTML exceeds 90KB limit.',
        });
        continue;
      }

      const trackedHtml = injectTrackingIntoEmailHtml({
        html: rendered.html,
        origin: baseOrigin,
        tracking: {
          logId,
          registrationId: regSnap.id,
          templateId: String(q.templateId),
          sequence: String(q.sequence ?? tpl.sequence ?? 'A'),
          channel: String(reg.channel ?? 'direct'),
          stage: String(reg.stage ?? 'other'),
        },
      });

      const sendResult = await dispatchViaGmailSmtp({
        to: String(q.to),
        subject: rendered.subject,
        text: rendered.text,
        html: trackedHtml,
        senderName,
        replyTo,
      });

      if (sendResult.sent) {
        await itemSnap.ref.update({
          status: 'sent',
          sentAt: FieldValue.serverTimestamp(),
        });
        await adminDb.collection('email_logs').doc(logId).set({
          registrationId: regSnap.id,
          templateId: String(q.templateId),
          sequence: String(q.sequence ?? tpl.sequence ?? 'A'),
          ...(q.campaignId ? { campaignId: String(q.campaignId) } : {}),
          email: String(q.to),
          subject: rendered.subject,
          type: String(tpl.name ?? 'sequence'),
          channel: String(reg.channel ?? 'direct'),
          stage: String(reg.stage ?? 'other'),
          status: 'sent',
          messageId: sendResult.messageId ?? '',
          sentAt: FieldValue.serverTimestamp(),
        });
        await regSnap.ref.update({ emailStatus: 'sent' });
      } else if (sendResult.bounced) {
        await itemSnap.ref.update({
          status: 'failed',
          retries: 3,
          lastError: sendResult.error ?? 'Recipient bounced',
        });
        await adminDb.collection('email_logs').doc(logId).set({
          registrationId: regSnap.id,
          templateId: String(q.templateId),
          sequence: String(q.sequence ?? tpl.sequence ?? 'A'),
          email: String(q.to),
          subject: rendered.subject,
          type: String(tpl.name ?? 'sequence'),
          channel: String(reg.channel ?? 'direct'),
          stage: String(reg.stage ?? 'other'),
          status: 'bounced',
          error: sendResult.error ?? 'Hard bounce',
          sentAt: FieldValue.serverTimestamp(),
          bouncedAt: FieldValue.serverTimestamp(),
        });
        await regSnap.ref.update({ emailStatus: 'bounced' });
      } else {
        const nextRetries = Number(q.retries ?? 0) + 1;
        const backoffMinutes = nextRetries === 1 ? 5 : nextRetries === 2 ? 15 : 45;
        await itemSnap.ref.update({
          status: 'failed',
          retries: nextRetries,
          nextRetryAt: Timestamp.fromMillis(Date.now() + backoffMinutes * 60 * 1000),
          lastError: sendResult.error ?? 'Transient SMTP error',
        });
      }
    }
  } catch {
    // Non-fatal background tick
  } finally {
    schedulerRunning = false;
  }
}

export async function startEmailSchedulerIfServerMode(): Promise<void> {
  const { mode } = await probeEmailEngineMode();
  if (mode !== 'server') return;

  if (!schedulerHandle) {
    schedulerHandle = setInterval(() => {
      void runServerSchedulerTick();
    }, 5 * 60 * 1000);
    // Run an initial check cleanly after startup settles
    setTimeout(() => {
      void runServerSchedulerTick();
    }, 15 * 1000);
  }
}
