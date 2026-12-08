import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  GripVertical,
  Loader2,
  Monitor,
  Moon,
  Plus,
  Send,
  Smartphone,
  Sun,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  ALLOWED_MERGE_TAGS,
  createBlocksFromPreset,
  createEmptyBlock,
  EMAIL_HTML_MAX_BYTES,
  EMAIL_PRESET_META,
  findUnknownMergeTags,
  renderEmailDocument,
  splitDraftTextToBlocks,
  validateEmailChecklist,
  type EmailBlock,
  type EmailBlockType,
  type EmailTemplatePresetId,
} from '../../../utils/emailBuilder';
import {
  checkImageWeight,
  saveEmailTemplate,
  sendTestEmail,
  type EmailTemplateRecord,
} from '../../../services/emailService';

interface EmailEditorPanelProps {
  initialTemplate: EmailTemplateRecord | null;
  initialPreset?: EmailTemplatePresetId;
  initialSequence?: 'A' | 'B' | 'campaign';
  senderName: string;
  replyToEmail: string;
  eventDateLabel: string;
  whatsappLink: string;
  currentUserEmail: string;
  gmailConnected: boolean;
  onSaved: (saved: EmailTemplateRecord) => void;
  onBackToList: () => void;
}

const BLOCK_TYPE_OPTIONS: Array<{ type: EmailBlockType; label: string }> = [
  { type: 'heading', label: 'Heading' },
  { type: 'paragraph', label: 'Paragraph' },
  { type: 'list', label: 'List' },
  { type: 'button', label: 'Button' },
  { type: 'callout', label: 'Callout' },
  { type: 'divider', label: 'Divider' },
  { type: 'image', label: 'Image' },
  { type: 'speaker', label: 'Speaker' },
  { type: 'ticket', label: 'Ticket' },
  { type: 'date', label: 'Date' },
  { type: 'quote', label: 'Quote' },
  { type: 'signature', label: 'Signature' },
];

