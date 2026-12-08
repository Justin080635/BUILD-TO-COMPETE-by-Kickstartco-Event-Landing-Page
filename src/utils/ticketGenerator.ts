import QRCode from 'qrcode';

// Uppercase alphanumeric excluding look-alikes 0/O and 1/I
const TICKET_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const TICKET_NUMBER_REGEX = /^BTC-2026-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/;

const REFERRAL_STORAGE_KEY = 'btc_referred_by_v1';

export function generateCandidateTicketNumber(): string {
  const bytes = new Uint32Array(6);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += TICKET_ALPHABET[bytes[i] % TICKET_ALPHABET.length];
  }
  return `BTC-2026-${suffix}`;
}

export function isValidTicketNumber(value: string): boolean {
  return TICKET_NUMBER_REGEX.test(value.trim().toUpperCase());
}

export function extractFirstName(fullName: string): string {
  const firstToken = fullName.trim().split(/\s+/)[0] ?? '';
  const cleaned = firstToken.replace(/[^\p{L}\-']/gu, '').slice(0, 60);
  return cleaned || 'Founder';
}

export function persistReferredBy(rawRef: string): void {
  if (typeof window === 'undefined') return;
  const candidate = rawRef.trim().toUpperCase();
  if (!TICKET_NUMBER_REGEX.test(candidate)) return;
  try {
    window.sessionStorage.setItem(REFERRAL_STORAGE_KEY, candidate);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function captureReferredBy(excludeTicketNumber?: string): string {
  if (typeof window === 'undefined') return '';

  const params = new URLSearchParams(window.location.search);
  const urlRef = (params.get('ref') ?? '').trim().toUpperCase();
  if (TICKET_NUMBER_REGEX.test(urlRef)) {
    persistReferredBy(urlRef);
    if (urlRef !== excludeTicketNumber) {
      return urlRef;
    }
  }

  try {
    const stored = (window.sessionStorage.getItem(REFERRAL_STORAGE_KEY) ?? '').trim().toUpperCase();
    if (TICKET_NUMBER_REGEX.test(stored) && stored !== excludeTicketNumber) {
      return stored;
    }
  } catch {
    // Ignore storage errors
  }

  return '';
}

export async function generateQrDataUrl(value: string): Promise<string> {
  return QRCode.toDataURL(value, {
    width: 360,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0A0A0F',
      light: '#FFFFFF',
    },
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export interface TicketPngParams {
  attendeeName: string;
  ticketNumber: string;
  qrDataUrl: string;
  dateLabel: string;
  timeLabel: string;
  eventName: string;
  hostName: string;
  accessBadge: string;
}

/**
 * Renders a crisp 1080x1350 (4:5 portrait) PNG pass ready for Instagram & WhatsApp status.
 */
export async function renderTicketPngBlob(params: TicketPngParams): Promise<Blob> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if font readiness check throws
    }
  }

  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // Deep obsidian background
  ctx.fillStyle = '#0A0A0F';
  ctx.fillRect(0, 0, width, height);

  // Subtle dot-grid pattern
  ctx.fillStyle = 'rgba(139, 92, 246, 0.16)';
  for (let gx = 40; gx < width; gx += 42) {
    for (let gy = 40; gy < height; gy += 42) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Top & bottom radial purple blooms
  const topGlow = ctx.createRadialGradient(width / 2, 120, 40, width / 2, 120, 620);
  topGlow.addColorStop(0, 'rgba(139, 92, 246, 0.28)');
  topGlow.addColorStop(0.5, 'rgba(91, 33, 182, 0.1)');
  topGlow.addColorStop(1, 'rgba(10, 10, 15, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height);

  const bottomGlow = ctx.createRadialGradient(width / 2, height - 80, 40, width / 2, height - 80, 650);
  bottomGlow.addColorStop(0, 'rgba(139, 92, 246, 0.34)');
  bottomGlow.addColorStop(0.55, 'rgba(91, 33, 182, 0.14)');
  bottomGlow.addColorStop(1, 'rgba(10, 10, 15, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, width, height);

  // Outer card shell
  const cardX = 84;
  const cardY = 96;
  const cardW = width - cardX * 2;
  const cardH = height - cardY * 2;

  ctx.save();
  ctx.shadowColor = 'rgba(139, 92, 246, 0.45)';
  ctx.shadowBlur = 44;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 44);
  ctx.fillStyle = '#11111B';
  ctx.fill();
  ctx.restore();

  // Purple glowing card border
  const borderGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  borderGrad.addColorStop(0, 'rgba(167, 139, 250, 0.85)');
  borderGrad.addColorStop(0.5, 'rgba(91, 33, 182, 0.65)');
  borderGrad.addColorStop(1, 'rgba(139, 92, 246, 0.9)');
  ctx.lineWidth = 3;
  ctx.strokeStyle = borderGrad;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 44);
  ctx.stroke();

  // Header strip inside card
  ctx.fillStyle = 'rgba(91, 33, 182, 0.25)';
  ctx.save();
  drawRoundedRect(ctx, cardX + 2, cardY + 2, cardW - 4, 114, 42);
  ctx.clip();
  ctx.fillRect(cardX, cardY, cardW, 116);
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cardX, cardY + 116);
  ctx.lineTo(cardX + cardW, cardY + 116);
  ctx.stroke();

  // Header texts
  ctx.fillStyle = '#DDD6FE';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${params.hostName.toUpperCase()} PRESENTS`, cardX + 56, cardY + 68);

  // Right badge in header
  ctx.fillStyle = '#A78BFA';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  const badgeText = params.accessBadge.toUpperCase();
  const badgeMetrics = ctx.measureText(badgeText);
  ctx.fillText(badgeText, cardX + cardW - 56 - badgeMetrics.width, cardY + 68);

  // Conference title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 66px "Syne", sans-serif';
  ctx.fillText(params.eventName, cardX + 56, cardY + 225);

  ctx.fillStyle = '#A78BFA';
  ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('The Anatomy of Building a Business in Saturated Markets', cardX + 56, cardY + 275);

  // Date & Format
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('DATE & FORMAT', cardX + 56, cardY + 356);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${params.dateLabel}  ·  ${params.timeLabel}`, cardX + 56, cardY + 398);

  // Attendee Name
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ATTENDEE PASS', cardX + 56, cardY + 486);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 50px "Syne", sans-serif';
  const displayName =
    params.attendeeName.length > 24
      ? `${params.attendeeName.slice(0, 23)}…`
      : params.attendeeName;
  ctx.fillText(displayName, cardX + 56, cardY + 548);

  // Large monospaced Ticket Number
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('TICKET NUMBER', cardX + 56, cardY + 640);

  ctx.fillStyle = '#DDD6FE';
  ctx.font = '700 54px "JetBrains Mono", monospace';
  ctx.fillText(params.ticketNumber, cardX + 56, cardY + 706);

  // Perforated divider + side notches
  const perfY = cardY + 786;
  ctx.save();
  ctx.setLineDash([12, 12]);
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.4)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 36, perfY);
  ctx.lineTo(cardX + cardW - 36, perfY);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#0A0A0F';
  ctx.beginPath();
  ctx.arc(cardX, perfY, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cardX + cardW, perfY, 24, 0, Math.PI * 2);
  ctx.fill();

  // QR box + caption in lower section
  const qrSize = 260;
  const qrBoxX = cardX + 56;
  const qrBoxY = perfY + 62;

  drawRoundedRect(ctx, qrBoxX - 16, qrBoxY - 16, qrSize + 32, qrSize + 32, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const qrImg = await loadImage(params.qrDataUrl);
  ctx.drawImage(qrImg, qrBoxX, qrBoxY, qrSize, qrSize);

  // Lower right pass details
  const infoX = qrBoxX + qrSize + 54;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 30px "Syne", sans-serif';
  ctx.fillText('Verified Virtual Entry', infoX, qrBoxY + 56);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '400 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Present or scan this QR code', infoX, qrBoxY + 106);
  ctx.fillText('for daily conference check-in.', infoX, qrBoxY + 142);

  ctx.fillStyle = '#A78BFA';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('kickstartco.org  ·  #BuildToCompete', infoX, qrBoxY + 218);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to export ticket PNG'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}
