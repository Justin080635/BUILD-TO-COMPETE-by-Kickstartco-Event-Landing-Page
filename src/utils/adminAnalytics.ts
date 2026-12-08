import type {
  AdminRegistration,
  DailyChannelMetric,
  EmailLogRecord,
  FunnelEventRecord,
} from '../services/adminService';
import { getTodayIsoDay } from './attribution';

export type DateRangeOption = '7d' | '30d' | 'all';

export interface DailyRegistrationPoint {
  day: string;
  label: string;
  count: number;
}

export interface ChannelLeaderboardRow {
  channel: string;
  registrations: number;
  sharePct: number;
  visits: number;
  formStarts: number;
  conversionRate: number | null;
  attendedAny: number;
  attendanceRate: number | null;
  isTopChannel: boolean;
  isBestConversion: boolean;
}

export interface SourceComparisonRow {
  selfReported: string;
  trackedChannel: string;
  count: number;
  status: 'match' | 'mismatch';
}

export interface ReferralLeaderboardRow {
  ticketNumber: string;
  referrerName: string;
  referrerEmail: string;
  count: number;
}

export interface AdminAnalytics {
  totalRegistrations: number;
  targetRegistrations: number;
  targetPct: number;
  todayRegistrations: number;
  totalVisits: number;
  formStarts: number;
  visitToRegRate: number | null;
  visitToStartRate: number | null;
  startToRegRate: number | null;
  emailOpenRate: number | null;
  emailBounceRate: number | null;
  emailTrackedCount: number;
  stageSplit: Array<{ stage: string; label: string; count: number; pct: number }>;
  topIndustries: Array<{ industry: string; count: number }>;
  attendanceByDay: Array<{ day: string; label: string; count: number; pct: number }>;
  hasAttendanceData: boolean;
  attendanceSummary: {
    day1: number;
    day2: number;
    day3: number;
    uniqueAttended: number;
  };
  channels: ChannelLeaderboardRow[];
  channelTrendKeys: string[];
  channelTrendSeries: Array<Record<string, string | number>>;
  sourceMismatches: SourceComparisonRow[];
  referrals: ReferralLeaderboardRow[];
}

