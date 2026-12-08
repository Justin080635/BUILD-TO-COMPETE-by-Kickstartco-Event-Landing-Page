import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  Clock,
  Copy,
  Edit3,
  Loader2,
  Mail,
  Plus,
  Send,
  Server,
  Trash2,
} from 'lucide-react';
import type { PublicEventSettings } from '../../contexts/EventSettingsContext';
import type {
  AdminRegistration,
  AdminRole,
  EmailLogRecord,
  OperationsSettings,
} from '../../services/adminService';
import {
  deleteEmailTemplate,
  saveEmailSequence,
  type EmailEngineStatus,
  type EmailSequenceRecord,
  type EmailTemplateRecord,
  type EmailWorkspaceDataset,
} from '../../services/emailService';
import {
  EMAIL_PRESET_META,
  type EmailTemplatePresetId,
} from '../../utils/emailBuilder';
import { EmailAnalyticsPanel } from './email/EmailAnalyticsPanel';
import { EmailCampaignsPanel } from './email/EmailCampaignsPanel';
import { EmailEditorPanel } from './email/EmailEditorPanel';

interface AdminEmailsTabProps {
  currentRole: AdminRole;
  currentUserEmail: string;
  registrations: AdminRegistration[];
  emailLogs: EmailLogRecord[];
  publicSettings: PublicEventSettings;
  operationsSettings: OperationsSettings;
  workspace: EmailWorkspaceDataset | null;
  workspaceLoading: boolean;
  engineStatus: EmailEngineStatus;
  dispatcherCountdownSeconds: number;
  dispatcherBusy: boolean;
  lastDispatcherNote: string | null;
  onRunDispatcherNow: () => Promise<void>;
  onRefreshWorkspace: () => Promise<void>;
  onUpdateLocalRegistration: (updated: AdminRegistration) => void;
}

