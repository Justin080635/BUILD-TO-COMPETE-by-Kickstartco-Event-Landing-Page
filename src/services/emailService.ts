import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { PublicEventSettings } from '../contexts/EventSettingsContext';
import {
  auth,
  db,
  getAppCheckHeaders,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  EMAIL_HTML_MAX_BYTES,
  renderEmailDocument,
  validateEmailChecklist,
  type EmailBlock,
  type MergeTagValues,
} from '../utils/emailBuilder';
import { maskEmail } from '../utils/piiMask';
import {
  recordAuditLogEntry,
  type AdminRegistration,
  type EmailLogRecord,
  type OperationsSettings,
} from './adminService';

export interface EmailSequenceRecord {
  id: 'A' | 'B';
  name: string;
  description: string;
  active: boolean;
  updatedBy: string;
  updatedAt: Date | null;
}

export interface EmailTemplateRecord {
  id: string;
  name: string;
  subject: string;
  preheader: string;
  blocks: EmailBlock[];
  html: string;
  text: string;
  sequence: 'A' | 'B' | 'campaign';
  dayOffset: number;
  active: boolean;
  updatedBy: string;
  updatedAt: Date | null;
}

export interface EmailQueueItemRecord {
  id: string;
  registrationId: string;
  templateId: string;
  sequence: string;
  campaignId?: string;
  audienceLabel?: string;
  to: string;
  subject: string;
  sendAt: Date;
  status: 'pending' | 'sending' | 'sent' | 'failed' | 'skipped';
  retries: number;
  nextRetryAt: Date | null;
  lastError?: string;
  createdBy: string;
  createdAt: Date | null;
  sentAt: Date | null;
}

export interface EmailEventRecord {
  id: string;
  type: 'open' | 'click' | 'bounce' | 'unsubscribe';
  logId: string;
  registrationId: string;
  templateId: string;
  sequence: string;
  channel: string;
  stage: string;
  url: string;
  createdAt: Date | null;
}

export interface EmailEngineStatus {
  mode: 'server' | 'dispatcher';
  reason: string | null;
  gmailConnected: boolean;
  senderEmail: string | null;
}

export type CampaignAudienceType =
  | 'all'
  | 'stage'
  | 'channel'
  | 'attended_day1'
  | 'did_not_attend'
  | 'did_not_open_last';

export interface EmailWorkspaceDataset {
  sequences: Record<'A' | 'B', EmailSequenceRecord>;
  templates: EmailTemplateRecord[];
  queueItems: EmailQueueItemRecord[];
  events: EmailEventRecord[];
}

export const DEFAULT_EMAIL_SEQUENCES: Record<'A' | 'B', EmailSequenceRecord> = {
  A: {
    id: 'A',
    name: 'Sequence A',
    description: 'Registration confirmation & countdown sequence (empty until you add emails)',
    active: true,
    updatedBy: '',
    updatedAt: null,
  },
  B: {
    id: 'B',
    name: 'Sequence B',
    description: 'Secondary sequence (edit purpose anytime)',
    active: false,
    updatedBy: '',
    updatedAt: null,
  },
};

function parseTs(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    try {
      return (value as { toDate: () => Date }).toDate();
    } catch {
      return null;
    }
  }
  return null;
}

