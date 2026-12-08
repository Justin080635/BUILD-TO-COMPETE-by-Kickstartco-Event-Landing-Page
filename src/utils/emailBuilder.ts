export type EmailBlockType =
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'button'
  | 'callout'
  | 'divider'
  | 'image'
  | 'speaker'
  | 'ticket'
  | 'date'
  | 'quote'
  | 'signature';

export type EmailBlock =
  | { id: string; type: 'heading'; level: 'h1' | 'h2'; text: string }
  | { id: string; type: 'paragraph'; text: string }
  | { id: string; type: 'list'; items: string[] }
  | { id: string; type: 'button'; label: string; url: string; variant: 'primary' | 'secondary' }
  | { id: string; type: 'callout'; title: string; text: string; tone: 'purple' | 'dark' }
  | { id: string; type: 'divider'; style: 'purple' | 'subtle' }
  | { id: string; type: 'image'; url: string; alt: string; caption: string }
  | {
      id: string;
      type: 'speaker';
      name: string;
      role: string;
      topic: string;
      avatarUrl: string;
      avatarAlt: string;
      profileUrl: string;
    }
  | { id: string; type: 'ticket'; heading: string; buttonLabel: string }
  | {
      id: string;
      type: 'date';
      label: string;
      time: string;
      calendarTitle: string;
      calendarStartIso: string;
      calendarEndIso: string;
      calendarDetails: string;
    }
  | { id: string; type: 'quote'; text: string; author: string }
  | { id: string; type: 'signature'; signoff: string; name: string; title: string };

export type EmailTemplatePresetId =
  | 'standard'
  | 'ticket_confirmation'
  | 'day_reminder'
  | 'speaker_spotlight'
  | 'recap_resources';

export const ALLOWED_MERGE_TAGS = [
  'firstName',
  'ticketNumber',
  'ticketLink',
  'whatsappLink',
  'eventDate',
  'unsubscribeLink',
] as const;

export type AllowedMergeTag = (typeof ALLOWED_MERGE_TAGS)[number];

export interface MergeTagValues {
  firstName: string;
  ticketNumber: string;
  ticketLink: string;
  whatsappLink: string;
  eventDate: string;
  unsubscribeLink: string;
}

export interface EmailChecklistResult {
  subjectOk: boolean;
  subjectLength: number;
  unsubscribeOk: boolean;
  linksValid: boolean;
  invalidLinks: string[];
  imagesOk: boolean;
  imageIssues: string[];
  noUnknownTags: boolean;
  unknownTags: string[];
  sizeOk: boolean;
  htmlBytes: number;
  allPassed: boolean;
}

export const EMAIL_HTML_MAX_BYTES = 90 * 1024;
export const EMAIL_IMAGE_MAX_BYTES = 100 * 1024;

export const EMAIL_PRESET_META: Record<
  EmailTemplatePresetId,
  { label: string; summary: string }
> = {
  standard: {
    label: 'Standard',
    summary: 'Heading, body, CTA button, and sign-off',
  },
  ticket_confirmation: {
    label: 'Ticket confirmation',
    summary: 'Black perforated pass card, ticket number, date, and WhatsApp CTA',
  },
  day_reminder: {
    label: 'Day reminder',
    summary: 'Date & Google Calendar card, session reminder, and join button',
  },
  speaker_spotlight: {
    label: 'Speaker spotlight',
    summary: 'Speaker card, session focus quote, and seat/join link',
  },
  recap_resources: {
    label: 'Recap and resources',
    summary: 'Key takeaways list, callout resource box, and link button',
  },
};

export function createBlockId(): string {
  return `blk_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36).slice(-4)}`;
}

export function createEmptyBlock(type: EmailBlockType): EmailBlock {
  const id = createBlockId();
  switch (type) {
    case 'heading':
      return { id, type: 'heading', level: 'h1', text: '' };
    case 'paragraph':
      return { id, type: 'paragraph', text: '' };
    case 'list':
      return { id, type: 'list', items: ['', ''] };
    case 'button':
      return { id, type: 'button', label: 'View my ticket', url: '{{ticketLink}}', variant: 'primary' };
    case 'callout':
      return { id, type: 'callout', title: '', text: '', tone: 'purple' };
    case 'divider':
      return { id, type: 'divider', style: 'purple' };
    case 'image':
      return { id, type: 'image', url: '', alt: '', caption: '' };
    case 'speaker':
      return {
        id,
        type: 'speaker',
        name: '',
        role: '',
        topic: '',
        avatarUrl: '',
        avatarAlt: '',
        profileUrl: '',
      };
    case 'ticket':
      return { id, type: 'ticket', heading: 'Your Attendee Pass', buttonLabel: 'View my ticket' };
    case 'date':
      return {
        id,
        type: 'date',
        label: '{{eventDate}}',
        time: '6:00 PM WAT Daily',
        calendarTitle: 'BUILD TO COMPETE — Kickstartco',
        calendarStartIso: '2026-12-14T18:00:00+01:00',
        calendarEndIso: '2026-12-14T19:30:00+01:00',
        calendarDetails: 'Free virtual conference by Kickstartco.',
      };
    case 'quote':
      return { id, type: 'quote', text: '', author: '' };
    case 'signature':
      return { id, type: 'signature', signoff: 'See you inside,', name: 'Justin Obu', title: 'Kickstartco' };
  }
}

