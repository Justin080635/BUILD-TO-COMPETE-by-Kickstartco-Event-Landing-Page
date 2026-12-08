import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { eventConfig } from '../config/eventConfig';
import { useEventSettings, useEventSettingsLoaded } from '../contexts/EventSettingsContext';
import { buildEventJsonLd } from '../utils/seo';
import { CurriculumSection } from '../components/CurriculumSection';
import { CurvedDivider } from '../components/CurvedDivider';
import { FaqSection } from '../components/FaqSection';
import { Hero } from '../components/Hero';
import {
  createHeroTestImagesFromFiles,
  HeroTesterPanel,
  type HeroDeviceMode,
  type HeroImageSettings,
  type HeroTestImage,
  type HeroTestRenderConfig,
} from '../components/HeroTester';
import { PartnersBelt } from '../components/PartnersBelt';
import { ProblemSection } from '../components/ProblemSection';
import { RegisterSection } from '../components/RegisterSection';
import { SEO } from '../components/SEO';
import { SpeakersSection } from '../components/SpeakersSection';

export function HomePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { seo } = eventConfig;
  const routeSeo = seo.routes.home;
  const settings = useEventSettings();
  const settingsLoaded = useEventSettingsLoaded();

  const isHeroTestActive = useMemo(() => {
    return new URLSearchParams(location.search).get('herotest') === '1';
  }, [location.search]);

  // Temporary in-memory state for ?herotest=1 only
  const [testImages, setTestImages] = useState<HeroTestImage[]>([]);
  const [desktopImageId, setDesktopImageId] = useState<string | null>(null);
  const [mobileImageId, setMobileImageId] = useState<string | null>(null);
  const [editingImageId, setEditingImageId] = useState<string | null>(null);
  const [deviceMode, setDeviceMode] = useState<HeroDeviceMode>('desktop');
  const [compareMode, setCompareMode] = useState(false);
  const [compareLeftId, setCompareLeftId] = useState<string | null>(null);
  const [compareRightId, setCompareRightId] = useState<string | null>(null);

  const objectUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const handleAddFiles = async (files: FileList) => {
    const added = await createHeroTestImagesFromFiles(files);
    if (added.length === 0) return;

    for (const img of added) {
      objectUrlsRef.current.add(img.url);
    }

    setTestImages((prev) => {
      const next = [...prev, ...added];

      const firstDesktop = added.find((i) => i.kind === 'desktop');
      const firstMobile = added.find((i) => i.kind === 'mobile');

      if (firstDesktop) {
        setDesktopImageId((cur) => cur ?? firstDesktop.id);
      }
      if (firstMobile) {
        setMobileImageId((cur) => cur ?? firstMobile.id);
      }

      setEditingImageId((cur) => cur ?? added[0].id);
      setCompareLeftId((cur) => cur ?? next[0]?.id ?? null);
      setCompareRightId((cur) => cur ?? next[1]?.id ?? next[0]?.id ?? null);

      return next;
    });
  };

  const handleSelectThumbnail = (imageId: string) => {
    const target = testImages.find((i) => i.id === imageId);
    if (!target) return;
    setEditingImageId(target.id);
    if (target.kind === 'mobile') {
      setMobileImageId(target.id);
      if (deviceMode !== 'phone') {
        setDeviceMode('phone');
      }
    } else {
      setDesktopImageId(target.id);
      const hasMobileImage = testImages.some((i) => i.kind === 'mobile');
      if (deviceMode === 'phone' && hasMobileImage) {
        setDeviceMode('desktop');
      }
    }
  };

  const handleRemoveImage = (imageId: string) => {
    const target = testImages.find((i) => i.id === imageId);
    if (target) {
      URL.revokeObjectURL(target.url);
      objectUrlsRef.current.delete(target.url);
    }
    const remaining = testImages.filter((i) => i.id !== imageId);
    setTestImages(remaining);

    if (desktopImageId === imageId) {
      setDesktopImageId(remaining.find((i) => i.kind === 'desktop')?.id ?? null);
    }
    if (mobileImageId === imageId) {
      setMobileImageId(remaining.find((i) => i.kind === 'mobile')?.id ?? null);
    }
    if (editingImageId === imageId) {
      setEditingImageId(remaining[0]?.id ?? null);
    }
    if (compareLeftId === imageId) {
      setCompareLeftId(remaining[0]?.id ?? null);
    }
    if (compareRightId === imageId) {
      setCompareRightId(remaining[1]?.id ?? remaining[0]?.id ?? null);
    }
    if (remaining.length < 2) {
      setCompareMode(false);
    }
  };

  const handleToggleImageKind = (imageId: string) => {
    setTestImages((prev) =>
      prev.map((img) => {
        if (img.id !== imageId) return img;
        const nextKind = img.kind === 'mobile' ? 'desktop' : 'mobile';
        if (nextKind === 'mobile') {
          setMobileImageId(img.id);
        } else {
          setDesktopImageId(img.id);
        }
        return { ...img, kind: nextKind };
      })
    );
  };

  const handleUpdateSettings = (imageId: string, patch: Partial<HeroImageSettings>) => {
    setTestImages((prev) =>
      prev.map((img) =>
        img.id === imageId ? { ...img, settings: { ...img.settings, ...patch } } : img
      )
    );
  };

  const handleExitTester = () => {
    const params = new URLSearchParams(location.search);
    params.delete('herotest');
    const searchStr = params.toString();
    void navigate(
      {
        pathname: location.pathname,
        search: searchStr ? `?${searchStr}` : '',
      },
      { replace: true }
    );
  };

  const resolvedPrimaryImage = useMemo<HeroTestImage | null>(() => {
    if (!isHeroTestActive || testImages.length === 0) return null;

    const desktopCandidate =
      testImages.find((i) => i.id === desktopImageId) ??
      testImages.find((i) => i.kind === 'desktop') ??
      null;
    const mobileCandidate =
      testImages.find((i) => i.id === mobileImageId) ??
      testImages.find((i) => i.kind === 'mobile') ??
      null;

    if (deviceMode === 'phone') {
      // Use 9:16 mobile image when uploaded; otherwise crop desktop image
      return mobileCandidate ?? desktopCandidate ?? testImages[0];
    }

    return desktopCandidate ?? testImages.find((i) => i.id === editingImageId) ?? testImages[0];
  }, [isHeroTestActive, testImages, desktopImageId, mobileImageId, deviceMode, editingImageId]);

  const heroTestOverlay: HeroTestRenderConfig | null = useMemo(() => {
    if (!isHeroTestActive) return null;
    const leftImg = testImages.find((i) => i.id === compareLeftId) ?? testImages[0] ?? null;
    const rightImg =
      testImages.find((i) => i.id === compareRightId) ?? testImages[1] ?? testImages[0] ?? null;

    return {
      active: true,
      deviceMode,
      compareMode,
      primaryImage: resolvedPrimaryImage,
      compareLeftImage: leftImg,
      compareRightImage: rightImg,
    };
  }, [
    isHeroTestActive,
    testImages,
    deviceMode,
    compareMode,
    resolvedPrimaryImage,
    compareLeftId,
    compareRightId,
  ]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const eventJsonLd = buildEventJsonLd(origin, {
    datesConfirmed: settingsLoaded && settings.datesConfirmed,
    dateLabel: settings.dateLabel,
    timeLabel: settings.timeLabel,
  });

  return (
    <>
      <SEO
        title={routeSeo.title}
        description={routeSeo.description}
        path="/"
        type={routeSeo.type}
        noindex={isHeroTestActive}
        jsonLd={eventJsonLd}
      />
      <Hero testOverlay={heroTestOverlay} />
      <PartnersBelt />
      <CurvedDivider from="dark" to="light" />
      <ProblemSection />
      <CurvedDivider from="light" to="dark" />
      <CurriculumSection />
      <CurvedDivider from="dark" to="light" />
      <SpeakersSection />
      <CurvedDivider from="light" to="dark" />
      <RegisterSection />
      <CurvedDivider from="dark" to="light" />
      <FaqSection mode="mini" />
      <CurvedDivider from="light" to="dark" />

      {isHeroTestActive && (
        <HeroTesterPanel
          images={testImages}
          editingImageId={editingImageId}
          desktopImageId={desktopImageId}
          mobileImageId={mobileImageId}
          deviceMode={deviceMode}
          compareMode={compareMode}
          compareLeftId={compareLeftId}
          compareRightId={compareRightId}
          resolvedPrimaryImage={resolvedPrimaryImage}
          onAddFiles={(files) => void handleAddFiles(files)}
          onSelectThumbnail={handleSelectThumbnail}
          onRemoveImage={handleRemoveImage}
          onToggleImageKind={handleToggleImageKind}
          onUpdateSettings={handleUpdateSettings}
          onChangeDeviceMode={(mode) => {
            setDeviceMode(mode);
            if (mode === 'phone') {
              const mob =
                testImages.find((i) => i.id === mobileImageId) ??
                testImages.find((i) => i.kind === 'mobile');
              if (mob) setEditingImageId(mob.id);
            } else {
              const desk =
                testImages.find((i) => i.id === desktopImageId) ??
                testImages.find((i) => i.kind === 'desktop');
              if (desk) setEditingImageId(desk.id);
            }
          }}
          onToggleCompareMode={() => {
            setCompareMode((prev) => {
              const next = !prev;
              if (next) {
                setCompareLeftId((cur) => cur ?? resolvedPrimaryImage?.id ?? testImages[0]?.id ?? null);
                setCompareRightId(
                  (cur) => cur ?? testImages[1]?.id ?? testImages[0]?.id ?? null
                );
              }
              return next;
            });
          }}
          onChangeCompareSlot={(side, imageId) => {
            if (side === 'left') setCompareLeftId(imageId);
            else setCompareRightId(imageId);
            setEditingImageId(imageId);
          }}
          onExitTester={handleExitTester}
        />
      )}
    </>
  );
}