function generateRandomHex(bytesLength = 24): string {
  const bytes = new Uint8Array(bytesLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function fetchEmailEngineStatus(): Promise<EmailEngineStatus> {
  const user = auth.currentUser;
  if (!user) {
    return {
      mode: 'dispatcher',
      reason: 'Sign in required.',
      gmailConnected: false,
      senderEmail: null,
    };
  }

  try {
    const idToken = await user.getIdToken();
    const appCheckHeaders = await getAppCheckHeaders();
    const res = await fetch('/api/admin/email/status', {
      headers: {
        Authorization: `Bearer ${idToken}`,
        ...appCheckHeaders,
      },
    });
    if (!res.ok) {
      throw new Error('Status unavailable');
    }
    const data = (await res.json()) as Partial<EmailEngineStatus>;
    return {
      mode: data.mode === 'server' ? 'server' : 'dispatcher',
      reason: typeof data.reason === 'string' ? data.reason : null,
      gmailConnected: Boolean(data.gmailConnected),
      senderEmail: typeof data.senderEmail === 'string' ? data.senderEmail : null,
    };
  } catch {
    return {
      mode: 'dispatcher',
      reason: 'Running in dispatcher mode.',
      gmailConnected: false,
      senderEmail: null,
    };
  }
}

export async function loadEmailWorkspaceData(): Promise<EmailWorkspaceDataset> {
  const [seqSnap, tplSnap, queueSnap, eventsSnap] = await Promise.all([
    getDocs(collection(db, 'emailSequences')).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'emailSequences')
    ),
    getDocs(collection(db, 'emailTemplates')).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'emailTemplates')
    ),
    getDocs(collection(db, 'emailQueue')).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'emailQueue')
    ),
    getDocs(collection(db, 'email_events')).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'email_events')
    ),
  ]);

  const sequences: Record<'A' | 'B', EmailSequenceRecord> = {
    A: { ...DEFAULT_EMAIL_SEQUENCES.A },
    B: { ...DEFAULT_EMAIL_SEQUENCES.B },
  };

  for (const docSnap of seqSnap.docs) {
    if (docSnap.id !== 'A' && docSnap.id !== 'B') continue;
    const d = docSnap.data();
    sequences[docSnap.id] = {
      id: docSnap.id,
      name: typeof d.name === 'string' && d.name.trim() ? d.name.trim() : `Sequence ${docSnap.id}`,
      description: typeof d.description === 'string' ? d.description : '',
      active: typeof d.active === 'boolean' ? d.active : docSnap.id === 'A',
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : '',
      updatedAt: parseTs(d.updatedAt),
    };
  }

  const templates: EmailTemplateRecord[] = tplSnap.docs
    .map((docSnap) => {
      const d = docSnap.data();
      const rawSeq = String(d.sequence ?? 'A');
      const sequence: EmailTemplateRecord['sequence'] =
        rawSeq === 'B' || rawSeq === 'campaign' ? rawSeq : 'A';
      return {
        id: docSnap.id,
        name: String(d.name ?? 'Untitled email'),
        subject: String(d.subject ?? ''),
        preheader: String(d.preheader ?? ''),
        blocks: Array.isArray(d.blocks) ? (d.blocks as EmailBlock[]) : [],
        html: String(d.html ?? ''),
        text: String(d.text ?? ''),
        sequence,
        dayOffset: typeof d.dayOffset === 'number' && Number.isFinite(d.dayOffset) ? d.dayOffset : 0,
        active: Boolean(d.active),
        updatedBy: String(d.updatedBy ?? ''),
        updatedAt: parseTs(d.updatedAt),
      };
    })
    .sort((a, b) => {
      if (a.sequence !== b.sequence) return a.sequence.localeCompare(b.sequence);
      if (a.dayOffset !== b.dayOffset) return a.dayOffset - b.dayOffset;
      return a.name.localeCompare(b.name);
    });

  const queueItems: EmailQueueItemRecord[] = queueSnap.docs
    .map((docSnap) => {
      const d = docSnap.data();
      const rawStatus = String(d.status ?? 'pending');
      const status: EmailQueueItemRecord['status'] =
        rawStatus === 'sending' ||
        rawStatus === 'sent' ||
        rawStatus === 'failed' ||
        rawStatus === 'skipped'
          ? rawStatus
          : 'pending';
      return {
        id: docSnap.id,
        registrationId: String(d.registrationId ?? ''),
        templateId: String(d.templateId ?? ''),
        sequence: String(d.sequence ?? 'A'),
        campaignId: typeof d.campaignId === 'string' ? d.campaignId : undefined,
        audienceLabel: typeof d.audienceLabel === 'string' ? d.audienceLabel : undefined,
        to: String(d.to ?? ''),
        subject: String(d.subject ?? ''),
        sendAt: parseTs(d.sendAt) ?? new Date(),
        status,
        retries: typeof d.retries === 'number' ? d.retries : 0,
        nextRetryAt: parseTs(d.nextRetryAt),
        lastError: typeof d.lastError === 'string' ? d.lastError : undefined,
        createdBy: String(d.createdBy ?? ''),
        createdAt: parseTs(d.createdAt),
        sentAt: parseTs(d.sentAt),
      };
    })
    .sort((a, b) => b.sendAt.getTime() - a.sendAt.getTime());

  const events: EmailEventRecord[] = eventsSnap.docs
    .map((docSnap) => {
      const d = docSnap.data();
      const rawType = String(d.type ?? 'open');
      const type: EmailEventRecord['type'] =
        rawType === 'click' || rawType === 'bounce' || rawType === 'unsubscribe'
          ? rawType
          : 'open';
      return {
        id: docSnap.id,
        type,
        logId: String(d.logId ?? ''),
        registrationId: String(d.registrationId ?? ''),
        templateId: String(d.templateId ?? ''),
        sequence: String(d.sequence ?? ''),
        channel: String(d.channel ?? ''),
        stage: String(d.stage ?? ''),
        url: String(d.url ?? ''),
        createdAt: parseTs(d.createdAt),
      };
    })
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));

  return { sequences, templates, queueItems, events };
}

export async function saveEmailSequence(
  seq: Pick<EmailSequenceRecord, 'id' | 'name' | 'description' | 'active'>
): Promise<EmailSequenceRecord> {
  const actorEmail = auth.currentUser?.email?.trim().toLowerCase() ?? 'unknown@admin';
  const payload = {
    id: seq.id,
    name: seq.name.trim().slice(0, 100) || `Sequence ${seq.id}`,
    description: seq.description.trim().slice(0, 500),
    active: Boolean(seq.active),
    updatedBy: actorEmail,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'emailSequences', seq.id), payload);
    await recordAuditLogEntry({
      action: 'template_edit',
      target: `Sequence ${seq.id} (${payload.name}, active=${payload.active})`,
    });
    return {
      ...payload,
      updatedAt: new Date(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `emailSequences/${seq.id}`);
  }
}