function toIsoDay(date: Date | null): string {
  if (!date) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDayLabel(isoDay: string): string {
  const parts = isoDay.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDay;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function doesSelfReportedMatchChannel(selfReported: string, channel: string): boolean {
  const sr = selfReported.toLowerCase();
  const ch = channel.toLowerCase();

  if (sr.includes('whatsapp') && ch.includes('whatsapp')) return true;
  if (sr.includes('linkedin') && ch.includes('linkedin')) return true;
  if (sr.includes('instagram') && ch.includes('instagram')) return true;
  if (sr === 'email' && (ch.includes('email') || ch.includes('newsletter'))) return true;
  if (
    sr.includes('friend') &&
    (ch === 'referral' || ch.startsWith('btc-') || ch.includes('friend'))
  ) {
    return true;
  }
  if (sr.includes('speaker') && ch.includes('speaker')) return true;
  if (sr === 'other' && ch !== 'direct') return true;
  return false;
}

export function buildRegistrationsPerDay(
  registrations: AdminRegistration[],
  range: DateRangeOption
): DailyRegistrationPoint[] {
  const countsByDay = new Map<string, number>();
  let minDay = '';

  for (const reg of registrations) {
    const day = toIsoDay(reg.createdAt);
    if (!day) continue;
    countsByDay.set(day, (countsByDay.get(day) ?? 0) + 1);
    if (!minDay || day < minDay) {
      minDay = day;
    }
  }

  const todayStr = getTodayIsoDay();
  const todayDate = new Date();
  todayDate.setHours(0, 0, 0, 0);

  let startDate = new Date(todayDate);
  if (range === '7d') {
    startDate.setDate(todayDate.getDate() - 6);
  } else if (range === '30d') {
    startDate.setDate(todayDate.getDate() - 29);
  } else {
    if (minDay) {
      const [y, m, d] = minDay.split('-').map(Number);
      startDate = new Date(y, m - 1, d);
    } else {
      startDate.setDate(todayDate.getDate() - 13);
    }
  }

  // Cap unusually ancient outliers at 180 days max so chart remains legible
  const maxSpanStart = new Date(todayDate);
  maxSpanStart.setDate(todayDate.getDate() - 180);
  if (startDate < maxSpanStart) {
    startDate = maxSpanStart;
  }

  const points: DailyRegistrationPoint[] = [];
  const cursor = new Date(startDate);
  while (cursor <= todayDate) {
    const day = toIsoDay(cursor);
    points.push({
      day,
      label: formatShortDayLabel(day),
      count: countsByDay.get(day) ?? 0,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  if (points.length === 0) {
    points.push({
      day: todayStr,
      label: formatShortDayLabel(todayStr),
      count: 0,
    });
  }

  return points;
}

export function computeAdminAnalytics(params: {
  registrations: AdminRegistration[];
  channelMetrics: DailyChannelMetric[];
  funnelEvents: FunnelEventRecord[];
  emailLogs: EmailLogRecord[];
  targetRegistrations?: number;
}): AdminAnalytics {
  const {
    registrations,
    channelMetrics,
    funnelEvents,
    emailLogs,
    targetRegistrations = 500,
  } = params;

  const totalRegistrations = registrations.length;
  const targetPct = Math.min(100, Math.round((totalRegistrations / targetRegistrations) * 1000) / 10);
  const todayIso = getTodayIsoDay();

  let todayRegistrations = 0;
  let day1Attended = 0;
  let day2Attended = 0;
  let day3Attended = 0;
  let uniqueAttended = 0;

  const stageCounts: Record<string, number> = { aspiring: 0, existing: 0, other: 0 };
  const industryCounts = new Map<string, number>();

  for (const reg of registrations) {
    if (toIsoDay(reg.createdAt) === todayIso) {
      todayRegistrations += 1;
    }
    stageCounts[reg.stage] = (stageCounts[reg.stage] ?? 0) + 1;
    const ind = reg.industry.trim() || 'Unspecified';
    industryCounts.set(ind, (industryCounts.get(ind) ?? 0) + 1);

    const anyDay = reg.attendance.day1 || reg.attendance.day2 || reg.attendance.day3;
    if (reg.attendance.day1) day1Attended += 1;
    if (reg.attendance.day2) day2Attended += 1;
    if (reg.attendance.day3) day3Attended += 1;
    if (anyDay) uniqueAttended += 1;
  }

  const hasAttendanceData = day1Attended + day2Attended + day3Attended > 0;

  let totalVisits = 0;
  let totalChannelFormStarts = 0;
  const visitsByChannel = new Map<string, number>();
  const startsByChannel = new Map<string, number>();

  for (const row of channelMetrics) {
    const ch = row.channel.trim().toLowerCase() || 'direct';
    totalVisits += row.count;
    totalChannelFormStarts += row.formStarts;
    visitsByChannel.set(ch, (visitsByChannel.get(ch) ?? 0) + row.count);
    startsByChannel.set(ch, (startsByChannel.get(ch) ?? 0) + row.formStarts);
  }

  const formStarts = Math.max(totalChannelFormStarts, funnelEvents.length);
  const visitToRegRate = totalVisits > 0 ? (totalRegistrations / totalVisits) * 100 : null;
  const visitToStartRate = totalVisits > 0 ? (formStarts / totalVisits) * 100 : null;
  const startToRegRate = formStarts > 0 ? (totalRegistrations / formStarts) * 100 : null;

  // Email telemetry (prefers email_logs if populated, falls back to registrant emailStatus)
  let emailTrackedCount = 0;
  let openedCount = 0;
  let bouncedCount = 0;

  if (emailLogs.length > 0) {
    for (const log of emailLogs) {
      if (log.status === 'sent' || log.status === 'opened' || log.status === 'bounced') {
        emailTrackedCount += 1;
      }
      if (log.status === 'opened') openedCount += 1;
      if (log.status === 'bounced') bouncedCount += 1;
    }
  } else {
    for (const reg of registrations) {
      if (
        reg.emailStatus === 'sent' ||
        reg.emailStatus === 'opened' ||
        reg.emailStatus === 'bounced'
      ) {
        emailTrackedCount += 1;
      }
      if (reg.emailStatus === 'opened') openedCount += 1;
      if (reg.emailStatus === 'bounced') bouncedCount += 1;
    }
  }

  const emailOpenRate = emailTrackedCount > 0 ? (openedCount / emailTrackedCount) * 100 : null;
  const emailBounceRate = emailTrackedCount > 0 ? (bouncedCount / emailTrackedCount) * 100 : null;

  const stageSplit = [
    {
      stage: 'aspiring',
      label: 'Aspiring founders',
      count: stageCounts.aspiring ?? 0,
      pct: totalRegistrations > 0 ? ((stageCounts.aspiring ?? 0) / totalRegistrations) * 100 : 0,
    },
    {
      stage: 'existing',
      label: 'Existing founders',
      count: stageCounts.existing ?? 0,
      pct: totalRegistrations > 0 ? ((stageCounts.existing ?? 0) / totalRegistrations) * 100 : 0,
    },
    {
      stage: 'other',
      label: 'Other builders',
      count: stageCounts.other ?? 0,
      pct: totalRegistrations > 0 ? ((stageCounts.other ?? 0) / totalRegistrations) * 100 : 0,
    },
  ];

  const topIndustries = Array.from(industryCounts.entries())
    .map(([industry, count]) => ({ industry, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const attendanceByDay = [
    {
      day: 'day1',
      label: 'Day 1 · Discover',
      count: day1Attended,
      pct: totalRegistrations > 0 ? (day1Attended / totalRegistrations) * 100 : 0,
    },
    {
      day: 'day2',
      label: 'Day 2 · Build',
      count: day2Attended,
      pct: totalRegistrations > 0 ? (day2Attended / totalRegistrations) * 100 : 0,
    },
    {
      day: 'day3',
      label: 'Day 3 · Compete',
      count: day3Attended,
      pct: totalRegistrations > 0 ? (day3Attended / totalRegistrations) * 100 : 0,
    },
  ];

  // Channel aggregation
  const regsByChannel = new Map<string, number>();
  const attendedByChannel = new Map<string, number>();

  for (const reg of registrations) {
    const ch = reg.channel.trim().toLowerCase() || 'direct';
    regsByChannel.set(ch, (regsByChannel.get(ch) ?? 0) + 1);
    const anyDay = reg.attendance.day1 || reg.attendance.day2 || reg.attendance.day3;
    if (anyDay) {
      attendedByChannel.set(ch, (attendedByChannel.get(ch) ?? 0) + 1);
    }
  }

  const allChannelNames = new Set<string>([
    ...regsByChannel.keys(),
    ...visitsByChannel.keys(),
  ]);

  const rawChannels: ChannelLeaderboardRow[] = Array.from(allChannelNames).map((channel) => {
    const regCount = regsByChannel.get(channel) ?? 0;
    const visits = visitsByChannel.get(channel) ?? 0;
    const starts = startsByChannel.get(channel) ?? 0;
    const attended = attendedByChannel.get(channel) ?? 0;
    const conversionRate = visits > 0 ? (regCount / visits) * 100 : null;
    const attendanceRate =
      hasAttendanceData && regCount > 0 ? (attended / regCount) * 100 : null;

    return {
      channel,
      registrations: regCount,
      sharePct: totalRegistrations > 0 ? (regCount / totalRegistrations) * 100 : 0,
      visits,
      formStarts: starts,
      conversionRate,
      attendedAny: attended,
      attendanceRate,
      isTopChannel: false,
      isBestConversion: false,
    };
  });

  rawChannels.sort((a, b) => b.registrations - a.registrations || b.visits - a.visits);

  if (rawChannels.length > 0 && rawChannels[0].registrations > 0) {
    rawChannels[0].isTopChannel = true;
  }

  let bestConvRow: ChannelLeaderboardRow | null = null;
  for (const row of rawChannels) {
    if (
      row.registrations > 0 &&
      row.conversionRate !== null &&
      (!bestConvRow || row.conversionRate > (bestConvRow.conversionRate ?? -1))
    ) {
      bestConvRow = row;
    }
  }
  if (bestConvRow) {
    bestConvRow.isBestConversion = true;
  }

  // Channel trend over days (top 4 channels by registrations)
  const channelTrendKeys = rawChannels
    .filter((c) => c.registrations > 0)
    .slice(0, 4)
    .map((c) => c.channel);

  const dayChannelCounts = new Map<string, Map<string, number>>();
  for (const reg of registrations) {
    const day = toIsoDay(reg.createdAt);
    const ch = reg.channel.trim().toLowerCase() || 'direct';
    if (!day || !channelTrendKeys.includes(ch)) continue;
    if (!dayChannelCounts.has(day)) {
      dayChannelCounts.set(day, new Map());
    }
    const inner = dayChannelCounts.get(day)!;
    inner.set(ch, (inner.get(ch) ?? 0) + 1);
  }

  const sortedTrendDays = Array.from(dayChannelCounts.keys()).sort();
  const channelTrendSeries = sortedTrendDays.map((day) => {
    const entry: Record<string, string | number> = {
      day,
      label: formatShortDayLabel(day),
    };
    const counts = dayChannelCounts.get(day)!;
    for (const key of channelTrendKeys) {
      entry[key] = counts.get(key) ?? 0;
    }
    return entry;
  });

  // Self-reported vs Tracked comparison table
  const pairMap = new Map<string, SourceComparisonRow>();
  for (const reg of registrations) {
    const selfReported = reg.selfReportedSource.trim() || 'Unspecified';
    const trackedChannel = reg.channel.trim() || 'direct';
    const key = `${selfReported}:::${trackedChannel}`;
    const existing = pairMap.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      pairMap.set(key, {
        selfReported,
        trackedChannel,
        count: 1,
        status: doesSelfReportedMatchChannel(selfReported, trackedChannel) ? 'match' : 'mismatch',
      });
    }
  }
  const sourceMismatches = Array.from(pairMap.values()).sort((a, b) => b.count - a.count);

  // Referral leaderboard (referredBy tickets bringing most registrants)
  const ticketOwnerMap = new Map<string, { name: string; email: string }>();
  for (const reg of registrations) {
    if (reg.ticketNumber) {
      ticketOwnerMap.set(reg.ticketNumber.toUpperCase(), {
        name: reg.name,
        email: reg.email,
      });
    }
  }

  const referralCounts = new Map<string, number>();
  for (const reg of registrations) {
    const refTicket = reg.referredBy.trim().toUpperCase();
    if (!refTicket) continue;
    referralCounts.set(refTicket, (referralCounts.get(refTicket) ?? 0) + 1);
  }

  const referrals: ReferralLeaderboardRow[] = Array.from(referralCounts.entries())
    .map(([ticketNumber, count]) => {
      const owner = ticketOwnerMap.get(ticketNumber);
      return {
        ticketNumber,
        referrerName: owner?.name ?? 'External / Unknown',
        referrerEmail: owner?.email ?? '',
        count,
      };
    })
    .sort((a, b) => b.count - a.count);

  return {
    totalRegistrations,
    targetRegistrations,
    targetPct,
    todayRegistrations,
    totalVisits,
    formStarts,
    visitToRegRate,
    visitToStartRate,
    startToRegRate,
    emailOpenRate,
    emailBounceRate,
    emailTrackedCount,
    stageSplit,
    topIndustries,
    attendanceByDay,
    hasAttendanceData,
    attendanceSummary: {
      day1: day1Attended,
      day2: day2Attended,
      day3: day3Attended,
      uniqueAttended,
    },
    channels: rawChannels,
    channelTrendKeys,
    channelTrendSeries,
    sourceMismatches,
    referrals,
  };
}

export function exportRegistrationsToCsv(rows: AdminRegistration[]): string {
  const headers = [
    'Ticket Number',
    'Full Name',
    'Email',
    'WhatsApp',
    'Stage',
    'Industry',
    'Challenge',
    'Channel',
    'Self-Reported Source',
    'Self-Reported Other',
    'Friend Referral',
    'Referred By Ticket',
    'UTM Source',
    'UTM Medium',
    'UTM Campaign',
    'Landing Path',
    'Referrer',
    'Day 1 Attended',
    'Day 2 Attended',
    'Day 3 Attended',
    'Email Status',
    'Created At',
  ];

  const escapeCsv = (value: unknown): string => {
    const str = String(value ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.map(escapeCsv).join(',')];

  for (const r of rows) {
    lines.push(
      [
        r.ticketNumber,
        r.name,
        r.email,
        r.whatsapp,
        r.stage,
        r.industry,
        r.challenge,
        r.channel,
        r.selfReportedSource,
        r.selfReportedOther,
        r.friendReferral,
        r.referredBy,
        r.utm.source,
        r.utm.medium,
        r.utm.campaign,
        r.landingPath,
        r.referrer,
        r.attendance.day1 ? 'Yes' : 'No',
        r.attendance.day2 ? 'Yes' : 'No',
        r.attendance.day3 ? 'Yes' : 'No',
        r.emailStatus,
        r.createdAt ? r.createdAt.toISOString() : '',
      ]
        .map(escapeCsv)
        .join(',')
    );
  }

  return lines.join('\r\n');
}
