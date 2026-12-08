import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Columns2,
  Copy,
  ImagePlus,
  Monitor,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';

export type HeroImageKind = 'desktop' | 'mobile';
export type HeroDeviceMode = 'desktop' | 'phone';

export interface HeroImageSettings {
  darkness: number; // 0..80 (%)
  topFade: number; // 0..100 (%)
  verticalPos: number; // 0..100 (%)
  zoom: number; // 100..140 (%)
  purpleGlow: boolean;
  parallax: boolean;
}

export interface HeroTestImage {
  id: string;
  name: string;
  url: string;
  kind: HeroImageKind;
  width: number;
  height: number;
  settings: HeroImageSettings;
}

export interface HeroTestRenderConfig {
  active: true;
  deviceMode: HeroDeviceMode;
  compareMode: boolean;
  primaryImage: HeroTestImage | null;
  compareLeftImage: HeroTestImage | null;
  compareRightImage: HeroTestImage | null;
}

export const DEFAULT_HERO_IMAGE_SETTINGS: HeroImageSettings = {
  darkness: 45,
  topFade: 55,
  verticalPos: 50,
  zoom: 100,
  purpleGlow: true,
  parallax: false,
};

function readImageDimensions(
  url: string
): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 1600,
        height: img.naturalHeight || 900,
      });
    };
    img.onerror = () => {
      resolve({ width: 1600, height: 900 });
    };
    img.src = url;
  });
}

function formatImageSettingsText(
  img: HeroTestImage,
  deviceMode: HeroDeviceMode,
  labelPrefix?: string
): string {
  const header = labelPrefix ? `${labelPrefix}` : 'Hero Image Test Settings';
  const kindLabel = img.kind === 'mobile' ? 'phone 9:16' : 'desktop 16:9';
  return [
    header,
    `Image: ${img.name} (${kindLabel})`,
    `Preview: ${deviceMode === 'phone' ? 'Phone (390px)' : 'Desktop'}`,
    `Darkness overlay: ${img.settings.darkness}%`,
    `Top fade: ${img.settings.topFade}%`,
    `Vertical position: ${img.settings.verticalPos}%`,
    `Zoom: ${img.settings.zoom}%`,
    `Purple glow: ${img.settings.purpleGlow ? 'On' : 'Off'}`,
    `Parallax: ${img.settings.parallax ? 'On' : 'Off'}`,
  ].join('\n');
}

interface HeroTesterPanelProps {
  images: HeroTestImage[];
  editingImageId: string | null;
  desktopImageId: string | null;
  mobileImageId: string | null;
  deviceMode: HeroDeviceMode;
  compareMode: boolean;
  compareLeftId: string | null;
  compareRightId: string | null;
  resolvedPrimaryImage: HeroTestImage | null;
  onAddFiles: (files: FileList) => void;
  onSelectThumbnail: (imageId: string) => void;
  onRemoveImage: (imageId: string) => void;
  onToggleImageKind: (imageId: string) => void;
  onUpdateSettings: (imageId: string, patch: Partial<HeroImageSettings>) => void;
  onChangeDeviceMode: (mode: HeroDeviceMode) => void;
  onToggleCompareMode: () => void;
  onChangeCompareSlot: (side: 'left' | 'right', imageId: string) => void;
  onExitTester: () => void;
}