export async function saveEmailTemplate(params: {
  id?: string;
  name: string;
  subject: string;
  preheader: string;
  blocks: EmailBlock[];
  sequence: 'A' | 'B' | 'campaign';
  dayOffset: number;
  active: boolean;
  senderName: string;
  eventDateLabel: string;
}): Promise<EmailTemplateRecord> {
  const actorEmail = auth.currentUser?.email?.trim().toLowerCase() ?? 'unknown@admin';
  const cleanId =
    params.id?.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) ||
    `tpl_${Date.now().toString(36)}_${generateRandomHex(4)}`;
  const cleanName = params.name.trim().slice(0, 120) || 'Untitled email';
  const cleanSubject = params.subject.trim().slice(0, 200);
  const cleanPreheader = params.preheader.trim().slice(0, 200);
  const cleanOffset = Math.max(0, Math.min(365, Math.round(Number(params.dayOffset) || 0)));

  const rendered = renderEmailDocument({
    subject: cleanSubject || cleanName,
    preheader: cleanPreheader,
    blocks: params.blocks,
    senderName: params.senderName,
    eventDateLabel: params.eventDateLabel,
  });

  if (rendered.htmlBytes >= EMAIL_HTML_MAX_BYTES) {
    throw new Error('Rendered HTML exceeds the 90KB deliverability limit. Trim content or blocks.');
  }

  const checklist = validateEmailChecklist({
    subject: cleanSubject,
    preheader: cleanPreheader,
    blocks: params.blocks,
    renderedHtml: rendered.html,
    htmlBytes: rendered.htmlBytes,
  });

  if (params.active && !checklist.allPassed) {
    const reasons: string[] = [];
    if (!checklist.subjectOk) reasons.push('subject must be 1–59 chars');
    if (!checklist.noUnknownTags) reasons.push(`unknown tags: ${checklist.unknownTags.join(', ')}`);
    if (!checklist.linksValid) reasons.push('invalid link URL(s)');
    if (!checklist.imagesOk) reasons.push('image URL/alt text issue');
    if (!checklist.unsubscribeOk) reasons.push('unsubscribe link missing');
    if (!checklist.sizeOk) reasons.push('HTML exceeds 90KB');
    throw new Error(`Cannot enable template until pre-enable checklist passes: ${reasons.join('; ')}.`);
  }

  const docPayload = {
    name: cleanName,
    subject: cleanSubject || cleanName,
    preheader: cleanPreheader,
    blocks: params.blocks,
    html: rendered.html,
    text: rendered.text,
    sequence: params.sequence,
    dayOffset: cleanOffset,
    active: Boolean(params.active),
    updatedBy: actorEmail,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'emailTemplates', cleanId), docPayload);
    await recordAuditLogEntry({
      action: 'template_edit',
      target: `${cleanName} (${params.sequence}${params.active ? ' · active' : ' · draft'})`,
    });
    return {
      id: cleanId,
      ...docPayload,
      updatedAt: new Date(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `emailTemplates/${cleanId}`);
  }
}

