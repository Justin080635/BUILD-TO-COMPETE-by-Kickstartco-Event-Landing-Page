import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { eventConfig, type PartnerItem } from '../config/eventConfig';
import { db } from '../lib/firebase';

export interface PublicEventSettings {
  whatsappCommunityUrl: string;
  dateLabel: string;
  timeLabel: string;
  datesConfirmed: boolean;
  countdownTargetIso: string;
  partners: PartnerItem[];
  registrationOpen: boolean;
}

export const DEFAULT_PUBLIC_SETTINGS: PublicEventSettings = {
  whatsappCommunityUrl: eventConfig.registration.whatsappCommunityUrl,
  dateLabel: eventConfig.hero.dateLabel,
  timeLabel: eventConfig.hero.timeLabel,
  datesConfirmed: true,
  countdownTargetIso: eventConfig.hero.countdownTargetIso,
  partners: eventConfig.partners,
  registrationOpen: true,
};

interface EventSettingsContextValue {
  settings: PublicEventSettings;
  loaded: boolean;
}

const EventSettingsContext = createContext<EventSettingsContextValue>({
  settings: DEFAULT_PUBLIC_SETTINGS,
  loaded: false,
});

function sanitizePartners(raw: unknown): PartnerItem[] {
  if (!Array.isArray(raw)) return DEFAULT_PUBLIC_SETTINGS.partners;
  const parsed: PartnerItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as { name?: unknown; url?: unknown };
    const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
    if (!name) continue;
    const url = typeof candidate.url === 'string' ? candidate.url.trim() : '';
    parsed.push(url ? { name, url } : { name });
  }
  return parsed.length > 0 ? parsed : DEFAULT_PUBLIC_SETTINGS.partners;
}

export function EventSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<PublicEventSettings>(DEFAULT_PUBLIC_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const publicSettingsRef = doc(db, 'settings', 'public');
    const unsubscribe = onSnapshot(
      publicSettingsRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setSettings({
            whatsappCommunityUrl:
              typeof data.whatsappCommunityUrl === 'string' && data.whatsappCommunityUrl.trim()
                ? data.whatsappCommunityUrl.trim()
                : DEFAULT_PUBLIC_SETTINGS.whatsappCommunityUrl,
            dateLabel:
              typeof data.dateLabel === 'string' && data.dateLabel.trim()
                ? data.dateLabel.trim()
                : DEFAULT_PUBLIC_SETTINGS.dateLabel,
            timeLabel:
              typeof data.timeLabel === 'string' && data.timeLabel.trim()
                ? data.timeLabel.trim()
                : DEFAULT_PUBLIC_SETTINGS.timeLabel,
            datesConfirmed:
              typeof data.datesConfirmed === 'boolean'
                ? data.datesConfirmed
                : DEFAULT_PUBLIC_SETTINGS.datesConfirmed,
            countdownTargetIso:
              typeof data.countdownTargetIso === 'string' && data.countdownTargetIso.trim()
                ? data.countdownTargetIso.trim()
                : DEFAULT_PUBLIC_SETTINGS.countdownTargetIso,
            partners: sanitizePartners(data.partners),
            registrationOpen:
              typeof data.registrationOpen === 'boolean'
                ? data.registrationOpen
                : DEFAULT_PUBLIC_SETTINGS.registrationOpen,
          });
        } else {
          setSettings(DEFAULT_PUBLIC_SETTINGS);
        }
        setLoaded(true);
      },
      () => {
        // Fallback silently to bundled config defaults if offline or uninitialized
        setSettings(DEFAULT_PUBLIC_SETTINGS);
        setLoaded(true);
      }
    );

    return () => unsubscribe();
  }, []);

  const value = useMemo(() => ({ settings, loaded }), [settings, loaded]);

  return (
    <EventSettingsContext.Provider value={value}>{children}</EventSettingsContext.Provider>
  );
}

export function useEventSettings(): PublicEventSettings {
  return useContext(EventSettingsContext).settings;
}

export function useEventSettingsLoaded(): boolean {
  return useContext(EventSettingsContext).loaded;
}
