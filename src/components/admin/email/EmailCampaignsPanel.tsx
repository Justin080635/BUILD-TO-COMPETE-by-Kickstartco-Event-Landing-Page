import { useMemo, useState } from 'react';
import { Check, Loader2, Play, Send, ShieldAlert } from 'lucide-react';
import type { AdminRegistration, AdminRole, EmailLogRecord } from '../../../services/adminService';
import {
  enqueueCampaignSend,
  filterCampaignRecipients,
  type CampaignAudienceType,
  type EmailEventRecord,
  type EmailQueueItemRecord,
  type EmailTemplateRecord,
} from '../../../services/emailService';
import { validateEmailChecklist } from '../../../utils/emailBuilder';
import { maskEmail } from '../../../utils/piiMask';

interface EmailCampaignsPanelProps {
  currentRole: AdminRole;
  templates: EmailTemplateRecord[];
  registrations: AdminRegistration[];
  emailLogs: EmailLogRecord[];
  emailEvents: EmailEventRecord[];
  queueItems: EmailQueueItemRecord[];
  senderName: string;
  eventDateLabel: string;
  gmailConnected: boolean;
  engineMode: 'server' | 'dispatcher';
  dispatcherBusy: boolean;
  onRunDispatcherNow: () => Promise<void>;
  onCampaignQueued: () => Promise<void>;
}

const AUDIENCE_LABELS: Record<CampaignAudienceType, string> = {
  all: 'All active registrants',
  stage: 'By founder stage',
  channel: 'By attribution channel',
  attended_day1: 'Attended Day 1',
  did_not_attend: 'Did not attend any day',
  did_not_open_last: 'Did not open the last email',
};