export async function deleteEmailTemplate(
  templateId: string,
  templateName: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'emailTemplates', templateId));
    await recordAuditLogEntry({
      action: 'template_edit',
      target: `deleted template ${templateName}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `emailTemplates/${templateId}`);
  }
}

export async function sendEmailViaServerApi(params: {
  to: string;
  subject: string;
  preheader: string;
  blocks: EmailBlock[];
  mergeValues: MergeTagValues;
  senderName: string;
  replyTo?: string;
  eventDateLabel: string;
  kind: 'test' | 'sequence' | 'campaign';
  tracking?: {
    logId: string;
    registrationId?: string;
    templateId?: string;
    sequence?: string;
    channel?: string;
    stage?: string;
  };
}): Promise<{ sent: boolean; bounced: boolean; messageId?: string; error?: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Not signed in.');
  }

  const idToken = await user.getIdToken();
  const appCheckHeaders = await getAppCheckHeaders();

  const res = await fetch('/api/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...appCheckHeaders,
    },
    body: JSON.stringify(params),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    sent?: boolean;
    bounced?: boolean;
    messageId?: string;
    error?: string;
  };

  if (!res.ok) {
    return {
      sent: false,
      bounced: Boolean(payload.bounced),
      error: payload.error || 'Could not dispatch email.',
    };
  }

  return {
    sent: Boolean(payload.sent),
    bounced: false,
    messageId: payload.messageId,
  };
}

export async function sendTestEmail(params: {
  to: string;
  subject: string;
  preheader: string;
  blocks: EmailBlock[];
  senderName: string;
  replyTo?: string;
  eventDateLabel: string;
  whatsappLink: string;
  templateName: string;
}): Promise<{ messageId?: string }> {
  const origin = window.location.origin;
  const result = await sendEmailViaServerApi({
    to: params.to,
    subject: `[TEST] ${params.subject}`,
    preheader: params.preheader,
    blocks: params.blocks,
    mergeValues: {
      firstName: 'Organizer',
      ticketNumber: 'BTC-2026-TEST01',
      ticketLink: `${origin}/ticket/BTC-2026-TEST01`,
      whatsappLink: params.whatsappLink,
      eventDate: params.eventDateLabel,
      unsubscribeLink: `${origin}/unsubscribe`,
    },
    senderName: params.senderName,
    replyTo: params.replyTo,
    eventDateLabel: params.eventDateLabel,
    kind: 'test',
  });

  if (!result.sent) {
    throw new Error(result.error || 'Test email failed.');
  }

  await recordAuditLogEntry({
    action: 'resend',
    target: `test:${params.templateName} -> ${maskEmail(params.to)}`,
  });

  return { messageId: result.messageId };
}

export function filterCampaignRecipients(params: {
  audience: CampaignAudienceType;
  stageFilter: string;
  channelFilter: string;
  registrations: AdminRegistration[];
  emailLogs: EmailLogRecord[];
  emailEvents: EmailEventRecord[];
  queueItems: EmailQueueItemRecord[];
  templateId: string;
}): AdminRegistration[] {
  const alreadyDeliveredOrQueued = new Set<string>();
  for (const log of params.emailLogs) {
    if (log.templateId === params.templateId && log.registrationId && log.status !== 'failed') {
      alreadyDeliveredOrQueued.add(log.registrationId);
    }
  }
  for (const q of params.queueItems) {
    if (q.templateId === params.templateId && q.registrationId && q.status !== 'skipped') {
      alreadyDeliveredOrQueued.add(q.registrationId);
    }
  }

  // Determine most recently emailed template / log ids for "did_not_open_last"
  const sortedSentLogs = params.emailLogs
    .filter((l) => l.status === 'sent' || l.status === 'opened')
    .sort((a, b) => (b.sentAt?.getTime() ?? 0) - (a.sentAt?.getTime() ?? 0));
  const latestTemplateId = sortedSentLogs[0]?.templateId ?? '';
  const openedLatestSet = new Set<string>();
  if (latestTemplateId) {
    for (const log of sortedSentLogs) {
      if (log.templateId === latestTemplateId && log.status === 'opened' && log.registrationId) {
        openedLatestSet.add(log.registrationId);
      }
    }
    for (const ev of params.emailEvents) {
      if (ev.type === 'open' && ev.templateId === latestTemplateId && ev.registrationId) {
        openedLatestSet.add(ev.registrationId);
      }
    }
  }

  return params.registrations.filter((reg) => {
    if (!reg.email || reg.unsubscribed || reg.emailStatus === 'bounced') return false;
    if (alreadyDeliveredOrQueued.has(reg.id)) return false;

    switch (params.audience) {
      case 'all':
        return true;
      case 'stage':
        return reg.stage === params.stageFilter;
      case 'channel':
        return reg.channel === params.channelFilter;
      case 'attended_day1':
        return reg.attendance.day1;
      case 'did_not_attend':
        return !reg.attendance.day1 && !reg.attendance.day2 && !reg.attendance.day3;
      case 'did_not_open_last': {
        if (!latestTemplateId) return false;
        const receivedLatest = sortedSentLogs.some(
          (l) => l.templateId === latestTemplateId && l.registrationId === reg.id
        );
        return receivedLatest && !openedLatestSet.has(reg.id);
      }
    }
  });
}

export async function enqueueCampaignSend(params: {
  template: EmailTemplateRecord;
  recipients: AdminRegistration[];
  audienceLabel: string;
  senderName: string;
  eventDateLabel: string;
}): Promise<{ queuedCount: number }> {
  const actorEmail = auth.currentUser?.email?.trim().toLowerCase() ?? 'unknown@admin';
  const checklist = validateEmailChecklist({
    subject: params.template.subject,
    preheader: params.template.preheader,
    blocks: params.template.blocks,
    renderedHtml: params.template.html,
    htmlBytes: new TextEncoder().encode(params.template.html).length,
  });

  if (!checklist.allPassed) {
    throw new Error(
      'Template failed pre-enable checklist (subject < 60 chars, valid links/images, unsubscribe link, no unknown tags, < 90KB).'
    );
  }

  const campaignId = `cmp_${Date.now().toString(36)}`;
  const now = Date.now();
  // Stagger scheduled sendAt slightly across batch so oldest-first queue drains cleanly
  const chunks: AdminRegistration[][] = [];
  for (let i = 0; i < params.recipients.length; i += 350) {
    chunks.push(params.recipients.slice(i, i + 350));
  }

  let queuedCount = 0;
  for (const chunk of chunks) {
    const batch = writeBatch(db);
    chunk.forEach((reg, idx) => {
      const queueId = `${reg.id}__${params.template.id}`;
      const sendAtMs = now + (queuedCount + idx) * 2000;
      batch.set(doc(db, 'emailQueue', queueId), {
        registrationId: reg.id,
        templateId: params.template.id,
        sequence: 'campaign',
        campaignId,
        audienceLabel: params.audienceLabel.slice(0, 120),
        to: reg.email.toLowerCase(),
        subject: params.template.subject.slice(0, 200),
        sendAt: Timestamp.fromMillis(sendAtMs),
        status: 'pending',
        retries: 0,
        createdBy: actorEmail,
        createdAt: serverTimestamp(),
      });
    });
    await batch.commit();
    queuedCount += chunk.length;
  }

  await recordAuditLogEntry({
    action: 'campaign_send',
    target: `${params.template.name} -> ${queuedCount} recipients (${params.audienceLabel})`,
  });

  return { queuedCount };
}

export async function markRegistrationAsBounced(params: {
  registrationId: string;
  email: string;
  logId?: string;
  ticketNumber?: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'registrations', params.registrationId), {
      emailStatus: 'bounced',
    });
    await updateDoc(doc(db, 'registration_stats', params.registrationId), {
      emailStatus: 'bounced',
    }).catch(() => undefined);

    if (params.logId) {
      await updateDoc(doc(db, 'email_logs', params.logId), {
        status: 'bounced',
        bouncedAt: serverTimestamp(),
      }).catch(() => undefined);
    }

    const evRef = doc(collection(db, 'email_events'));
    await setDoc(evRef, {
      type: 'bounce',
      logId: params.logId || `manual_${params.registrationId.slice(0, 16)}`,
      registrationId: params.registrationId,
      createdAt: serverTimestamp(),
    });

    await recordAuditLogEntry({
      action: 'settings_change',
      target: `marked bounced (${params.ticketNumber || maskEmail(params.email)})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `registrations/${params.registrationId}`);
  }
}