export function EmailEditorPanel({
  initialTemplate,
  initialPreset = 'standard',
  initialSequence = 'A',
  senderName,
  replyToEmail,
  eventDateLabel,
  whatsappLink,
  currentUserEmail,
  gmailConnected,
  onSaved,
  onBackToList,
}: EmailEditorPanelProps) {
  const [templateId, setTemplateId] = useState<string | undefined>(initialTemplate?.id);
  const [name, setName] = useState(initialTemplate?.name ?? '');
  const [subject, setSubject] = useState(initialTemplate?.subject ?? '');
  const [preheader, setPreheader] = useState(initialTemplate?.preheader ?? '');
  const [sequence, setSequence] = useState<'A' | 'B' | 'campaign'>(
    initialTemplate?.sequence ?? initialSequence
  );
  const [dayOffset, setDayOffset] = useState(String(initialTemplate?.dayOffset ?? 0));
  const [active, setActive] = useState(initialTemplate?.active ?? false);
  const [blocks, setBlocks] = useState<EmailBlock[]>(
    initialTemplate?.blocks?.length
      ? initialTemplate.blocks
      : createBlocksFromPreset(initialPreset)
  );

  const [pasteOpen, setPasteOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewDarkMode, setPreviewDarkMode] = useState(false);
  const [testRecipient, setTestRecipient] = useState(currentUserEmail);

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [imageWarnings, setImageWarnings] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://kickstartco.org';

  const renderedPreview = useMemo(() => {
    return renderEmailDocument({
      subject: subject || name || 'BUILD TO COMPETE',
      preheader,
      blocks,
      senderName,
      eventDateLabel,
      previewDarkMode,
      values: {
        firstName: 'Adaeze',
        ticketNumber: 'BTC-2026-K9M4P2',
        ticketLink: `${origin}/ticket/BTC-2026-K9M4P2`,
        whatsappLink,
        eventDate: eventDateLabel,
        unsubscribeLink: `${origin}/unsubscribe`,
      },
    });
  }, [subject, name, preheader, blocks, senderName, eventDateLabel, previewDarkMode, whatsappLink, origin]);

  // Raw template render (preserving merge tags) for checklist & byte size verification
  const renderedTemplate = useMemo(() => {
    return renderEmailDocument({
      subject: subject || name || 'BUILD TO COMPETE',
      preheader,
      blocks,
      senderName,
      eventDateLabel,
    });
  }, [subject, name, preheader, blocks, senderName, eventDateLabel]);

  const checklist = useMemo(
    () =>
      validateEmailChecklist({
        subject,
        preheader,
        blocks,
        renderedHtml: renderedTemplate.html,
        htmlBytes: renderedTemplate.htmlBytes,
      }),
    [subject, preheader, blocks, renderedTemplate]
  );

  const unknownTags = useMemo(
    () => findUnknownMergeTags({ subject, preheader, blocks }),
    [subject, preheader, blocks]
  );

  const updateBlock = (index: number, nextBlock: EmailBlock) => {
    setBlocks((prev) => prev.map((b, i) => (i === index ? nextBlock : b)));
  };

  const moveBlock = (from: number, to: number) => {
    if (to < 0 || to >= blocks.length || from === to) return;
    setBlocks((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const duplicateBlock = (index: number) => {
    setBlocks((prev) => {
      const copy = structuredClone(prev[index]);
      copy.id = `blk_${Math.random().toString(36).slice(2, 10)}`;
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
  };

  const removeBlock = (index: number) => {
    setBlocks((prev) => prev.filter((_, i) => i !== index));
  };

  const handleApplyDraft = () => {
    const parsed = splitDraftTextToBlocks(draftText);
    if (parsed.length === 0) return;
    setBlocks(parsed);
    setPasteOpen(false);
    setDraftText('');
    setNotice(`Split pasted draft into ${parsed.length} email blocks.`);
  };

  const handleLoadPreset = (preset: EmailTemplatePresetId) => {
    setBlocks(createBlocksFromPreset(preset));
    setNotice(`Loaded "${EMAIL_PRESET_META[preset].label}" structural layout.`);
  };

  const handleCopyMergeTag = async (tag: string) => {
    const token = `{{${tag}}}`;
    try {
      await navigator.clipboard.writeText(token);
      setNotice(`Copied ${token} to clipboard.`);
    } catch {
      setNotice(`Merge tag: ${token}`);
    }
  };

  const handleVerifyImageUrl = async (blockId: string, url: string) => {
    if (!url.trim()) {
      setImageWarnings((prev) => {
        const next = { ...prev };
        delete next[blockId];
        return next;
      });
      return;
    }
    const res = await checkImageWeight(url);
    setImageWarnings((prev) => {
      const next = { ...prev };
      if (res.warning) {
        next[blockId] = res.warning;
      } else {
        delete next[blockId];
      }
      return next;
    });
  };

  const handleSave = async (nextActiveState?: boolean) => {
    const targetActive = typeof nextActiveState === 'boolean' ? nextActiveState : active;
    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const saved = await saveEmailTemplate({
        id: templateId,
        name: name.trim() || subject.trim() || 'Untitled email',
        subject,
        preheader,
        blocks,
        sequence,
        dayOffset: Number(dayOffset) || 0,
        active: targetActive,
        senderName,
        eventDateLabel,
      });
      setTemplateId(saved.id);
      setActive(saved.active);
      onSaved(saved);
      setNotice(saved.active ? 'Template saved & enabled.' : 'Draft saved to Firestore.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save template.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!testRecipient.trim()) return;
    setSendingTest(true);
    setError(null);
    setNotice(null);
    try {
      await sendTestEmail({
        to: testRecipient.trim(),
        subject: subject || name || 'BUILD TO COMPETE Test',
        preheader,
        blocks,
        senderName,
        replyTo: replyToEmail,
        eventDateLabel,
        whatsappLink,
        templateName: name || 'Draft',
      });
      setNotice(`Test email sent to ${testRecipient.trim()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send test email.');
    } finally {
      setSendingTest(false);
    }
  };

  const sizeKb = (checklist.htmlBytes / 1024).toFixed(1);
  const maxKb = (EMAIL_HTML_MAX_BYTES / 1024).toFixed(0);

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-[#12121B] px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToList}
            className="min-h-[38px] rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white/80 hover:bg-white/10"
          >
            &larr; All templates
          </button>
          <select
            aria-label="Apply structural layout preset"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                handleLoadPreset(e.target.value as EmailTemplatePresetId);
                e.target.value = '';
              }
            }}
            className="min-h-[38px] rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white/80 outline-none focus:border-[#8B5CF6]"
          >
            <option value="" disabled>
              Switch layout preset...
            </option>
            {(Object.keys(EMAIL_PRESET_META) as EmailTemplatePresetId[]).map((presetKey) => (
              <option key={presetKey} value={presetKey}>
                {EMAIL_PRESET_META[presetKey].label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className="min-h-[40px] rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50"
          >
            {saving && !active ? 'Saving...' : 'Save draft'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(!active)}
            className={`min-h-[40px] rounded-xl px-4 text-xs font-semibold transition-colors disabled:opacity-50 ${
              active
                ? 'border border-emerald-400/35 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-950/60'
                : 'bg-gradient-to-b from-[#9F7AEA] to-[#5B21B6] text-white hover:opacity-95'
            }`}
          >
            {saving ? 'Saving...' : active ? 'Enabled (click to pause)' : 'Save & enable'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-[#8B5CF6]/45 bg-[#5B21B6]/20 px-4 py-2.5 text-xs text-[#DDD6FE]">
          <Check className="h-4 w-4 shrink-0 text-[#A78BFA]" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-400/35 bg-red-950/35 px-4 py-2.5 text-xs text-red-200">
          {error}
        </div>
      )}
      {unknownTags.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <strong>Unresolved merge tags detected:</strong> {unknownTags.join(', ')}. Supported tags:{' '}
            {ALLOWED_MERGE_TAGS.map((t) => `{{${t}}}`).join(', ')}.
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        {/* LEFT COLUMN: Metadata + Paste Draft + 12-Block Editor */}
        <div className="space-y-5 xl:col-span-7">
          {/* Email Metadata */}
          <section className="space-y-3.5 rounded-2xl border border-white/12 bg-[#12121B] p-4 sm:p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[11px] font-medium text-white/60">Internal template name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Welcome + Ticket Pass"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-sm text-white outline-none focus:border-[#8B5CF6]"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] font-medium text-white/60">Sequence</span>
                  <select
                    value={sequence}
                    onChange={(e) => setSequence(e.target.value as 'A' | 'B' | 'campaign')}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-2.5 text-xs font-semibold text-white outline-none focus:border-[#8B5CF6]"
                  >
                    <option value="A">Sequence A</option>
                    <option value="B">Sequence B</option>
                    <option value="campaign">Campaign only</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-medium text-white/60">Day offset</span>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    disabled={sequence === 'campaign'}
                    value={dayOffset}
                    onChange={(e) => setDayOffset(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 font-mono text-sm text-white outline-none focus:border-[#8B5CF6] disabled:opacity-45"
                  />
                </label>
              </div>
            </div>

            <label className="block">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-white/60">Email subject line</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    subject.trim().length > 0 && subject.trim().length < 60
                      ? 'text-[#A78BFA]'
                      : 'text-amber-300'
                  }`}
                >
                  {subject.trim().length}/59 chars
                </span>
              </div>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Write your subject line (under 60 chars)"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-sm text-white outline-none focus:border-[#8B5CF6]"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-medium text-white/60">Preheader preview text</span>
              <input
                type="text"
                value={preheader}
                onChange={(e) => setPreheader(e.target.value)}
                placeholder="Inbox snippet shown next to subject..."
                className="mt-1 min-h-[40px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
              />
            </label>

            {/* Merge tags helper */}
            <div className="border-t border-white/10 pt-3">
              <p className="text-[11px] text-white/50">Click any merge tag to copy:</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {ALLOWED_MERGE_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => void handleCopyMergeTag(tag)}
                    className="rounded-lg border border-white/12 bg-[#0A0A0F] px-2.5 py-1 font-mono text-[11px] text-[#DDD6FE] hover:border-[#8B5CF6]"
                  >
                    {`{{${tag}}}`}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Paste My Draft Panel */}
          <section className="rounded-2xl border border-white/12 bg-[#12121B] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Paste my draft</h3>
                <p className="text-xs text-white/55">
                  Paste plain text or Markdown paragraphs and auto-split into editable blocks
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasteOpen((v) => !v)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#8B5CF6]/45 bg-[#5B21B6]/25 px-3 text-xs font-semibold text-[#DDD6FE] hover:bg-[#5B21B6]/45"
              >
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{pasteOpen ? 'Close' : 'Paste my draft'}</span>
              </button>
            </div>

            {pasteOpen && (
              <div className="mt-3 space-y-2.5">
                <textarea
                  rows={6}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={`# Heading\n\nWrite your paragraph using {{firstName}} or {{ticketNumber}}.\n\n- Bullet one\n- Bullet two\n\n[View my ticket]({{ticketLink}})`}
                  className="w-full rounded-xl border border-white/15 bg-[#0A0A0F] p-3 text-xs leading-relaxed text-white outline-none focus:border-[#8B5CF6]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={!draftText.trim()}
                    onClick={handleApplyDraft}
                    className="min-h-[38px] rounded-xl bg-white px-4 text-xs font-semibold text-[#0A0A0F] hover:bg-[#F5F3FF] disabled:opacity-45"
                  >
                    Split into blocks
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Block Stack */}
          <section className="space-y-3 rounded-2xl border border-white/12 bg-[#12121B] p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Content blocks ({blocks.length})</h3>
              <span className="text-[11px] text-white/50">Drag handle or arrows to reorder</span>
            </div>

            <div className="space-y-3">
              {blocks.map((block, index) => (
                <div
                  key={block.id}
                  draggable
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null) {
                      moveBlock(dragIndex, index);
                      setDragIndex(null);
                    }
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  className={`rounded-xl border bg-[#0A0A0F] p-3.5 transition-colors ${
                    dragIndex === index ? 'border-[#8B5CF6]' : 'border-white/12'
                  }`}
                >
                  {/* Block Card Header */}
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-2">
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-4 w-4 cursor-grab text-white/35" aria-hidden="true" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#A78BFA]">
                        {block.type}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveBlock(index, index - 1)}
                        aria-label="Move block up"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 text-white/70 hover:bg-white/5 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={index === blocks.length - 1}
                        onClick={() => moveBlock(index, index + 1)}
                        aria-label="Move block down"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 text-white/70 hover:bg-white/5 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateBlock(index)}
                        aria-label="Duplicate block"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 text-white/70 hover:bg-white/5"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBlock(index)}
                        aria-label="Delete block"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-400/20 text-red-300 hover:bg-red-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Block Fields by Type */}
                  {block.type === 'heading' && (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <select
                        aria-label="Heading level"
                        value={block.level}
                        onChange={(e) =>
                          updateBlock(index, { ...block, level: e.target.value as 'h1' | 'h2' })
                        }
                        className="min-h-[40px] rounded-lg border border-white/12 bg-[#12121B] px-2.5 text-xs text-white outline-none"
                      >
                        <option value="h1">H1 (24px)</option>
                        <option value="h2">H2 (18px)</option>
                      </select>
                      <input
                        type="text"
                        value={block.text}
                        onChange={(e) => updateBlock(index, { ...block, text: e.target.value })}
                        placeholder="Heading text..."
                        className="min-h-[40px] flex-1 rounded-lg border border-white/12 bg-[#12121B] px-3 text-sm font-semibold text-white outline-none focus:border-[#8B5CF6]"
                      />
                    </div>
                  )}

                  {block.type === 'paragraph' && (
                    <textarea
                      rows={3}
                      value={block.text}
                      onChange={(e) => updateBlock(index, { ...block, text: e.target.value })}
                      placeholder="Paragraph copy..."
                      className="w-full rounded-lg border border-white/12 bg-[#12121B] p-2.5 text-xs leading-relaxed text-white outline-none focus:border-[#8B5CF6]"
                    />
                  )}

                  {block.type === 'list' && (
                    <div className="space-y-2">
                      {block.items.map((item, itemIdx) => (
                        <div key={itemIdx} className="flex gap-2">
                          <input
                            type="text"
                            value={item}
                            onChange={(e) => {
                              const nextItems = block.items.map((it, i) =>
                                i === itemIdx ? e.target.value : it
                              );
                              updateBlock(index, { ...block, items: nextItems });
                            }}
                            placeholder={`Bullet item ${itemIdx + 1}`}
                            className="min-h-[38px] flex-1 rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateBlock(index, {
                                ...block,
                                items: block.items.filter((_, i) => i !== itemIdx),
                              })
                            }
                            aria-label="Remove bullet"
                            className="px-2 text-xs text-red-300 hover:text-red-200"
                          >
                            &times;
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(index, { ...block, items: [...block.items, ''] })
                        }
                        className="text-xs font-semibold text-[#A78BFA] hover:underline"
                      >
                        + Add bullet item
                      </button>
                    </div>
                  )}

                  {block.type === 'button' && (
                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        value={block.label}
                        onChange={(e) => updateBlock(index, { ...block, label: e.target.value })}
                        placeholder="Button label"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={block.url}
                        onChange={(e) => updateBlock(index, { ...block, url: e.target.value })}
                        placeholder="https://... or {{ticketLink}}"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 font-mono text-xs text-white outline-none"
                      />
                      <select
                        value={block.variant}
                        onChange={(e) =>
                          updateBlock(index, {
                            ...block,
                            variant: e.target.value as 'primary' | 'secondary',
                          })
                        }
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-2.5 text-xs text-white outline-none"
                      >
                        <option value="primary">Purple CTA</option>
                        <option value="secondary">Obsidian CTA</option>
                      </select>
                    </div>
                  )}

                  {block.type === 'callout' && (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={block.title}
                          onChange={(e) => updateBlock(index, { ...block, title: e.target.value })}
                          placeholder="Callout heading"
                          className="min-h-[38px] flex-1 rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs font-semibold text-white outline-none"
                        />
                        <select
                          value={block.tone}
                          onChange={(e) =>
                            updateBlock(index, {
                              ...block,
                              tone: e.target.value as 'purple' | 'dark',
                            })
                          }
                          className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-2.5 text-xs text-white outline-none"
                        >
                          <option value="purple">Lavender box</option>
                          <option value="dark">Black box</option>
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        value={block.text}
                        onChange={(e) => updateBlock(index, { ...block, text: e.target.value })}
                        placeholder="Callout message..."
                        className="w-full rounded-lg border border-white/12 bg-[#12121B] p-2.5 text-xs text-white outline-none"
                      />
                    </div>
                  )}

                  {block.type === 'divider' && (
                    <select
                      value={block.style}
                      onChange={(e) =>
                        updateBlock(index, {
                          ...block,
                          style: e.target.value as 'purple' | 'subtle',
                        })
                      }
                      className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                    >
                      <option value="purple">Lavender hairline divider</option>
                      <option value="subtle">Neutral gray divider</option>
                    </select>
                  )}

                  {block.type === 'image' && (
                    <div className="space-y-2">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="url"
                          value={block.url}
                          onChange={(e) => updateBlock(index, { ...block, url: e.target.value })}
                          onBlur={() => void handleVerifyImageUrl(block.id, block.url)}
                          placeholder="Hosted https://... URL (under 100KB)"
                          className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                        />
                        <input
                          type="text"
                          value={block.alt}
                          onChange={(e) => updateBlock(index, { ...block, alt: e.target.value })}
                          placeholder="Required alt text"
                          className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        value={block.caption}
                        onChange={(e) => updateBlock(index, { ...block, caption: e.target.value })}
                        placeholder="Optional caption"
                        className="min-h-[38px] w-full rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                      {imageWarnings[block.id] && (
                        <p className="text-[11px] text-amber-300">{imageWarnings[block.id]}</p>
                      )}
                    </div>
                  )}

                  {block.type === 'speaker' && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={block.name}
                        onChange={(e) => updateBlock(index, { ...block, name: e.target.value })}
                        placeholder="Speaker name"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={block.role}
                        onChange={(e) => updateBlock(index, { ...block, role: e.target.value })}
                        placeholder="Role / company"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={block.topic}
                        onChange={(e) => updateBlock(index, { ...block, topic: e.target.value })}
                        placeholder="Session focus"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none sm:col-span-2"
                      />
                      <input
                        type="url"
                        value={block.avatarUrl}
                        onChange={(e) =>
                          updateBlock(index, { ...block, avatarUrl: e.target.value })
                        }
                        onBlur={() => void handleVerifyImageUrl(block.id, block.avatarUrl)}
                        placeholder="Optional hosted https:// avatar URL"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={block.avatarAlt}
                        onChange={(e) =>
                          updateBlock(index, { ...block, avatarAlt: e.target.value })
                        }
                        placeholder="Avatar alt text (if avatar set)"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={block.profileUrl}
                        onChange={(e) =>
                          updateBlock(index, { ...block, profileUrl: e.target.value })
                        }
                        placeholder="Optional https:// speaker page URL"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none sm:col-span-2"
                      />
                      {imageWarnings[block.id] && (
                        <p className="text-[11px] text-amber-300 sm:col-span-2">
                          {imageWarnings[block.id]}
                        </p>
                      )}
                    </div>
                  )}

                  {block.type === 'ticket' && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={block.heading}
                        onChange={(e) => updateBlock(index, { ...block, heading: e.target.value })}
                        placeholder="Pass card title"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={block.buttonLabel}
                        onChange={(e) =>
                          updateBlock(index, { ...block, buttonLabel: e.target.value })
                        }
                        placeholder="View my ticket"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                      <p className="text-[11px] text-white/50 sm:col-span-2">
                        Renders black pass card with perforated divider,{' '}
                        <code className="text-[#DDD6FE]">{'{{firstName}}'}</code>, large{' '}
                        <code className="text-[#DDD6FE]">{'{{ticketNumber}}'}</code>, date, and
                        button.
                      </p>
                    </div>
                  )}

                  {block.type === 'date' && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={block.label}
                        onChange={(e) => updateBlock(index, { ...block, label: e.target.value })}
                        placeholder="Date label (e.g. {{eventDate}})"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={block.time}
                        onChange={(e) => updateBlock(index, { ...block, time: e.target.value })}
                        placeholder="Time (e.g. 6:00 PM WAT)"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={block.calendarTitle}
                        onChange={(e) =>
                          updateBlock(index, { ...block, calendarTitle: e.target.value })
                        }
                        placeholder="Google Calendar title"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none sm:col-span-2"
                      />
                      <input
                        type="text"
                        value={block.calendarStartIso}
                        onChange={(e) =>
                          updateBlock(index, { ...block, calendarStartIso: e.target.value })
                        }
                        placeholder="Start ISO (2026-12-14T18:00:00+01:00)"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 font-mono text-[11px] text-white outline-none"
                      />
                      <input
                        type="text"
                        value={block.calendarEndIso}
                        onChange={(e) =>
                          updateBlock(index, { ...block, calendarEndIso: e.target.value })
                        }
                        placeholder="End ISO (2026-12-14T19:30:00+01:00)"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 font-mono text-[11px] text-white outline-none"
                      />
                    </div>
                  )}

                  {block.type === 'quote' && (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={block.text}
                        onChange={(e) => updateBlock(index, { ...block, text: e.target.value })}
                        placeholder="Quote text..."
                        className="w-full rounded-lg border border-white/12 bg-[#12121B] p-2.5 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={block.author}
                        onChange={(e) => updateBlock(index, { ...block, author: e.target.value })}
                        placeholder="Author"
                        className="min-h-[38px] w-full rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                    </div>
                  )}

                  {block.type === 'signature' && (
                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        value={block.signoff}
                        onChange={(e) => updateBlock(index, { ...block, signoff: e.target.value })}
                        placeholder="Sign-off"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={block.name}
                        onChange={(e) => updateBlock(index, { ...block, name: e.target.value })}
                        placeholder="Sender name"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={block.title}
                        onChange={(e) => updateBlock(index, { ...block, title: e.target.value })}
                        placeholder="Title / org"
                        className="min-h-[38px] rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Add Block Palette */}
            <div className="border-t border-white/10 pt-3">
              <p className="text-[11px] font-medium text-white/55">Add block:</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {BLOCK_TYPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => setBlocks((prev) => [...prev, createEmptyBlock(opt.type)])}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/12 bg-[#0A0A0F] px-2.5 text-xs font-medium text-white/80 hover:border-[#8B5CF6] hover:text-white"
                  >
                    <Plus className="h-3 w-3 text-[#A78BFA]" aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Live Sandboxed Preview, Checklist & Send Test */}
        <div className="space-y-5 xl:col-span-5">
          <div className="space-y-5 xl:sticky xl:top-20">
            {/* Live Preview Container */}
            <section className="rounded-2xl border border-white/12 bg-[#12121B] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">Live preview</h3>
                  <p className="font-mono text-[11px] text-white/50 tabular-nums">
                    HTML {sizeKb} KB / {maxKb} KB
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('desktop')}
                    aria-label="Desktop preview"
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold ${
                      previewDevice === 'desktop'
                        ? 'bg-[#5B21B6] text-white'
                        : 'border border-white/12 bg-[#0A0A0F] text-white/65'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Desktop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('mobile')}
                    aria-label="Mobile preview"
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold ${
                      previewDevice === 'mobile'
                        ? 'bg-[#5B21B6] text-white'
                        : 'border border-white/12 bg-[#0A0A0F] text-white/65'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mobile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDarkMode((v) => !v)}
                    aria-label="Toggle dark mode preview"
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/12 bg-[#0A0A0F] px-2.5 text-xs font-semibold text-white/80 hover:border-[#8B5CF6]"
                  >
                    {previewDarkMode ? (
                      <>
                        <Sun className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                        <span>Light</span>
                      </>
                    ) : (
                      <>
                        <Moon className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                        <span>Dark</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex justify-center rounded-xl border border-white/10 bg-[#0A0A0F] p-2">
                <iframe
                  title="Email template live preview"
                  sandbox=""
                  srcDoc={renderedPreview.html}
                  style={{ width: previewDevice === 'mobile' ? '375px' : '100%' }}
                  className="h-[460px] rounded-lg bg-white transition-all"
                />
              </div>
            </section>

            {/* Pre-enable Checklist */}
            <section className="rounded-2xl border border-white/12 bg-[#12121B] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white/60">
                Pre-enable checklist
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                {[
                  {
                    ok: checklist.subjectOk,
                    label: `Subject under 60 chars (${checklist.subjectLength}/59)`,
                  },
                  { ok: checklist.unsubscribeOk, label: 'Unsubscribe link present in footer' },
                  { ok: checklist.linksValid, label: 'All CTA & profile links valid' },
                  { ok: checklist.imagesOk, label: 'Images use https:// + alt text (no base64)' },
                  { ok: checklist.noUnknownTags, label: 'No unresolved {{merge}} tags' },
                  {
                    ok: checklist.sizeOk,
                    label: `Total HTML size under 90KB (${sizeKb} KB)`,
                  },
                ].map((row) => (
                  <li key={row.label} className="flex items-center gap-2">
                    {row.ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                    )}
                    <span className={row.ok ? 'text-white/85' : 'text-amber-200'}>{row.label}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Send Test to Me */}
            <section className="rounded-2xl border border-white/12 bg-[#12121B] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white/60">
                Send test email
              </h3>
              <p className="mt-1 text-xs text-white/55">
                Renders live HTML & dispatches via server Gmail SMTP.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="email"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  placeholder="your-email@gmail.com"
                  className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
                />
                <button
                  type="button"
                  disabled={sendingTest || !gmailConnected || !testRecipient.trim()}
                  onClick={() => void handleSendTest()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-45"
                >
                  {sendingTest ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{sendingTest ? 'Sending...' : 'Send test to me'}</span>
                </button>
              </div>
              {!gmailConnected && (
                <p className="mt-2 text-[11px] text-amber-300">
                  Set server environment variables GMAIL_USER and GMAIL_APP_PASSWORD to send tests.
                </p>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