/**
 * Structural layout presets with minimal placeholders (no pre-written marketing copy).
 */
export function createBlocksFromPreset(preset: EmailTemplatePresetId): EmailBlock[] {
  switch (preset) {
    case 'standard':
      return [
        { id: createBlockId(), type: 'heading', level: 'h1', text: 'Hi {{firstName}},' },
        { id: createBlockId(), type: 'paragraph', text: '' },
        { id: createBlockId(), type: 'button', label: 'View my ticket', url: '{{ticketLink}}', variant: 'primary' },
        { id: createBlockId(), type: 'signature', signoff: 'Best,', name: 'Kickstartco Team', title: 'BUILD TO COMPETE' },
      ];
    case 'ticket_confirmation':
      return [
        { id: createBlockId(), type: 'heading', level: 'h1', text: 'Hi {{firstName}},' },
        { id: createBlockId(), type: 'paragraph', text: '' },
        { id: createBlockId(), type: 'ticket', heading: 'Your Attendee Pass', buttonLabel: 'View my ticket' },
        {
          id: createBlockId(),
          type: 'date',
          label: '{{eventDate}}',
          time: '6:00 PM WAT Daily',
          calendarTitle: 'BUILD TO COMPETE — Day 1',
          calendarStartIso: '2026-12-14T18:00:00+01:00',
          calendarEndIso: '2026-12-14T19:30:00+01:00',
          calendarDetails: 'Free 3-day virtual conference by Kickstartco. Ticket: {{ticketNumber}}',
        },
        { id: createBlockId(), type: 'button', label: 'Join WhatsApp community', url: '{{whatsappLink}}', variant: 'secondary' },
        { id: createBlockId(), type: 'signature', signoff: 'See you inside,', name: 'Kickstartco Team', title: 'BUILD TO COMPETE' },
      ];
    case 'day_reminder':
      return [
        { id: createBlockId(), type: 'heading', level: 'h1', text: 'Hi {{firstName}},' },
        {
          id: createBlockId(),
          type: 'date',
          label: '{{eventDate}}',
          time: '6:00 PM WAT Daily',
          calendarTitle: 'BUILD TO COMPETE Live Session',
          calendarStartIso: '2026-12-14T18:00:00+01:00',
          calendarEndIso: '2026-12-14T19:30:00+01:00',
          calendarDetails: 'Ticket: {{ticketNumber}}',
        },
        { id: createBlockId(), type: 'paragraph', text: '' },
        { id: createBlockId(), type: 'callout', title: 'Session note', text: '', tone: 'purple' },
        { id: createBlockId(), type: 'button', label: 'Open my pass', url: '{{ticketLink}}', variant: 'primary' },
        { id: createBlockId(), type: 'signature', signoff: 'Best,', name: 'Kickstartco Team', title: 'BUILD TO COMPETE' },
      ];
    case 'speaker_spotlight':
      return [
        { id: createBlockId(), type: 'heading', level: 'h1', text: 'Hi {{firstName}},' },
        {
          id: createBlockId(),
          type: 'speaker',
          name: '',
          role: '',
          topic: '',
          avatarUrl: '',
          avatarAlt: '',
          profileUrl: '',
        },
        { id: createBlockId(), type: 'paragraph', text: '' },
        { id: createBlockId(), type: 'quote', text: '', author: '' },
        { id: createBlockId(), type: 'button', label: 'View my ticket', url: '{{ticketLink}}', variant: 'primary' },
        { id: createBlockId(), type: 'signature', signoff: 'Best,', name: 'Kickstartco Team', title: 'BUILD TO COMPETE' },
      ];
    case 'recap_resources':
      return [
        { id: createBlockId(), type: 'heading', level: 'h1', text: 'Hi {{firstName}},' },
        { id: createBlockId(), type: 'paragraph', text: '' },
        { id: createBlockId(), type: 'list', items: ['', '', ''] },
        { id: createBlockId(), type: 'callout', title: 'Worksheet & replay links', text: '', tone: 'dark' },
        { id: createBlockId(), type: 'button', label: 'Join WhatsApp community', url: '{{whatsappLink}}', variant: 'primary' },
        { id: createBlockId(), type: 'signature', signoff: 'Keep building,', name: 'Kickstartco Team', title: 'BUILD TO COMPETE' },
      ];
  }
}