export async function reconcileAndProcessDispatcherQueue(params: {
  registrations: AdminRegistration[];
  templates: EmailTemplateRecord[];
  sequences: Record<'A' | 'B', EmailSequenceRecord>;
  queueItems: EmailQueueItemRecord[];
  emailLogs: EmailLogRecord[];
  publicSettings: PublicEventSettings;
  operationsSettings: OperationsSettings;
}): Promise<{ enrolled: number; processed: number; sent: number; failed: number }> {
  const actorEmail = auth.currentUser?.email?.trim().toLowerCase() ?? 'dispatcher@admin';
  const origin = window.location.origin;
  const dailyCap = Math.max(0, params.operationsSettings.dailyEmailCap || 400);

  // 1. Enroll pending Sequence A registrations deterministically (never send same template twice)
  let enrolled = 0;
  const existingQueueIds = new Set(params.queueItems.map((q) => q.id));
  const sentPairs = new Set(
    params.emailLogs
      .filter((l) => l.registrationId && l.templateId && l.status !== 'failed')
      .map((l) => `${l.registrationId}__${l.templateId}`)
  );

  const activeSeqATemplates = params.templates.filter(
    (t) => t.sequence === 'A' && t.active && params.sequences.A.active
  );

  if (activeSeqATemplates.length > 0) {
    const enrollBatch = writeBatch(db);
    let batchOps = 0;
    for (const reg of params.registrations) {
      if (reg.emailStatus !== 'pending' || reg.unsubscribed || !reg.email) continue;
      const baseMs = reg.createdAt?.getTime() ?? Date.now();
      for (const tpl of activeSeqATemplates) {
        const queueId = `${reg.id}__${tpl.id}`;
        if (existingQueueIds.has(queueId) || sentPairs.has(queueId)) continue;
        const sendAtMs = baseMs + Math.max(0, tpl.dayOffset) * 24 * 60 * 60 * 1000;
        enrollBatch.set(doc(db, 'emailQueue', queueId), {
          registrationId: reg.id,
          templateId: tpl.id,
          sequence: 'A',
          to: reg.email.toLowerCase(),
          subject: tpl.subject.slice(0, 200),
          sendAt: Timestamp.fromMillis(sendAtMs),
          status: 'pending',
          retries: 0,
          createdBy: actorEmail,
          createdAt: serverTimestamp(),
        });
        existingQueueIds.add(queueId);
        batchOps += 1;
        enrolled += 1;
        if (batchOps >= 350) break;
      }
      if (batchOps >= 350) break;
    }
    if (batchOps > 0) {
      await enrollBatch.commit();
    }
  }

  // 2. Check remaining daily cap (UTC day)
  const utcDayStart = new Date();
  utcDayStart.setUTCHours(0, 0, 0, 0);
  const sentToday = params.emailLogs.filter(
    (l) =>
      l.sentAt &&
      l.sentAt.getTime() >= utcDayStart.getTime() &&
      (l.status === 'sent' || l.status === 'opened' || l.status === 'bounced')
  ).length;
  const remainingCap = Math.max(0, dailyCap - sentToday);
  if (remainingCap === 0) {
    return { enrolled, processed: 0, sent: 0, failed: 0 };
  }

  // 3. Process due items (oldest sendAt first, spread <= 5 per minute tick)
  const nowMs = Date.now();
  const regMap = new Map(params.registrations.map((r) => [r.id, r]));
  const tplMap = new Map(params.templates.map((t) => [t.id, t]));

  const dueQueue = params.queueItems
    .filter((q) => {
      if (q.status === 'failed' && q.retries >= 3) return false;
      if (q.status !== 'pending' && q.status !== 'failed') return false;
      if (q.sendAt.getTime() > nowMs) return false;
      if (q.status === 'failed' && q.nextRetryAt && q.nextRetryAt.getTime() > nowMs) return false;
      return true;
    })
    .sort((a, b) => a.sendAt.getTime() - b.sendAt.getTime())
    .slice(0, Math.min(remainingCap, 5));

  let processed = 0;
  let sent = 0;
  let failed = 0;

  for (const item of dueQueue) {
    processed += 1;
    const reg = regMap.get(item.registrationId);
    const tpl = tplMap.get(item.templateId);

    if (!reg || !tpl || reg.unsubscribed || reg.emailStatus === 'bounced') {
      await updateDoc(doc(db, 'emailQueue', item.id), {
        status: 'skipped',
        lastError: !tpl ? 'Template removed' : 'Registrant unsubscribed or bounced',
      }).catch(() => undefined);
      continue;
    }

    if (sentPairs.has(`${reg.id}__${tpl.id}`)) {
      await updateDoc(doc(db, 'emailQueue', item.id), {
        status: 'skipped',
        lastError: 'Already sent',
      }).catch(() => undefined);
      continue;
    }

    let unsubToken = reg.unsubscribeToken;
    if (!unsubToken || unsubToken.length < 32) {
      unsubToken = generateRandomHex(24);
      await updateDoc(doc(db, 'registrations', reg.id), {
        unsubscribeToken: unsubToken,
      }).catch(() => undefined);
    }

    const logId = `log_${Date.now().toString(36)}_${generateRandomHex(4)}`;
    const firstName = reg.name.trim().split(/\s+/)[0] || 'Founder';
    const mergeValues: MergeTagValues = {
      firstName,
      ticketNumber: reg.ticketNumber,
      ticketLink: `${origin}/ticket/${encodeURIComponent(reg.ticketNumber)}`,
      whatsappLink: params.publicSettings.whatsappCommunityUrl,
      eventDate: params.publicSettings.dateLabel,
      unsubscribeLink: `${origin}/unsubscribe?rid=${encodeURIComponent(reg.id)}&t=${encodeURIComponent(
        unsubToken
      )}&lid=${encodeURIComponent(logId)}`,
    };

    const res = await sendEmailViaServerApi({
      to: reg.email,
      subject: tpl.subject,
      preheader: tpl.preheader,
      blocks: tpl.blocks,
      mergeValues,
      senderName: params.operationsSettings.senderName,
      replyTo: params.operationsSettings.replyToEmail,
      eventDateLabel: params.publicSettings.dateLabel,
      kind: item.sequence === 'campaign' ? 'campaign' : 'sequence',
      tracking: {
        logId,
        registrationId: reg.id,
        templateId: tpl.id,
        sequence: item.sequence || tpl.sequence,
        channel: reg.channel || 'direct',
        stage: reg.stage || 'other',
      },
    });

    if (res.sent) {
      sent += 1;
      await updateDoc(doc(db, 'emailQueue', item.id), {
        status: 'sent',
        sentAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'email_logs', logId), {
        registrationId: reg.id,
        templateId: tpl.id,
        sequence: item.sequence || tpl.sequence,
        ...(item.campaignId ? { campaignId: item.campaignId } : {}),
        email: reg.email.toLowerCase(),
        subject: tpl.subject,
        type: tpl.name,
        channel: reg.channel || 'direct',
        stage: reg.stage || 'other',
        status: 'sent',
        messageId: res.messageId ?? '',
        sentAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'registrations', reg.id), {
        emailStatus: 'sent',
      }).catch(() => undefined);
      await updateDoc(doc(db, 'registration_stats', reg.id), {
        emailStatus: 'sent',
      }).catch(() => undefined);
      sentPairs.add(`${reg.id}__${tpl.id}`);
    } else if (res.bounced) {
      failed += 1;
      await updateDoc(doc(db, 'emailQueue', item.id), {
        status: 'failed',
        retries: 3,
        lastError: (res.error || 'Bounced').slice(0, 400),
      });
      await setDoc(doc(db, 'email_logs', logId), {
        registrationId: reg.id,
        templateId: tpl.id,
        sequence: item.sequence || tpl.sequence,
        email: reg.email.toLowerCase(),
        subject: tpl.subject,
        type: tpl.name,
        channel: reg.channel || 'direct',
        stage: reg.stage || 'other',
        status: 'bounced',
        error: (res.error || 'Hard bounce').slice(0, 400),
        sentAt: serverTimestamp(),
        bouncedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'registrations', reg.id), {
        emailStatus: 'bounced',
      }).catch(() => undefined);
      await updateDoc(doc(db, 'registration_stats', reg.id), {
        emailStatus: 'bounced',
      }).catch(() => undefined);
    } else {
      failed += 1;
      const nextRetries = item.retries + 1;
      const backoffMins = nextRetries === 1 ? 5 : nextRetries === 2 ? 15 : 45;
      await updateDoc(doc(db, 'emailQueue', item.id), {
        status: 'failed',
        retries: nextRetries,
        nextRetryAt: Timestamp.fromMillis(Date.now() + backoffMins * 60 * 1000),
        lastError: (res.error || 'SMTP dispatch failed').slice(0, 400),
      }).catch(() => undefined);
    }
  }

  return { enrolled, processed, sent, failed };
}