export function HeroTesterPanel({
  images,
  editingImageId,
  desktopImageId,
  mobileImageId,
  deviceMode,
  compareMode,
  compareLeftId,
  compareRightId,
  resolvedPrimaryImage,
  onAddFiles,
  onSelectThumbnail,
  onRemoveImage,
  onToggleImageKind,
  onUpdateSettings,
  onChangeDeviceMode,
  onToggleCompareMode,
  onChangeCompareSlot,
  onExitTester,
}: HeroTesterPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activeCompareSide, setActiveCompareSide] = useState<'left' | 'right'>('left');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const editingImage =
    (compareMode
      ? images.find(
          (i) => i.id === (activeCompareSide === 'left' ? compareLeftId : compareRightId)
        )
      : images.find((i) => i.id === editingImageId)) ??
    resolvedPrimaryImage ??
    images[0] ??
    null;

  const settings = editingImage?.settings ?? DEFAULT_HERO_IMAGE_SETTINGS;

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopySettings = async () => {
    let text = '';
    if (compareMode) {
      const leftImg = images.find((i) => i.id === compareLeftId) ?? null;
      const rightImg = images.find((i) => i.id === compareRightId) ?? null;
      const blocks: string[] = [];
      if (leftImg) blocks.push(formatImageSettingsText(leftImg, deviceMode, 'Compare Left (A)'));
      if (rightImg) blocks.push(formatImageSettingsText(rightImg, deviceMode, 'Compare Right (B)'));
      text = blocks.join('\n\n') || 'No images uploaded yet.';
    } else {
      const target = resolvedPrimaryImage ?? editingImage;
      text = target
        ? formatImageSettingsText(target, deviceMode)
        : [
            'Hero Image Test Settings',
            'Image: Default (none uploaded)',
            `Preview: ${deviceMode === 'phone' ? 'Phone (390px)' : 'Desktop'}`,
          ].join('\n');
    }

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
    }
  };

  if (collapsed) {
    return (
      <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-[#8B5CF6]/45 bg-[#12121B]/95 px-3 py-2 text-white shadow-[0_12px_40px_rgba(0,0,0,0.65)] backdrop-blur-md">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="inline-flex min-h-[36px] items-center gap-2 text-xs font-semibold text-white hover:text-[#DDD6FE]"
        >
          <ChevronUp className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
          <span>Hero Tester</span>
          {images.length > 0 && (
            <span className="font-mono text-[11px] text-[#A78BFA] tabular-nums">
              · {images.length}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Temporary Hero Image Tester"
      className="fixed bottom-4 left-4 z-50 flex max-h-[82vh] w-[min(368px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[#8B5CF6]/40 bg-[#12121B]/96 text-white shadow-[0_24px_72px_rgba(0,0,0,0.78)] backdrop-blur-lg"
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-white">Hero Image Tester</p>
          <p className="truncate text-[11px] text-white/55">
            {resolvedPrimaryImage
              ? `${resolvedPrimaryImage.name} · ${
                  resolvedPrimaryImage.kind === 'mobile' ? '9:16' : '16:9'
                }`
              : 'In-memory preview · noindex'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse tester panel"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/75 hover:bg-white/10 hover:text-white"
          >
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onExitTester}
            aria-label="Close hero tester"
            title="Exit ?herotest=1"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/65 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-3.5 overflow-y-auto px-3.5 py-3">
        {/* Upload + Device Switch + Compare */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onAddFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#9F7AEA] to-[#5B21B6] px-3 text-xs font-semibold text-white transition-transform hover:-translate-y-0.5 whitespace-nowrap"
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add images</span>
          </button>

          <div
            role="group"
            aria-label="Device preview"
            className="flex items-center rounded-xl border border-white/12 bg-[#0A0A0F] p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeDeviceMode('desktop')}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                deviceMode === 'desktop'
                  ? 'bg-[#5B21B6] text-white'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Monitor className="h-3 w-3" aria-hidden="true" />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeDeviceMode('phone')}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                deviceMode === 'phone'
                  ? 'bg-[#5B21B6] text-white'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Smartphone className="h-3 w-3" aria-hidden="true" />
              <span>Phone</span>
            </button>
          </div>

          <button
            type="button"
            disabled={images.length < 2 && !compareMode}
            onClick={onToggleCompareMode}
            title={
              images.length < 2 && !compareMode
                ? 'Add at least 2 images to compare'
                : 'Split screen left/right comparison'
            }
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 ${
              compareMode
                ? 'border-[#A78BFA] bg-[#5B21B6]/45 text-white'
                : 'border-white/15 bg-white/[0.04] text-white/80 hover:bg-white/10'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
            <span>Compare</span>
          </button>
        </div>

        {/* Thumbnail Strip */}
        {images.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-[#0A0A0F]/80 px-3 py-4 text-center text-[11px] leading-relaxed text-white/55">
            Upload 16:9 desktop and 9:16 phone hero candidates. Files stay strictly in browser memory.
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-white/55">
              <span>Uploaded ({images.length})</span>
              {deviceMode === 'phone' && (
                <span>
                  {images.some((i) => i.kind === 'mobile')
                    ? 'Using 9:16 mobile image'
                    : 'Cropping 16:9 desktop image'}
                </span>
              )}
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {images.map((img) => {
                const isSelected = compareMode
                  ? img.id === compareLeftId || img.id === compareRightId
                  : img.id === resolvedPrimaryImage?.id ||
                    (deviceMode === 'desktop' && img.id === desktopImageId) ||
                    (deviceMode === 'phone' && img.id === mobileImageId);
                return (
                  <div
                    key={img.id}
                    className={`group relative shrink-0 overflow-hidden rounded-xl border transition-colors ${
                      isSelected
                        ? 'border-[#A78BFA] ring-2 ring-[#8B5CF6]/55'
                        : 'border-white/15 hover:border-white/35'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (compareMode) {
                          onChangeCompareSlot(activeCompareSide, img.id);
                        } else {
                          onSelectThumbnail(img.id);
                        }
                      }}
                      className="block w-20 text-left"
                    >
                      <div className="relative h-12 w-20 bg-[#0A0A0F]">
                        <img
                          src={img.url}
                          alt={img.name}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1 py-0.5 font-mono text-[9px] font-semibold text-white">
                          {img.kind === 'mobile' ? '9:16' : '16:9'}
                        </span>
                      </div>
                      <p className="truncate bg-[#0A0A0F] px-1.5 py-1 text-[10px] text-white/75">
                        {img.name}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemoveImage(img.id)}
                      aria-label={`Remove ${img.name}`}
                      className="absolute right-1 top-1 hidden h-5 w-5 items-center justify-center rounded-md bg-black/80 text-white/80 hover:text-red-300 group-hover:inline-flex"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Compare Side Selectors */}
        {compareMode && images.length > 0 && (
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#8B5CF6]/30 bg-[#0A0A0F] p-2.5">
            <div>
              <button
                type="button"
                onClick={() => setActiveCompareSide('left')}
                className={`mb-1 text-[10px] font-semibold uppercase tracking-wider ${
                  activeCompareSide === 'left' ? 'text-[#A78BFA]' : 'text-white/55'
                }`}
              >
                Left (A) {activeCompareSide === 'left' ? '· Editing' : ''}
              </button>
              <select
                aria-label="Compare left image"
                value={compareLeftId ?? ''}
                onChange={(e) => {
                  setActiveCompareSide('left');
                  onChangeCompareSlot('left', e.target.value);
                }}
                className="min-h-[34px] w-full rounded-lg border border-white/15 bg-[#12121B] px-2 text-[11px] text-white outline-none focus:border-[#8B5CF6]"
              >
                {images.map((img) => (
                  <option key={img.id} value={img.id}>
                    {img.name} ({img.kind === 'mobile' ? '9:16' : '16:9'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setActiveCompareSide('right')}
                className={`mb-1 text-[10px] font-semibold uppercase tracking-wider ${
                  activeCompareSide === 'right' ? 'text-[#A78BFA]' : 'text-white/55'
                }`}
              >
                Right (B) {activeCompareSide === 'right' ? '· Editing' : ''}
              </button>
              <select
                aria-label="Compare right image"
                value={compareRightId ?? ''}
                onChange={(e) => {
                  setActiveCompareSide('right');
                  onChangeCompareSlot('right', e.target.value);
                }}
                className="min-h-[34px] w-full rounded-lg border border-white/15 bg-[#12121B] px-2 text-[11px] text-white outline-none focus:border-[#8B5CF6]"
              >
                {images.map((img) => (
                  <option key={img.id} value={img.id}>
                    {img.name} ({img.kind === 'mobile' ? '9:16' : '16:9'})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Controls for Selected Image */}
        {editingImage && (
          <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#0A0A0F] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-semibold text-[#DDD6FE]">
                {editingImage.name}
              </span>
              <button
                type="button"
                onClick={() => onToggleImageKind(editingImage.id)}
                className="shrink-0 rounded-md border border-white/15 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-white/80 hover:border-[#8B5CF6]"
                title="Switch slot classification between 16:9 desktop and 9:16 phone"
              >
                {editingImage.kind === 'mobile' ? '9:16 Phone' : '16:9 Desktop'}
              </button>
            </div>

            <SliderControl
              label="Darkness overlay"
              value={settings.darkness}
              min={0}
              max={80}
              unit="%"
              onChange={(darkness) => onUpdateSettings(editingImage.id, { darkness })}
            />
            <SliderControl
              label="Top fade"
              value={settings.topFade}
              min={0}
              max={100}
              unit="%"
              onChange={(topFade) => onUpdateSettings(editingImage.id, { topFade })}
            />
            <SliderControl
              label="Vertical position"
              value={settings.verticalPos}
              min={0}
              max={100}
              unit="%"
              onChange={(verticalPos) => onUpdateSettings(editingImage.id, { verticalPos })}
            />
            <SliderControl
              label="Zoom"
              value={settings.zoom}
              min={100}
              max={140}
              unit="%"
              onChange={(zoom) => onUpdateSettings(editingImage.id, { zoom })}
            />

            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#12121B] px-2.5 text-[11px] text-white/85">
                <span>Purple glow</span>
                <input
                  type="checkbox"
                  checked={settings.purpleGlow}
                  onChange={(e) =>
                    onUpdateSettings(editingImage.id, { purpleGlow: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#8B5CF6]"
                />
              </label>

              <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#12121B] px-2.5 text-[11px] text-white/85">
                <span>Parallax</span>
                <input
                  type="checkbox"
                  checked={settings.parallax}
                  onChange={(e) =>
                    onUpdateSettings(editingImage.id, { parallax: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#8B5CF6]"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-2 border-t border-white/10 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => void handleCopySettings()}
          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white px-3.5 text-xs font-semibold text-[#0A0A0F] transition-colors hover:bg-[#F5F3FF]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#5B21B6]" aria-hidden="true" />
              <span>Copied settings</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-[#5B21B6]" aria-hidden="true" />
              <span>Copy settings</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}

function SliderControl({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (next: number) => void;
}) {
  return (
    <label className="block">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-white/75">{label}</span>
        <span className="font-mono text-white/90 tabular-nums">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-1.5 w-full cursor-pointer accent-[#8B5CF6]"
      />
    </label>
  );
}

export async function createHeroTestImagesFromFiles(
  fileList: FileList
): Promise<HeroTestImage[]> {
  const files = Array.from(fileList).filter((file) => file.type.startsWith('image/'));
  const created: HeroTestImage[] = [];

  for (const file of files) {
    const url = URL.createObjectURL(file);
    const dims = await readImageDimensions(url);
    const isPortrait = dims.height > dims.width;
    created.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      name: file.name,
      url,
      kind: isPortrait ? 'mobile' : 'desktop',
      width: dims.width,
      height: dims.height,
      settings: { ...DEFAULT_HERO_IMAGE_SETTINGS },
    });
  }

  return created;
}