export function splitDraftTextToBlocks(rawDraft: string): EmailBlock[] {
  const normalized = rawDraft.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const chunks = normalized.split(/\n\s*\n+/).map((c) => c.trim()).filter(Boolean);
  const blocks: EmailBlock[] = [];

  for (const chunk of chunks) {
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);

    if (lines.length === 1 && /^#{1,2}\s+/.test(lines[0])) {
      const level = lines[0].startsWith('## ') ? 'h2' : 'h1';
      blocks.push({
        id: createBlockId(),
        type: 'heading',
        level,
        text: lines[0].replace(/^#{1,2}\s+/, '').trim(),
      });
      continue;
    }

    if (lines.length === 1 && /^---+$/.test(lines[0])) {
      blocks.push({ id: createBlockId(), type: 'divider', style: 'purple' });
      continue;
    }

    if (lines.length === 1 && /^>\s+/.test(lines[0])) {
      blocks.push({
        id: createBlockId(),
        type: 'quote',
        text: lines[0].replace(/^>\s+/, '').trim(),
        author: '',
      });
      continue;
    }

    const mdLinkMatch =
      lines.length === 1
        ? lines[0].match(/^\[([^\]]+)\]\(((?:https?:\/\/|mailto:|\{\{[a-zA-Z0-9_]+\}\})[^)]*)\)$/)
        : null;
    if (mdLinkMatch) {
      blocks.push({
        id: createBlockId(),
        type: 'button',
        label: mdLinkMatch[1].trim(),
        url: mdLinkMatch[2].trim(),
        variant: 'primary',
      });
      continue;
    }

    const isBulletList =
      lines.length > 0 && lines.every((l) => /^([-*•]|\d+[.)])\s+/.test(l));
    if (isBulletList) {
      blocks.push({
        id: createBlockId(),
        type: 'list',
        items: lines.map((l) => l.replace(/^([-*•]|\d+[.)])\s+/, '').trim()),
      });
      continue;
    }

    blocks.push({
      id: createBlockId(),
      type: 'paragraph',
      text: lines.join(' '),
    });
  }

  return blocks;
}

export function findUnknownMergeTagsInString(input: string): string[] {
  const matches = input.match(/\{\{\s*([^}]+?)\s*\}\}/g) ?? [];
  const unknown: string[] = [];
  const allowed = new Set<string>(ALLOWED_MERGE_TAGS);
  for (const token of matches) {
    const inner = token.slice(2, -2).trim();
    if (!allowed.has(inner) && !unknown.includes(token)) {
      unknown.push(token);
    }
  }
  return unknown;
}

export function findUnknownMergeTags(params: {
  subject: string;
  preheader: string;
  blocks: EmailBlock[];
}): string[] {
  const found = new Set<string>();
  for (const tag of findUnknownMergeTagsInString(params.subject)) found.add(tag);
  for (const tag of findUnknownMergeTagsInString(params.preheader)) found.add(tag);

  for (const block of params.blocks) {
    const strings: string[] = [];
    switch (block.type) {
      case 'heading':
      case 'paragraph':
        strings.push(block.text);
        break;
      case 'list':
        strings.push(...block.items);
        break;
      case 'button':
        strings.push(block.label, block.url);
        break;
      case 'callout':
        strings.push(block.title, block.text);
        break;
      case 'image':
        strings.push(block.url, block.alt, block.caption);
        break;
      case 'speaker':
        strings.push(block.name, block.role, block.topic, block.avatarUrl, block.avatarAlt, block.profileUrl);
        break;
      case 'ticket':
        strings.push(block.heading, block.buttonLabel);
        break;
      case 'date':
        strings.push(block.label, block.time, block.calendarTitle, block.calendarDetails);
        break;
      case 'quote':
        strings.push(block.text, block.author);
        break;
      case 'signature':
        strings.push(block.signoff, block.name, block.title);
        break;
      case 'divider':
        break;
    }
    for (const str of strings) {
      for (const tag of findUnknownMergeTagsInString(str)) found.add(tag);
    }
  }

  return Array.from(found);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function interpolateMergeTags(
  input: string,
  values: MergeTagValues,
  escapeValues = false
): string {
  const map: Record<AllowedMergeTag, string> = {
    firstName: values.firstName,
    ticketNumber: values.ticketNumber,
    ticketLink: values.ticketLink,
    whatsappLink: values.whatsappLink,
    eventDate: values.eventDate,
    unsubscribeLink: values.unsubscribeLink,
  };

  return input.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (raw, key: string) => {
    if (key in map) {
      const val = map[key as AllowedMergeTag];
      return escapeValues ? escapeHtml(val) : val;
    }
    return raw;
  });
}

function isAllowedEmailHref(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^\{\{(ticketLink|whatsappLink|unsubscribeLink)\}\}$/.test(trimmed)) return true;
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) return true;
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(trimmed)) return true;
  return false;
}

function isAllowedHttpsImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.toLowerCase().startsWith('data:')) return false;
  return /^https:\/\/[^\s]+$/i.test(trimmed);
}

function formatGoogleCalendarDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildGoogleCalendarUrl(params: {
  title: string;
  startIso: string;
  endIso: string;
  details: string;
}): string {
  const start = formatGoogleCalendarDate(params.startIso);
  const end = formatGoogleCalendarDate(params.endIso);
  const base = 'https://calendar.google.com/calendar/render';
  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: params.title.trim() || 'BUILD TO COMPETE — Kickstartco',
    details: params.details.trim() || 'Free virtual business conference by Kickstartco.',
    location: 'Virtual (Live Online)',
  });
  if (start && end) {
    query.set('dates', `${start}/${end}`);
  }
  return `${base}?${query.toString()}`;
}

export interface RenderEmailDocumentInput {
  subject: string;
  preheader: string;
  blocks: EmailBlock[];
  senderName: string;
  eventDateLabel: string;
  values?: MergeTagValues;
  previewDarkMode?: boolean;
}

export interface RenderedEmailDocument {
  subject: string;
  html: string;
  text: string;
  htmlBytes: number;
}

const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

function renderButtonTable(params: {
  label: string;
  href: string;
  variant: 'primary' | 'secondary';
}): string {
  const bg = params.variant === 'primary' ? '#7C3AED' : '#0A0A0F';
  const border = params.variant === 'primary' ? '#6D28D9' : '#DDD6FE';
  const safeHref = escapeHtml(params.href);
  const safeLabel = escapeHtml(params.label || 'Open link');

  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;">
  <tr>
    <td align="left">
      <!--[if mso]>
      <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${safeHref}" style="height:46px;v-text-anchor:middle;width:230px;" arcsize="22%" strokecolor="${border}" fillcolor="${bg}">
        <w:anchorlock/>
        <center style="color:#FFFFFF;font-family:Arial,sans-serif;font-size:14px;font-weight:bold;">${safeLabel}</center>
      </v:roundrect>
      <![endif]-->
      <!--[if !mso]><!-- -->
      <a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:${bg};border:1px solid ${border};border-radius:12px;color:#FFFFFF;font-family:${FONT_STACK};font-size:14px;font-weight:700;line-height:1.2;padding:14px 24px;text-decoration:none;">
        ${safeLabel}
      </a>
      <!--<![endif]-->
    </td>
  </tr>
</table>`.trim();
}

export function renderEmailDocument(input: RenderEmailDocumentInput): RenderedEmailDocument {
  const values: MergeTagValues = input.values ?? {
    firstName: '{{firstName}}',
    ticketNumber: '{{ticketNumber}}',
    ticketLink: '{{ticketLink}}',
    whatsappLink: '{{whatsappLink}}',
    eventDate: '{{eventDate}}',
    unsubscribeLink: '{{unsubscribeLink}}',
  };

  const interpolateHtml = (str: string) =>
    escapeHtml(interpolateMergeTags(str, values, false)).replace(/\n/g, '<br />');
  const interpolateRaw = (str: string) => interpolateMergeTags(str, values, false);

  const renderedSubject = interpolateRaw(input.subject || 'BUILD TO COMPETE');
  const renderedPreheader = interpolateRaw(
    input.preheader || "Don't just start a business. Build one that can compete."
  );
  const renderedEventDate = interpolateRaw(values.eventDate || input.eventDateLabel);

  const blockHtmlParts: string[] = [];
  const textParts: string[] = [];

  for (const block of input.blocks) {
    switch (block.type) {
      case 'heading': {
        if (!block.text.trim()) break;
        const size = block.level === 'h1' ? '24px' : '18px';
        const lineHeight = block.level === 'h1' ? '1.25' : '1.35';
        const marginBottom = block.level === 'h1' ? '14px' : '10px';
        blockHtmlParts.push(
          `<h${block.level === 'h1' ? '1' : '2'} class="btc-heading" style="margin:0 0 ${marginBottom} 0;font-family:${FONT_STACK};font-size:${size};font-weight:800;line-height:${lineHeight};letter-spacing:-0.02em;color:#0A0A0F;">${interpolateHtml(
            block.text
          )}</h${block.level === 'h1' ? '1' : '2'}>`
        );
        textParts.push(interpolateRaw(block.text).toUpperCase());
        break;
      }

      case 'paragraph': {
        if (!block.text.trim()) break;
        blockHtmlParts.push(
          `<p class="btc-text" style="margin:0 0 16px 0;font-family:${FONT_STACK};font-size:15px;line-height:1.65;color:#1F2937;">${interpolateHtml(
            block.text
          )}</p>`
        );
        textParts.push(interpolateRaw(block.text));
        break;
      }

      case 'list': {
        const cleanItems = block.items.map((i) => i.trim()).filter(Boolean);
        if (cleanItems.length === 0) break;
        const liHtml = cleanItems
          .map(
            (item) =>
              `<li style="margin:0 0 8px 0;font-family:${FONT_STACK};font-size:15px;line-height:1.6;color:#1F2937;">${interpolateHtml(
                item
              )}</li>`
          )
          .join('');
        blockHtmlParts.push(
          `<ul class="btc-text" style="margin:0 0 18px 0;padding-left:20px;">${liHtml}</ul>`
        );
        textParts.push(cleanItems.map((i) => `- ${interpolateRaw(i)}`).join('\n'));
        break;
      }

      case 'button': {
        const resolvedUrl = interpolateRaw(block.url);
        const resolvedLabel = interpolateRaw(block.label);
        if (!resolvedLabel.trim() || !resolvedUrl.trim()) break;
        blockHtmlParts.push(
          renderButtonTable({
            label: resolvedLabel,
            href: resolvedUrl,
            variant: block.variant,
          })
        );
        textParts.push(`${resolvedLabel}: ${resolvedUrl}`);
        break;
      }

      case 'callout': {
        if (!block.title.trim() && !block.text.trim()) break;
        const isDark = block.tone === 'dark';
        const bg = isDark ? '#0A0A0F' : '#F5F3FF';
        const border = isDark ? '#5B21B6' : '#DDD6FE';
        const titleColor = isDark ? '#DDD6FE' : '#5B21B6';
        const bodyColor = isDark ? '#E5E7EB' : '#1F2937';
        blockHtmlParts.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0;background-color:${bg};border:1px solid ${border};border-radius:16px;">
  <tr>
    <td style="padding:18px 20px;">
      ${
        block.title.trim()
          ? `<p style="margin:0 0 6px 0;font-family:${FONT_STACK};font-size:13px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:${titleColor};">${interpolateHtml(
              block.title
            )}</p>`
          : ''
      }
      ${
        block.text.trim()
          ? `<p style="margin:0;font-family:${FONT_STACK};font-size:14px;line-height:1.6;color:${bodyColor};">${interpolateHtml(
              block.text
            )}</p>`
          : ''
      }
    </td>
  </tr>
</table>`.trim());
        textParts.push(
          [interpolateRaw(block.title), interpolateRaw(block.text)].filter(Boolean).join('\n')
        );
        break;
      }

      case 'divider': {
        const color = block.style === 'purple' ? '#DDD6FE' : '#E5E7EB';
        blockHtmlParts.push(
          `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;"><tr><td style="border-top:1px solid ${color};font-size:1px;line-height:1px;">&nbsp;</td></tr></table>`
        );
        textParts.push('---');
        break;
      }

      case 'image': {
        if (!block.url.trim()) break;
        const safeUrl = escapeHtml(interpolateRaw(block.url));
        const safeAlt = escapeHtml(interpolateRaw(block.alt || 'Event visual'));
        blockHtmlParts.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0;">
  <tr>
    <td>
      <img src="${safeUrl}" alt="${safeAlt}" width="544" style="display:block;width:100%;max-width:544px;height:auto;border:0;border-radius:14px;" />
      ${
        block.caption.trim()
          ? `<p style="margin:8px 0 0 0;font-family:${FONT_STACK};font-size:12px;line-height:1.5;color:#6B7280;">${interpolateHtml(
              block.caption
            )}</p>`
          : ''
      }
    </td>
  </tr>
</table>`.trim());
        if (block.caption.trim()) textParts.push(`[Image: ${interpolateRaw(block.caption)}]`);
        break;
      }

      case 'speaker': {
        if (!block.name.trim() && !block.topic.trim()) break;
        const avatarCell = block.avatarUrl.trim()
          ? `<td width="64" valign="top" style="padding-right:14px;"><img src="${escapeHtml(
              interpolateRaw(block.avatarUrl)
            )}" alt="${escapeHtml(
              interpolateRaw(block.avatarAlt || block.name)
            )}" width="56" height="56" style="display:block;width:56px;height:56px;border-radius:14px;object-fit:cover;border:1px solid #DDD6FE;" /></td>`
          : '';
        const profileLink = block.profileUrl.trim()
          ? `<p style="margin:8px 0 0 0;"><a href="${escapeHtml(
              interpolateRaw(block.profileUrl)
            )}" style="font-family:${FONT_STACK};font-size:13px;font-weight:700;color:#7C3AED;text-decoration:none;">View speaker profile &rarr;</a></p>`
          : '';
        blockHtmlParts.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0;background-color:#F5F3FF;border:1px solid #DDD6FE;border-radius:16px;">
  <tr>
    <td style="padding:18px 20px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          ${avatarCell}
          <td valign="top">
            <p style="margin:0;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#5B21B6;">Featured Speaker</p>
            <p style="margin:3px 0 0 0;font-family:${FONT_STACK};font-size:17px;font-weight:800;color:#0A0A0F;">${interpolateHtml(
              block.name || 'Speaker'
            )}</p>
            ${
              block.role.trim()
                ? `<p style="margin:2px 0 0 0;font-family:${FONT_STACK};font-size:13px;color:#4B5563;">${interpolateHtml(
                    block.role
                  )}</p>`
                : ''
            }
            ${
              block.topic.trim()
                ? `<p style="margin:8px 0 0 0;font-family:${FONT_STACK};font-size:14px;line-height:1.5;color:#1F2937;">${interpolateHtml(
                    block.topic
                  )}</p>`
                : ''
            }
            ${profileLink}
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`.trim());
        textParts.push(
          [
            `Speaker: ${interpolateRaw(block.name)} (${interpolateRaw(block.role)})`,
            interpolateRaw(block.topic),
            block.profileUrl ? interpolateRaw(block.profileUrl) : '',
          ]
            .filter(Boolean)
            .join('\n')
        );
        break;
      }

      case 'ticket': {
        const safeTicketHref = escapeHtml(values.ticketLink);
        const btnLabel = escapeHtml(interpolateRaw(block.buttonLabel || 'View my ticket'));
        blockHtmlParts.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0;background-color:#0A0A0F;border:1px solid #5B21B6;border-radius:20px;">
  <tr>
    <td style="padding:22px 24px 16px 24px;">
      <p style="margin:0;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#A78BFA;">${interpolateHtml(
        block.heading || 'Your Attendee Pass'
      )}</p>
      <p style="margin:6px 0 0 0;font-family:${FONT_STACK};font-size:16px;font-weight:700;color:#FFFFFF;">${escapeHtml(
        values.firstName
      )}</p>
      <p style="margin:10px 0 0 0;font-family:'Courier New',Courier,monospace;font-size:26px;font-weight:800;letter-spacing:0.06em;color:#DDD6FE;">${escapeHtml(
        values.ticketNumber
      )}</p>
    </td>
  </tr>
  <tr>
    <td style="padding:0 24px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td style="border-top:2px dashed #5B21B6;font-size:1px;line-height:1px;">&nbsp;</td>
        </tr>
      </table>
    </td>
  </tr>
  <tr>
    <td style="padding:16px 24px 22px 24px;">
      <p style="margin:0 0 14px 0;font-family:${FONT_STACK};font-size:13px;color:#DDD6FE;">${escapeHtml(
        renderedEventDate
      )}</p>
      <a href="${safeTicketHref}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#7C3AED;border:1px solid #8B5CF6;border-radius:10px;color:#FFFFFF;font-family:${FONT_STACK};font-size:13px;font-weight:700;padding:11px 18px;text-decoration:none;">
        ${btnLabel}
      </a>
    </td>
  </tr>
</table>`.trim());
        textParts.push(
          `PASS: ${values.firstName} · ${values.ticketNumber} (${renderedEventDate}) -> ${values.ticketLink}`
        );
        break;
      }

      case 'date': {
        const gcalUrl = buildGoogleCalendarUrl({
          title: interpolateRaw(block.calendarTitle),
          startIso: block.calendarStartIso,
          endIso: block.calendarEndIso,
          details: interpolateRaw(block.calendarDetails),
        });
        blockHtmlParts.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0;background-color:#F5F3FF;border:1px solid #DDD6FE;border-radius:16px;">
  <tr>
    <td style="padding:16px 20px;">
      <p style="margin:0;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#5B21B6;">Save the Date</p>
      <p style="margin:4px 0 0 0;font-family:${FONT_STACK};font-size:16px;font-weight:800;color:#0A0A0F;">${interpolateHtml(
        block.label || '{{eventDate}}'
      )}</p>
      <p style="margin:2px 0 10px 0;font-family:${FONT_STACK};font-size:13px;color:#4B5563;">${interpolateHtml(
        block.time
      )}</p>
      <a href="${escapeHtml(
        gcalUrl
      )}" target="_blank" rel="noopener noreferrer" style="font-family:${FONT_STACK};font-size:13px;font-weight:700;color:#7C3AED;text-decoration:underline;">Add to Google Calendar &rarr;</a>
    </td>
  </tr>