export async function checkImageWeight(url: string): Promise<{ bytes: number | null; warning: string | null }> {
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) {
    return { bytes: null, warning: 'URL must start with https:// (base64/data URIs are blocked).' };
  }
  try {
    const res = await fetch(trimmed, { method: 'HEAD' });
    const rawLen = res.headers.get('content-length');
    if (rawLen) {
      const bytes = Number(rawLen);
      if (Number.isFinite(bytes) && bytes > 0) {
        if (bytes > 100 * 1024) {
          return {
            bytes,
            warning: `Image is ${Math.round(bytes / 1024)}KB — keep hosted email images under 100KB.`,
          };
        }
        return { bytes, warning: null };
      }
    }
    return { bytes: null, warning: null };
  } catch {
    return { bytes: null, warning: null };
  }
}

export interface EmailAnalyticsSummary {
  totalSent: number;
  deliveredCount: number;
  deliveryRate: number;
  estimatedOpensCount: number;
  estimatedOpenRate: number;
  uniqueClicksCount: number;
  clickRate: number;
  bouncesCount: number;
  bounceRate: number;
  unsubscribesCount: number;
  unsubscribeRate: number;
  sentToday: number;
  remainingCap: number;
  failuresCount: number;
  perEmailStats: Array<{
    name: string;
    sequence: string;
    sent: number;
    opens: number;
    clicks: number;
    openRate: number;
    clickRate: number;
  }>;
  dailyTrend: Array<{ day: string; sent: number; opens: number; clicks: number }>;
  byChannel: Array<{ channel: string; sent: number; openRate: number; clickRate: number }>;
  byStage: Array<{ stage: string; sent: number; openRate: number; clickRate: number }>;
  topLinks: Array<{ url: string; clicks: number }>;
}