export function EmailCampaignsPanel({
  currentRole,
  templates,
  registrations,
  emailLogs,
  emailEvents,
  queueItems,
  senderName,
  eventDateLabel,
  gmailConnected,
  engineMode,
  dispatcherBusy,
  onRunDispatcherNow,
  onCampaignQueued,
}: EmailCampaignsPanelProps) {
  const canSendCampaign = currentRole === 'owner' || currentRole === 'admin';

  const [selectedTemplateId, setSelectedTemplateId] = useState(templates[0]?.id ?? '');
  const [audience, setAudience] = useState<CampaignAudienceType>('all');
  const [stageFilter, setStageFilter] = useState('aspiring');
  const [channelFilter, setChannelFilter] = useState('direct');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [queueFilter, setQueueFilter] = useState<'all' | 'pending' | 'sent' | 'failed'>('all');

  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const uniqueChannels = useMemo(
    () => Array.from(new Set(registrations.map((r) => r.channel).filter(Boolean))).sort(),
    [registrations]
  );

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? templates[0] ?? null,
    [templates, selectedTemplateId]
  );

  const eligibleRecipients = useMemo(() => {
    if (!selectedTemplate) return [];
    return filterCampaignRecipients({
      audience,
      stageFilter,
      channelFilter,
      registrations,
      emailLogs,
      emailEvents,
      queueItems,
      templateId: selectedTemplate.id,
    });
  }, [
    selectedTemplate,
    audience,
    stageFilter,
    channelFilter,
    registrations,
    emailLogs,
    emailEvents,
    queueItems,
  ]);

  const templateChecklistOk = useMemo(() => {
    if (!selectedTemplate) return false;
    return validateEmailChecklist({
      subject: selectedTemplate.subject,
      preheader: selectedTemplate.preheader,
      blocks: selectedTemplate.blocks,
      renderedHtml: selectedTemplate.html,
      htmlBytes: new TextEncoder().encode(selectedTemplate.html).length,
    }).allPassed;
  }, [selectedTemplate]);

  const audienceSummary =
    audience === 'stage'
      ? `stage:${stageFilter}`
      : audience === 'channel'
      ? `channel:${channelFilter}`
      : AUDIENCE_LABELS[audience];

  const handleConfirmQueueCampaign = async () => {
    if (!canSendCampaign || !selectedTemplate || eligibleRecipients.length === 0) return;
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const { queuedCount } = await enqueueCampaignSend({
        template: selectedTemplate,
        recipients: eligibleRecipients,
        audienceLabel: audienceSummary,
        senderName,
        eventDateLabel,
      });
      setConfirmOpen(false);
      await onCampaignQueued();
      setNotice(
        `Queued "${selectedTemplate.name}" for ${queuedCount} recipients. Emails dispatch oldest-first within your daily cap.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to queue campaign.');
    } finally {
      setSending(false);
    }
  };

  const filteredQueue = useMemo(() => {
    if (queueFilter === 'all') return queueItems.slice(0, 80);
    return queueItems.filter((q) => q.status === queueFilter).slice(0, 80);
  }, [queueItems, queueFilter]);

  return (
    <div className="space-y-6">
      {/* Campaign Composer Card */}
      <section className="space-y-4 rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Send a campaign</h2>
            <p className="text-xs text-white/55">
              Campaigns respect unsubscribes, bounces, deduplication, and your daily SMTP cap.
            </p>
          </div>
          {!canSendCampaign && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-950/30 px-3 py-1.5 text-xs text-amber-200">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Owner or Admin required to send campaigns</span>
            </span>
          )}
        </div>

        {templates.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 px-4 py-8 text-center text-xs text-white/55">
            Create and save an email template first before scheduling a campaign.
          </div>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-3">
              <label className="block">
                <span className="text-[11px] font-medium text-white/60">Email template</span>
                <select
                  value={selectedTemplate?.id ?? ''}
                  onChange={(e) => {
                    setSelectedTemplateId(e.target.value);
                    setConfirmOpen(false);
                  }}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs font-semibold text-white outline-none focus:border-[#8B5CF6]"
                >
                  {templates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name} ({tpl.sequence})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-[11px] font-medium text-white/60">Audience segment</span>
                <select
                  value={audience}
                  onChange={(e) => {
                    setAudience(e.target.value as CampaignAudienceType);
                    setConfirmOpen(false);
                  }}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs font-semibold text-white outline-none focus:border-[#8B5CF6]"
                >
                  {(Object.keys(AUDIENCE_LABELS) as CampaignAudienceType[]).map((key) => (
                    <option key={key} value={key}>
                      {AUDIENCE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </label>

              {audience === 'stage' && (
                <label className="block">
                  <span className="text-[11px] font-medium text-white/60">Founder stage</span>
                  <select
                    value={stageFilter}
                    onChange={(e) => setStageFilter(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs font-semibold text-white outline-none focus:border-[#8B5CF6]"
                  >
                    <option value="aspiring">Aspiring</option>
                    <option value="existing">Existing</option>
                    <option value="other">Other</option>
                  </select>
                </label>
              )}

              {audience === 'channel' && (
                <label className="block">
                  <span className="text-[11px] font-medium text-white/60">Channel</span>
                  <select
                    value={channelFilter}
                    onChange={(e) => setChannelFilter(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs font-semibold text-white outline-none focus:border-[#8B5CF6]"
                  >
                    {uniqueChannels.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {/* Recipient Preview Strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#0A0A0F] px-4 py-3.5">
              <div>
                <p className="font-mono text-2xl font-extrabold text-white tabular-nums">
                  {eligibleRecipients.length}
                </p>
                <p className="text-xs text-white/55">
                  eligible recipients (excludes unsubscribed, bounced, and anyone already sent this
                  template)
                </p>
              </div>

              {canSendCampaign && (
                <button
                  type="button"
                  disabled={
                    eligibleRecipients.length === 0 ||
                    !templateChecklistOk ||
                    !gmailConnected ||
                    sending
                  }
                  onClick={() => setConfirmOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-b from-[#9F7AEA] to-[#5B21B6] px-5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Preview & queue send</span>
                </button>
              )}
            </div>

            {selectedTemplate && !templateChecklistOk && (
              <p className="text-xs text-amber-300">
                “{selectedTemplate.name}” must pass the pre-enable checklist in the Editor before
                sending as a campaign.
              </p>
            )}

            {confirmOpen && selectedTemplate && (
              <div className="space-y-3 rounded-xl border border-[#8B5CF6]/55 bg-[#5B21B6]/20 p-4 text-xs">
                <p className="font-semibold text-white">
                  Confirm campaign queue: “{selectedTemplate.subject}”
                </p>
                <p className="text-white/75">
                  This will enqueue <strong className="text-white">{eligibleRecipients.length}</strong>{' '}
                  emails ({audienceSummary}) and log the send in the audit log. Live WhatsApp link and
                  event dates are injected at send time.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleConfirmQueueCampaign()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-semibold text-[#0A0A0F] hover:bg-[#F5F3FF] disabled:opacity-50"
                  >
                    {sending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Check className="h-3.5 w-3.5 text-[#5B21B6]" aria-hidden="true" />
                    )}
                    <span>{sending ? 'Queuing...' : 'Confirm & enqueue'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(false)}
                    className="min-h-[40px] rounded-xl border border-white/15 px-4 text-xs font-semibold text-white/75"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {notice && <p className="text-xs text-[#DDD6FE]">{notice}</p>}
            {error && <p className="text-xs text-red-300">{error}</p>}
          </>
        )}
      </section>

      {/* Queue Monitor */}
      <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Send queue ({queueItems.length})
            </h3>
            <p className="text-xs text-white/55">
              Oldest due item sends first · failed items retry 3 times with backoff
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter queue status"
              value={queueFilter}
              onChange={(e) => setQueueFilter(e.target.value as typeof queueFilter)}
              className="min-h-[38px] rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white outline-none"
            >
              <option value="all">All queue items</option>
              <option value="pending">Pending</option>
              <option value="sent">Sent</option>
              <option value="failed">Failed</option>
            </select>

            {engineMode === 'dispatcher' && (
              <button
                type="button"
                disabled={dispatcherBusy || !gmailConnected}
                onClick={() => void onRunDispatcherNow()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#8B5CF6]/45 bg-[#5B21B6]/30 px-3 text-xs font-semibold text-white hover:bg-[#5B21B6]/50 disabled:opacity-45"
              >
                {dispatcherBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5 text-[#DDD6FE]" aria-hidden="true" />
                )}
                <span>Process due now</span>
              </button>
            )}
          </div>
        </div>

        {filteredQueue.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/50 px-4 py-10 text-center text-xs text-white/50">
            Queue is empty.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[11px] font-medium text-white/50">
                  <th className="py-2.5 pr-3">Recipient</th>
                  <th className="px-3 py-2.5">Subject</th>
                  <th className="px-3 py-2.5">Scheduled</th>
                  <th className="px-3 py-2.5">Retries</th>
                  <th className="pl-3 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {filteredQueue.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-white/80">
                      {maskEmail(item.to)}
                    </td>
                    <td className="max-w-[220px] truncate px-3 py-2.5 text-white/85">
                      {item.subject}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-white/60 tabular-nums">
                      {item.sendAt.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-white/65 tabular-nums">
                      {item.retries}/3
                    </td>
                    <td className="pl-3 py-2.5 text-right">
                      <span
                        className={`font-mono text-[11px] capitalize ${
                          item.status === 'sent'
                            ? 'text-emerald-300'
                            : item.status === 'failed'
                            ? 'text-red-300'
                            : 'text-[#DDD6FE]'
                        }`}
                      >
                        {item.status}
                      </span>
                      {item.lastError && item.status === 'failed' && (
                        <p className="truncate text-[10px] text-red-300/80">{item.lastError}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