</table>`.trim());
        textParts.push(
          `DATE: ${interpolateRaw(block.label)} · ${interpolateRaw(block.time)}\nAdd to Google Calendar: ${gcalUrl}`
        );
        break;
      }

      case 'quote': {
        if (!block.text.trim()) break;
        blockHtmlParts.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0;border-left:4px solid #7C3AED;">
  <tr>
    <td style="padding:4px 0 4px 16px;">
      <p class="btc-text" style="margin:0;font-family:${FONT_STACK};font-size:16px;font-style:italic;line-height:1.6;color:#111827;">&ldquo;${interpolateHtml(
        block.text
      )}&rdquo;</p>
      ${
        block.author.trim()
          ? `<p style="margin:6px 0 0 0;font-family:${FONT_STACK};font-size:12px;font-weight:700;color:#5B21B6;">&mdash; ${interpolateHtml(
              block.author
            )}</p>`
          : ''
      }
    </td>
  </tr>
</table>`.trim());
        textParts.push(`"${interpolateRaw(block.text)}"${block.author ? ` — ${interpolateRaw(block.author)}` : ''}`);
        break;
      }

      case 'signature': {
        if (!block.signoff.trim() && !block.name.trim()) break;
        blockHtmlParts.push(`
<div style="margin:22px 0 4px 0;">
  ${
    block.signoff.trim()
      ? `<p class="btc-text" style="margin:0 0 4px 0;font-family:${FONT_STACK};font-size:14px;color:#4B5563;">${interpolateHtml(
          block.signoff
        )}</p>`
      : ''
  }
  ${
    block.name.trim()
      ? `<p class="btc-heading" style="margin:0;font-family:${FONT_STACK};font-size:15px;font-weight:800;color:#0A0A0F;">${interpolateHtml(
          block.name
        )}</p>`
      : ''
  }
  ${
    block.title.trim()
      ? `<p style="margin:2px 0 0 0;font-family:${FONT_STACK};font-size:13px;color:#6B7280;">${interpolateHtml(
          block.title
        )}</p>`
      : ''
  }
</div>`.trim());
        textParts.push(
          [interpolateRaw(block.signoff), interpolateRaw(block.name), interpolateRaw(block.title)]
            .filter(Boolean)
            .join('\n')
        );
        break;
      }
    }
  }

  const bodyContentHtml =
    blockHtmlParts.length > 0
      ? blockHtmlParts.join('\n')
      : `<p class="btc-text" style="margin:0;font-family:${FONT_STACK};font-size:15px;line-height:1.65;color:#6B7280;">Start adding blocks or paste your draft to compose this email.</p>`;

  const safeSender = escapeHtml(input.senderName.trim() || 'Kickstartco');
  const safeUnsubHref = escapeHtml(values.unsubscribeLink);
  const darkPreviewOverride = input.previewDarkMode
    ? `
      body, .btc-outer { background-color: #07070B !important; }
      .btc-card { background-color: #12121B !important; border-color: #2E2B42 !important; }
      .btc-heading { color: #FFFFFF !important; }
      .btc-text { color: #E5E7EB !important; }
    `
    : '';

  const html = `<!DOCTYPE html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${escapeHtml(renderedSubject)}</title>
  <style type="text/css">
    @media only screen and (max-width: 620px) {
      .btc-container { width: 100% !important; }
      .btc-card-td { padding: 24px 20px !important; }
    }
    @media (prefers-color-scheme: dark) {
      body, .btc-outer { background-color: #0A0A0F !important; }
      .btc-card { background-color: #141420 !important; border-color: #2D2A40 !important; }
      .btc-heading { color: #FFFFFF !important; }
      .btc-text { color: #E5E7EB !important; }
    }
    [data-ogsc] .btc-outer { background-color: #0A0A0F !important; }
    [data-ogsc] .btc-card { background-color: #141420 !important; }
    [data-ogsc] .btc-heading { color: #FFFFFF !important; }
    [data-ogsc] .btc-text { color: #E5E7EB !important; }
    ${darkPreviewOverride}
  </style>
</head>
<body class="btc-outer" style="margin:0;padding:0;background-color:#F5F3FF;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px;">
    ${escapeHtml(renderedPreheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
  </div>
  <table role="presentation" class="btc-outer" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F5F3FF;">
    <tr>
      <td align="center" style="padding:16px 12px 32px 12px;">
        <table role="presentation" class="btc-container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
          <!-- Black Header Band with Soft Purple Accent -->
          <tr>
            <td style="background-color:#0A0A0F;background-image:radial-gradient(circle at 50% 0%, rgba(124,58,237,0.34), rgba(10,10,15,0.98) 72%);border-radius:24px 24px 0 0;padding:30px 28px 46px 28px;text-align:center;">
              <p style="margin:0;font-family:${FONT_STACK};font-size:20px;font-weight:900;letter-spacing:0.12em;color:#FFFFFF;">BUILD TO COMPETE</p>
              <p style="margin:6px 0 14px 0;font-family:${FONT_STACK};font-size:12px;font-weight:600;letter-spacing:0.16em;text-transform:uppercase;color:#DDD6FE;">Kickstartco</p>
              <table role="presentation" width="56" cellpadding="0" cellspacing="0" border="0" align="center">
                <tr><td style="border-top:2px solid #8B5CF6;font-size:1px;line-height:1px;">&nbsp;</td></tr>
              </table>
            </td>
          </tr>

          <!-- 24px Overlapping White Card -->
          <tr>
            <td style="padding:0;margin-top:-24px;">
              <div style="margin-top:-24px;">
                <table role="presentation" class="btc-card" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FFFFFF;border:1px solid #DDD6FE;border-radius:24px;box-shadow:0 12px 34px rgba(10,10,15,0.08);">
                  <tr>
                    <td class="btc-card-td" style="padding:32px 28px;">
                      ${bodyContentHtml}
                    </td>
                  </tr>
                </table>
              </div>
            </td>
          </tr>

          <!-- Spacer -->
          <tr><td style="height:16px;font-size:1px;line-height:1px;">&nbsp;</td></tr>

          <!-- Black Footer Card -->
          <tr>
            <td style="background-color:#0A0A0F;border:1px solid #2D2A40;border-radius:20px;padding:24px 28px;text-align:center;">
              <p style="margin:0;font-family:${FONT_STACK};font-size:13px;font-weight:700;color:#FFFFFF;">
                Don&apos;t just start a business. Build one that can compete.
              </p>
              <p style="margin:8px 0 0 0;font-family:${FONT_STACK};font-size:12px;color:#DDD6FE;">
                ${escapeHtml(renderedEventDate)} &middot; Hosted by ${safeSender}
              </p>
              <p style="margin:12px 0 0 0;font-family:${FONT_STACK};font-size:11px;line-height:1.5;color:#9CA3AF;">
                You&apos;re receiving this because you registered for BUILD TO COMPETE.
              </p>
              <p style="margin:8px 0 0 0;font-family:${FONT_STACK};font-size:11px;">
                <a href="${safeUnsubHref}" target="_blank" rel="noopener noreferrer" style="color:#DDD6FE;text-decoration:underline;">Unsubscribe</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const footerText = [
    '',
    '---',
    "Don't just start a business. Build one that can compete.",
    `${renderedEventDate} · Hosted by ${input.senderName.trim() || 'Kickstartco'}`,
    "You're receiving this because you registered for BUILD TO COMPETE.",
    `Unsubscribe: ${values.unsubscribeLink}`,
  ].join('\n');

  const text = `${renderedPreheader}\n\n${textParts.join('\n\n')}\n${footerText}`.trim();
  const htmlBytes = new TextEncoder().encode(html).length;

  return {
    subject: renderedSubject,
    html,
    text,
    htmlBytes,
  };
}

export function validateEmailChecklist(params: {
  subject: string;
  preheader: string;
  blocks: EmailBlock[];
  renderedHtml: string;
  htmlBytes: number;
}): EmailChecklistResult {
  const subjectLen = params.subject.trim().length;
  const subjectOk = subjectLen > 0 && subjectLen < 60;

  const unsubscribeOk =
    params.renderedHtml.includes('{{unsubscribeLink}}') ||
    params.renderedHtml.includes('/unsubscribe');

  const invalidLinks: string[] = [];
  const imageIssues: string[] = [];

  for (const block of params.blocks) {
    if (block.type === 'button') {
      if (!isAllowedEmailHref(block.url)) {
        invalidLinks.push(block.url || '(empty button link)');
      }
    } else if (block.type === 'speaker') {
      if (block.profileUrl.trim() && !isAllowedEmailHref(block.profileUrl)) {
        invalidLinks.push(block.profileUrl);
      }
      if (block.avatarUrl.trim()) {
        if (!isAllowedHttpsImageUrl(block.avatarUrl)) {
          imageIssues.push('Speaker avatar must be a hosted https:// URL (no base64/data URI).');
        }
        if (!block.avatarAlt.trim()) {
          imageIssues.push('Speaker avatar alt text is required.');
        }
      }
    } else if (block.type === 'image') {
      if (!block.url.trim()) {
        imageIssues.push('Image block is missing an https:// URL.');
      } else if (!isAllowedHttpsImageUrl(block.url)) {
        imageIssues.push('Image URL must be a hosted https:// URL (no base64/data URI).');
      }
      if (!block.alt.trim()) {
        imageIssues.push('Image alt text is required.');
      }
    }
  }

  const unknownTags = findUnknownMergeTags({
    subject: params.subject,
    preheader: params.preheader,
    blocks: params.blocks,
  });

  const linksValid = invalidLinks.length === 0;
  const imagesOk = imageIssues.length === 0;
  const noUnknownTags = unknownTags.length === 0;
  const sizeOk = params.htmlBytes > 0 && params.htmlBytes < EMAIL_HTML_MAX_BYTES;

  return {
    subjectOk,
    subjectLength: subjectLen,
    unsubscribeOk,
    linksValid,
    invalidLinks,
    imagesOk,
    imageIssues,
    noUnknownTags,
    unknownTags,
    sizeOk,
    htmlBytes: params.htmlBytes,
    allPassed: subjectOk && unsubscribeOk && linksValid && imagesOk && noUnknownTags && sizeOk,
  };
}