export function computeEmailAnalytics(params: {
  templates: EmailTemplateRecord[];
  emailLogs: EmailLogRecord[];
  emailEvents: EmailEventRecord[];
  registrations: AdminRegistration[];
  queueItems: EmailQueueItemRecord[];
  dailyCap: number;
}): EmailAnalyticsSummary {
  const openLogs = new Set<string>();
  const clickLogs = new Set<string>();
  const linkCounts = new Map<string, number>();

  for (const log of params.emailLogs) {
    if (log.status === 'opened' || log.openedAt) openLogs.add(log.id);
    if (log.clickedAt) clickLogs.add(log.id);
  }
  for (const ev of params.emailEvents) {
    if (ev.type === 'open' && ev.logId) openLogs.add(ev.logId);
    if (ev.type === 'click' && ev.logId) {
      clickLogs.add(ev.logId);
      if (ev.url) {
        linkCounts.set(ev.url, (linkCounts.get(ev.url) ?? 0) + 1);
      }
    }
  }

  const attemptLogs = params.emailLogs.filter((l) => l.status !== 'pending');
  const totalSent = attemptLogs.filter((l) => l.status !== 'failed').length;
  const bouncesCount = attemptLogs.filter((l) => l.status === 'bounced').length;
  const deliveredCount = Math.max(0, totalSent - bouncesCount);
  const estimatedOpensCount = attemptLogs.filter(
    (l) => l.status === 'opened' || openLogs.has(l.id)
  ).length;
  const uniqueClicksCount = attemptLogs.filter((l) => clickLogs.has(l.id)).length;
  const unsubscribesCount = params.registrations.filter((r) => r.unsubscribed).length;

  const pct = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 1000) / 10 : 0);

  const utcDayStart = new Date();
  utcDayStart.setUTCHours(0, 0, 0, 0);
  const sentToday = attemptLogs.filter(
    (l) => l.sentAt && l.sentAt.getTime() >= utcDayStart.getTime() && l.status !== 'failed'
  ).length;
  const remainingCap = Math.max(0, params.dailyCap - sentToday);
  const failuresCount = params.queueItems.filter((q) => q.status === 'failed').length;

  // Per-email breakdown
  const tplNameMap = new Map(params.templates.map((t) => [t.id, { name: t.name, seq: t.sequence }]));
  const perEmailMap = new Map<
    string,
    { name: string; sequence: string; sent: number; opens: number; clicks: number }
  >();
  for (const l of attemptLogs) {
    if (l.status === 'failed') continue;
    const key = l.templateId || l.type || 'Direct';
    const meta = tplNameMap.get(l.templateId);
    const cur = perEmailMap.get(key) ?? {
      name: meta?.name || l.type || l.subject || 'Email',
      sequence: meta?.seq || l.sequence || 'A',
      sent: 0,
      opens: 0,
      clicks: 0,
    };
    cur.sent += 1;
    if (l.status === 'opened' || openLogs.has(l.id)) cur.opens += 1;
    if (clickLogs.has(l.id)) cur.clicks += 1;
    perEmailMap.set(key, cur);
  }
  const perEmailStats = Array.from(perEmailMap.values()).map((row) => ({
    ...row,
    openRate: pct(row.opens, row.sent),
    clickRate: pct(row.clicks, row.sent),
  }));

  // Daily trend (sent, opens, clicks)
  const dailyMap = new Map<string, { sent: number; opens: number; clicks: number }>();
  for (const l of attemptLogs) {
    if (!l.sentAt || l.status === 'failed') continue;
    const day = l.sentAt.toISOString().slice(0, 10);
    const cur = dailyMap.get(day) ?? { sent: 0, opens: 0, clicks: 0 };
    cur.sent += 1;
    dailyMap.set(day, cur);
  }
  for (const ev of params.emailEvents) {
    if (!ev.createdAt) continue;
    const day = ev.createdAt.toISOString().slice(0, 10);
    const cur = dailyMap.get(day) ?? { sent: 0, opens: 0, clicks: 0 };
    if (ev.type === 'open') cur.opens += 1;
    if (ev.type === 'click') cur.clicks += 1;
    dailyMap.set(day, cur);
  }
  const dailyTrend = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, vals]) => ({ day, ...vals }));

  // Channel & Stage open/click rates
  const channelAcc = new Map<string, { sent: number; opens: number; clicks: number }>();
  const stageAcc = new Map<string, { sent: number; opens: number; clicks: number }>();
  const regLookup = new Map(params.registrations.map((r) => [r.id, r]));

  for (const l of attemptLogs) {
    if (l.status === 'failed') continue;
    const reg = regLookup.get(l.registrationId);
    const ch = l.channel || reg?.channel || 'direct';
    const st = l.stage || reg?.stage || 'other';
    const isOpened = l.status === 'opened' || openLogs.has(l.id);
    const isClicked = clickLogs.has(l.id);

    const cRow = channelAcc.get(ch) ?? { sent: 0, opens: 0, clicks: 0 };
    cRow.sent += 1;
    if (isOpened) cRow.opens += 1;
    if (isClicked) cRow.clicks += 1;
    channelAcc.set(ch, cRow);

    const sRow = stageAcc.get(st) ?? { sent: 0, opens: 0, clicks: 0 };
    sRow.sent += 1;
    if (isOpened) sRow.opens += 1;
    if (isClicked) sRow.clicks += 1;
    stageAcc.set(st, sRow);
  }

  const byChannel = Array.from(channelAcc.entries())
    .map(([channel, v]) => ({
      channel,
      sent: v.sent,
      openRate: pct(v.opens, v.sent),
      clickRate: pct(v.clicks, v.sent),
    }))
    .sort((a, b) => b.sent - a.sent);

  const byStage = Array.from(stageAcc.entries())
    .map(([stage, v]) => ({
      stage,
      sent: v.sent,
      openRate: pct(v.opens, v.sent),
      clickRate: pct(v.clicks, v.sent),
    }))
    .sort((a, b) => b.sent - a.sent);

  const topLinks = Array.from(linkCounts.entries())
    .map(([url, clicks]) => ({ url, clicks }))
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 12);

  return {
    totalSent,
    deliveredCount,
    deliveryRate: pct(deliveredCount, totalSent),
    estimatedOpensCount,
    estimatedOpenRate: pct(estimatedOpensCount, deliveredCount),
    uniqueClicksCount,
    clickRate: pct(uniqueClicksCount, deliveredCount),
    bouncesCount,
    bounceRate: pct(bouncesCount, totalSent),
    unsubscribesCount,
    unsubscribeRate: pct(unsubscribesCount, Math.max(deliveredCount, params.registrations.length)),
    sentToday,
    remainingCap,
    failuresCount,
    perEmailStats,
    dailyTrend,
    byChannel,
    byStage,
    topLinks,
  };
}