type EmailsSubTab = 'sequences' | 'editor' | 'campaigns' | 'analytics';

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AdminEmailsTab({
  currentRole,
  currentUserEmail,
  registrations,
  emailLogs,
  publicSettings,
  operationsSettings,
  workspace,
  workspaceLoading,
  engineStatus,
  dispatcherCountdownSeconds,
  dispatcherBusy,
  lastDispatcherNote,
  onRunDispatcherNow,
  onRefreshWorkspace,
}: AdminEmailsTabProps) {
  const [subTab, setSubTab] = useState<EmailsSubTab>('sequences');
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplateRecord | null>(null);
  const [editorPreset, setEditorPreset] = useState<EmailTemplatePresetId>('standard');
  const [editorSeq, setEditorSeq] = useState<'A' | 'B' | 'campaign'>('A');
  const [editorKey, setEditorKey] = useState(0);

  const [newPresetPickerOpen, setNewPresetPickerOpen] = useState(false);
  const [editingSeqId, setEditingSeqId] = useState<'A' | 'B' | null>(null);
  const [seqDraftName, setSeqDraftName] = useState('');
  const [seqDraftDesc, setSeqDraftDesc] = useState('');
  const [seqDraftActive, setSeqDraftActive] = useState(true);
  const [seqSaving, setSeqSaving] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canDeleteTemplate = currentRole === 'owner' || currentRole === 'admin';
  const sequences = workspace?.sequences;
  const templates = workspace?.templates ?? [];
  const queueItems = workspace?.queueItems ?? [];
  const events = workspace?.events ?? [];

  const startNewTemplate = (preset: EmailTemplatePresetId, seq: 'A' | 'B' | 'campaign') => {
    setEditingTemplate(null);
    setEditorPreset(preset);
    setEditorSeq(seq);
    setEditorKey((k) => k + 1);
    setNewPresetPickerOpen(false);
    setSubTab('editor');
  };

  const openTemplateInEditor = (tpl: EmailTemplateRecord) => {
    setEditingTemplate(tpl);
    setEditorPreset('standard');
    setEditorSeq(tpl.sequence);
    setEditorKey((k) => k + 1);
    setSubTab('editor');
  };

  const duplicateTemplateToEditor = (tpl: EmailTemplateRecord) => {
    setEditingTemplate({
      ...tpl,
      id: '',
      name: `${tpl.name} (Copy)`,
      active: false,
    });
    setEditorSeq(tpl.sequence);
    setEditorKey((k) => k + 1);
    setSubTab('editor');
  };

  const handleDeleteTemplate = async (tpl: EmailTemplateRecord) => {
    if (!canDeleteTemplate) return;
    setError(null);
    setNotice(null);
    try {
      await deleteEmailTemplate(tpl.id, tpl.name);
      await onRefreshWorkspace();
      setNotice(`Deleted "${tpl.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete template.');
    }
  };

  const openSequenceEdit = (seq: EmailSequenceRecord) => {
    setEditingSeqId(seq.id);
    setSeqDraftName(seq.name);
    setSeqDraftDesc(seq.description);
    setSeqDraftActive(seq.active);
  };

  const handleSaveSequence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSeqId) return;
    setSeqSaving(true);
    setError(null);
    setNotice(null);
    try {
      await saveEmailSequence({
        id: editingSeqId,
        name: seqDraftName,
        description: seqDraftDesc,
        active: seqDraftActive,
      });
      await onRefreshWorkspace();
      setNotice(`Saved Sequence ${editingSeqId} settings.`);
      setEditingSeqId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save sequence.');
    } finally {
      setSeqSaving(false);
    }
  };

  if (workspaceLoading && !workspace) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl border border-white/10 bg-[#12121B]" />
        <div className="h-72 animate-pulse rounded-2xl border border-white/10 bg-[#12121B]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sending Mode & SMTP Connection Status Banner */}
      <section className="rounded-2xl border border-white/12 bg-[#12121B] p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#8B5CF6]/40 bg-[#5B21B6]/25 text-[#DDD6FE]">
              {engineStatus.mode === 'server' ? (
                <Server className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Activity className="h-4 w-4" aria-hidden="true" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold text-white">
                  {engineStatus.mode === 'server' ? 'Server mode' : 'Dispatcher mode'}
                </p>
                {engineStatus.mode === 'dispatcher' && (
                  <span className="rounded-md border border-[#8B5CF6]/45 bg-[#5B21B6]/30 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#DDD6FE]">
                    Dispatcher running
                  </span>
                )}
              </div>

              {engineStatus.mode === 'server' ? (
                <p className="mt-0.5 text-xs text-white/65">
                  Server-side Firestore is connected · 5-minute automatic queue scheduler active.
                </p>
              ) : (
                <div className="mt-0.5 space-y-1">
                  <p className="flex flex-wrap items-center gap-2 text-xs text-white/75">
                    <span className="inline-flex items-center gap-1 font-mono text-[#DDD6FE] tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                      Next send check in {formatMmSs(dispatcherCountdownSeconds)}
                    </span>
                    {lastDispatcherNote && (
                      <span className="text-white/50">· {lastDispatcherNote}</span>
                    )}
                  </p>
                  <p className="flex items-center gap-1.5 text-xs font-medium text-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Keep this tab open, sending pauses when closed.</span>
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 border-t border-white/10 pt-3 lg:border-t-0 lg:pt-0">
            <div className="rounded-xl border border-white/10 bg-[#0A0A0F] px-3 py-2 text-xs">
              <span className="text-white/55">Sending account connected: </span>
              <strong className={engineStatus.gmailConnected ? 'text-emerald-300' : 'text-amber-300'}>
                {engineStatus.gmailConnected ? 'Yes' : 'No'}
              </strong>
              {engineStatus.senderEmail && (
                <span className="ml-2 font-mono text-white/75">({engineStatus.senderEmail})</span>
              )}
            </div>

            {engineStatus.mode === 'dispatcher' && (
              <button
                type="button"
                disabled={dispatcherBusy || !engineStatus.gmailConnected}
                onClick={() => void onRunDispatcherNow()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#8B5CF6]/45 bg-[#5B21B6]/30 px-3 text-xs font-semibold text-white hover:bg-[#5B21B6]/50 disabled:opacity-45"
              >
                {dispatcherBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>Run tick now</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Emails Sub-Tab Switcher */}
      <div
        role="tablist"
        aria-label="Email tools"
        className="flex flex-wrap gap-2 border-b border-white/10 pb-3"
      >
        {[
          { id: 'sequences' as const, label: 'Sequences & Templates', icon: Mail },
          { id: 'editor' as const, label: 'Editor', icon: Edit3 },
          { id: 'campaigns' as const, label: 'Campaigns & Queue', icon: Send },
          { id: 'analytics' as const, label: 'Analytics & Logs', icon: BarChart3 },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(item.id)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#5B21B6] text-white'
                  : 'border border-white/12 bg-[#12121B] text-white/65 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {notice && subTab === 'sequences' && (
        <p className="flex items-center gap-2 text-xs text-[#DDD6FE]">
          <Check className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}
      {error && subTab === 'sequences' && <p className="text-xs text-red-300">{error}</p>}

      {/* SUB-TAB 1: SEQUENCES & TEMPLATES (Starts completely EMPTY — no seeded copy) */}
      {subTab === 'sequences' && (
        <div className="space-y-6">
          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Sequences & email templates
              </h2>
              <p className="text-xs text-white/55">
                Sequence A & B start empty. Write or paste your own emails and edit each
                sequence&apos;s purpose anytime.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setNewPresetPickerOpen((v) => !v)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-b from-[#9F7AEA] to-[#5B21B6] px-4 text-xs font-semibold text-white hover:opacity-95"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New template</span>
            </button>
          </div>

          {/* Preset Launcher */}
          {newPresetPickerOpen && (
            <section className="rounded-2xl border border-[#8B5CF6]/45 bg-[#12121B] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">Choose a structural layout</h3>
                  <p className="text-xs text-white/55">
                    Pick a blank structure or starter block layout — no pre-written copy is seeded
                    to Firestore until you save.
                  </p>
                </div>
                <select
                  aria-label="Target sequence for new template"
                  value={editorSeq}
                  onChange={(e) => setEditorSeq(e.target.value as 'A' | 'B' | 'campaign')}
                  className="min-h-[38px] rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs font-semibold text-white outline-none"
                >
                  <option value="A">For Sequence A</option>
                  <option value="B">For Sequence B</option>
                  <option value="campaign">For One-off Campaign</option>
                </select>
              </div>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {(Object.keys(EMAIL_PRESET_META) as EmailTemplatePresetId[]).map((presetKey) => (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => startNewTemplate(presetKey, editorSeq)}
                    className="flex flex-col items-start rounded-xl border border-white/12 bg-[#0A0A0F] p-3.5 text-left transition-colors hover:border-[#8B5CF6]"
                  >
                    <span className="text-xs font-bold text-white">
                      {EMAIL_PRESET_META[presetKey].label}
                    </span>
                    <span className="mt-1 text-[11px] leading-relaxed text-white/55">
                      {EMAIL_PRESET_META[presetKey].summary}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Sequence A & Sequence B Cards */}
          <div className="grid gap-5 lg:grid-cols-2">
            {(['A', 'B'] as const).map((seqId) => {
              const seq = sequences?.[seqId];
              const seqTemplates = templates.filter((t) => t.sequence === seqId);
              const isEditingThis = editingSeqId === seqId;

              return (
                <section
                  key={seqId}
                  className="flex flex-col rounded-2xl border border-white/12 bg-[#12121B] p-5"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#A78BFA]">
                          SEQ {seqId}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                            seq?.active
                              ? 'border-emerald-400/30 bg-emerald-950/30 text-emerald-200'
                              : 'border-white/15 bg-white/5 text-white/60'
                          }`}
                        >
                          {seq?.active ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <h3 className="mt-1 font-display text-lg font-bold text-white">
                        {seq?.name ?? `Sequence ${seqId}`}
                      </h3>
                      <p className="mt-1 text-xs text-white/60">
                        {seq?.description || 'No description yet — click Edit purpose to define.'}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {seq && (
                        <button
                          type="button"
                          onClick={() => openSequenceEdit(seq)}
                          className="min-h-[36px] rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white/85 hover:bg-white/10"
                        >
                          Edit purpose
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startNewTemplate('standard', seqId)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#8B5CF6]/45 bg-[#5B21B6]/25 px-3 text-xs font-semibold text-[#DDD6FE] hover:bg-[#5B21B6]/45"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>

                  {/* Sequence Purpose Editor */}
                  {isEditingThis && (
                    <form
                      onSubmit={handleSaveSequence}
                      className="mt-4 space-y-3 rounded-xl border border-[#8B5CF6]/45 bg-[#0A0A0F] p-3.5"
                    >
                      <label className="block">
                        <span className="text-[11px] font-medium text-white/60">Sequence name</span>
                        <input
                          type="text"
                          value={seqDraftName}
                          onChange={(e) => setSeqDraftName(e.target.value)}
                          required
                          className="mt-1 min-h-[38px] w-full rounded-lg border border-white/15 bg-[#12121B] px-3 text-xs text-white outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-medium text-white/60">
                          Purpose / audience note
                        </span>
                        <textarea
                          rows={2}
                          value={seqDraftDesc}
                          onChange={(e) => setSeqDraftDesc(e.target.value)}
                          placeholder="Define when this sequence runs..."
                          className="mt-1 w-full rounded-lg border border-white/15 bg-[#12121B] p-2.5 text-xs text-white outline-none"
                        />
                      </label>
                      <label className="flex items-center justify-between text-xs text-white/80">
                        <span>Sequence active</span>
                        <input
                          type="checkbox"
                          checked={seqDraftActive}
                          onChange={(e) => setSeqDraftActive(e.target.checked)}
                          className="h-4 w-4 accent-[#8B5CF6]"
                        />
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={seqSaving}
                          className="min-h-[36px] rounded-lg bg-[#7C3AED] px-3.5 text-xs font-semibold text-white"
                        >
                          {seqSaving ? 'Saving...' : 'Save sequence'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSeqId(null)}
                          className="min-h-[36px] rounded-lg border border-white/15 px-3 text-xs text-white/70"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Sequence Templates List */}
                  {seqTemplates.length === 0 ? (
                    <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 px-4 py-10 text-center">
                      <p className="text-xs font-semibold text-white/80">
                        Sequence {seqId} is empty
                      </p>
                      <p className="mt-1 text-[11px] text-white/50">
                        Add your first email template or paste an existing draft.
                      </p>
                    </div>
                  ) : (
                    <ul className="mt-4 divide-y divide-white/10 rounded-xl border border-white/10 bg-[#0A0A0F]">
                      {seqTemplates.map((tpl) => (
                        <li
                          key={tpl.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-[#A78BFA]">
                                +{tpl.dayOffset}d
                              </span>
                              <p className="truncate text-xs font-semibold text-white">
                                {tpl.name}
                              </p>
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                  tpl.active
                                    ? 'border-emerald-400/30 bg-emerald-950/30 text-emerald-200'
                                    : 'border-white/15 bg-white/5 text-white/60'
                                }`}
                              >
                                {tpl.active ? 'Enabled' : 'Draft'}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-white/55">
                              Subject: {tpl.subject || '(no subject)'}
                            </p>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openTemplateInEditor(tpl)}
                              className="min-h-[34px] rounded-lg border border-white/15 bg-white/5 px-2.5 text-[11px] font-semibold text-white hover:bg-white/10"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateTemplateToEditor(tpl)}
                              aria-label={`Duplicate ${tpl.name}`}
                              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-white/15 text-white/70 hover:bg-white/10"
                            >
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            {canDeleteTemplate && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteTemplate(tpl)}
                                aria-label={`Delete ${tpl.name}`}
                                className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-red-400/20 text-red-300 hover:bg-red-950/30"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>

          {/* One-off Campaign Templates */}
          <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Campaign templates
                </h3>
                <p className="text-xs text-white/55">
                  Standalone emails queued manually to filtered registrant segments
                </p>
              </div>
              <button
                type="button"
                onClick={() => startNewTemplate('standard', 'campaign')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10"
              >
                <Plus className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                <span>New campaign email</span>
              </button>
            </div>

            {templates.filter((t) => t.sequence === 'campaign').length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 px-4 py-8 text-center text-xs text-white/50">
                No standalone campaign templates saved yet.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-white/10 rounded-xl border border-white/10 bg-[#0A0A0F]">
                {templates
                  .filter((t) => t.sequence === 'campaign')
                  .map((tpl) => (
                    <li
                      key={tpl.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">{tpl.name}</p>
                        <p className="truncate text-[11px] text-white/55">
                          Subject: {tpl.subject}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openTemplateInEditor(tpl)}
                          className="min-h-[34px] rounded-lg border border-white/15 bg-white/5 px-3 text-[11px] font-semibold text-white hover:bg-white/10"
                        >
                          Edit
                        </button>
                        {canDeleteTemplate && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteTemplate(tpl)}
                            aria-label={`Delete ${tpl.name}`}
                            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-red-400/20 text-red-300 hover:bg-red-950/30"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 2: EDITOR */}
      {subTab === 'editor' && (
        <EmailEditorPanel
          key={editorKey}
          initialTemplate={editingTemplate}
          initialPreset={editorPreset}
          initialSequence={editorSeq}
          senderName={operationsSettings.senderName}
          replyToEmail={operationsSettings.replyToEmail}
          eventDateLabel={publicSettings.dateLabel}
          whatsappLink={publicSettings.whatsappCommunityUrl}
          currentUserEmail={currentUserEmail}
          gmailConnected={engineStatus.gmailConnected}
          onSaved={async (saved) => {
            setEditingTemplate(saved);
            await onRefreshWorkspace();
          }}
          onBackToList={() => setSubTab('sequences')}
        />
      )}

      {/* SUB-TAB 3: CAMPAIGNS & QUEUE */}
      {subTab === 'campaigns' && (
        <EmailCampaignsPanel
          currentRole={currentRole}
          templates={templates}
          registrations={registrations}
          emailLogs={emailLogs}
          emailEvents={events}
          queueItems={queueItems}
          senderName={operationsSettings.senderName}
          eventDateLabel={publicSettings.dateLabel}
          gmailConnected={engineStatus.gmailConnected}
          engineMode={engineStatus.mode}
          dispatcherBusy={dispatcherBusy}
          onRunDispatcherNow={onRunDispatcherNow}
          onCampaignQueued={onRefreshWorkspace}
        />
      )}

      {/* SUB-TAB 4: ANALYTICS & LOGS */}
      {subTab === 'analytics' && (
        <EmailAnalyticsPanel
          currentRole={currentRole}
          templates={templates}
          emailLogs={emailLogs}
          emailEvents={events}
          registrations={registrations}
          queueItems={queueItems}
          dailyCap={operationsSettings.dailyEmailCap}
          onRefresh={onRefreshWorkspace}
        />
      )}
    </div>
  );
}
