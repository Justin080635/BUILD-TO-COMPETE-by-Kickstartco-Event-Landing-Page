import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Check, Copy, Download, Link2, Sparkles, Ticket } from 'lucide-react';
import { eventConfig, type PartnerItem } from '../../config/eventConfig';
import type { AdminRole } from '../../services/adminService';
import type { AdminAnalytics } from '../../utils/adminAnalytics';
import { generateQrDataUrl } from '../../utils/ticketGenerator';

interface AdminChannelsTabProps {
  analytics: AdminAnalytics;
  partners: PartnerItem[];
  loading: boolean;
  currentRole?: AdminRole;
}

const LINE_COLORS = ['#A78BFA', '#DDD6FE', '#7C3AED', '#C4B5FD'];

function ChannelTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-white/15 bg-[#0A0A0F]/95 px-3 py-2 text-xs shadow-xl backdrop-blur-md">
      <p className="font-medium text-white/75">{label}</p>
      <div className="mt-1 space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="text-white/70">{entry.name}</span>
            <span className="font-mono font-semibold text-[#DDD6FE] tabular-nums">
              {entry.value ?? 0}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminChannelsTab({
  analytics,
  partners,
  loading,
  currentRole,
}: AdminChannelsTabProps) {
  const [presetKey, setPresetKey] = useState('whatsapp');
  const [customSource, setCustomSource] = useState('partner_campaign');
  const [utmMedium, setUtmMedium] = useState('social');
  const [utmCampaign, setUtmCampaign] = useState('btc_2026');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [qrUrl, setQrUrl] = useState('');

  const linkPresets = useMemo(() => {
    const base = [
      { key: 'whatsapp', label: 'WhatsApp Community', source: 'whatsapp', medium: 'community' },
      { key: 'linkedin', label: 'LinkedIn', source: 'linkedin', medium: 'social' },
      { key: 'instagram', label: 'Instagram', source: 'instagram', medium: 'social' },
    ];

    for (const speaker of eventConfig.speakers.list) {
      base.push({
        key: `speaker_${speaker.id}`,
        label: `Speaker · ${speaker.name}`,
        source: `speaker_${speaker.id.replace(/-/g, '_')}`,
        medium: 'speaker',
      });
    }

    for (const partner of partners) {
      const slug = partner.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      base.push({
        key: `partner_${slug}`,
        label: `Partner · ${partner.name}`,
        source: `partner_${slug}`,
        medium: 'partner',
      });
    }

    base.push({ key: 'custom', label: 'Custom UTM', source: customSource, medium: utmMedium });
    return base;
  }, [partners, customSource, utmMedium]);

  const activePreset = useMemo(
    () => linkPresets.find((p) => p.key === presetKey) ?? linkPresets[0],
    [linkPresets, presetKey]
  );

  const resolvedSource =
    presetKey === 'custom' ? customSource.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_') || 'custom' : activePreset.source;
  const resolvedMedium =
    presetKey === 'custom' ? utmMedium.trim().toLowerCase() || 'social' : activePreset.medium;

  const builtLink = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://buildtocompete.org';
    const params = new URLSearchParams();
    params.set('utm_source', resolvedSource);
    if (resolvedMedium) params.set('utm_medium', resolvedMedium);
    if (utmCampaign.trim()) params.set('utm_campaign', utmCampaign.trim());
    return `${origin}/?${params.toString()}#register`;
  }, [resolvedSource, resolvedMedium, utmCampaign]);

  useEffect(() => {
    let cancelled = false;
    void generateQrDataUrl(builtLink).then((dataUrl) => {
      if (!cancelled) setQrUrl(dataUrl);
    });
    return () => {
      cancelled = true;
    };
  }, [builtLink]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(builtLink);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  const handleDownloadQr = () => {
    if (!qrUrl) return;
    const link = document.createElement('a');
    link.href = qrUrl;
    link.download = `btc-2026-utm-${resolvedSource}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-64 animate-pulse rounded-2xl border border-white/10 bg-[#12121B]" />
        <div className="h-72 animate-pulse rounded-2xl border border-white/10 bg-[#12121B]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Ranked Channel Leaderboard */}
      <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-white">
              Channel leaderboard
            </h2>
            <p className="text-xs text-white/55">
              Ranked by registrations with share of total and visit-to-seat conversion
            </p>
          </div>
          <Award className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
        </div>

        {analytics.channels.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 px-5 py-10 text-center">
            <p className="text-sm font-semibold text-white">No channel traffic recorded yet</p>
            <p className="mt-1 text-xs text-white/55">
              Generate a tracked UTM link below and share it to start ranking acquisition sources.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile compact rows */}
            <div className="mt-4 divide-y divide-white/10 md:hidden">
              {analytics.channels.map((row, idx) => (
                <div key={row.channel} className="py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-xs text-white/45 tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="truncate font-semibold text-white">{row.channel}</span>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#DDD6FE] tabular-nums">
                      {row.registrations} ({row.sharePct.toFixed(0)}%)
                    </span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/60">
                    <span className="font-mono tabular-nums">{row.visits} visits</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {row.conversionRate !== null ? `${row.conversionRate.toFixed(1)}% conv` : '—'}
                    </span>
                    {analytics.hasAttendanceData && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {row.attendanceRate !== null ? `${row.attendanceRate.toFixed(0)}% att` : '—'}
                        </span>
                      </>
                    )}
                    {row.isTopChannel && (
                      <span className="font-semibold text-[#A78BFA]">· Top channel</span>
                    )}
                    {row.isBestConversion && (
                      <span className="font-semibold text-[#DDD6FE]">· Best conversion</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop data table */}
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs font-medium text-white/50">
                    <th className="py-2.5 pr-4">Channel</th>
                    <th className="px-4 py-2.5 text-right">Registrations</th>
                    <th className="px-4 py-2.5 text-right">Share</th>
                    <th className="px-4 py-2.5 text-right">Visits</th>
                    <th className="px-4 py-2.5 text-right">Conversion</th>
                    {analytics.hasAttendanceData && (
                      <th className="pl-4 py-2.5 text-right">Attendance</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {analytics.channels.map((row) => (
                    <tr
                      key={row.channel}
                      className={row.isTopChannel ? 'bg-[#5B21B6]/12' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <span className="font-medium text-white">{row.channel}</span>
                          {row.isTopChannel && (
                            <span className="text-[11px] font-semibold text-[#A78BFA]">
                              Top channel
                            </span>
                          )}
                          {row.isBestConversion && (
                            <span className="text-[11px] font-semibold text-[#DDD6FE]">
                              Best conv.
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-white tabular-nums">
                        {row.registrations}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-white/75 tabular-nums">
                        {row.sharePct.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-white/75 tabular-nums">
                        {row.visits}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#DDD6FE] tabular-nums">
                        {row.conversionRate !== null ? `${row.conversionRate.toFixed(1)}%` : '—'}
                      </td>
                      {analytics.hasAttendanceData && (
                        <td className="pl-4 py-3 text-right font-mono text-white/80 tabular-nums">
                          {row.attendanceRate !== null ? `${row.attendanceRate.toFixed(1)}%` : '—'}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Bar Chart + Trend Line per Channel */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6 lg:col-span-6">
          <h3 className="font-display text-base font-bold text-white">
            Registrations by channel
          </h3>
          <p className="text-xs text-white/55">Total seats attributed per source</p>

          {analytics.channels.filter((c) => c.registrations > 0).length === 0 ? (
            <div className="mt-5 flex h-56 items-center justify-center rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 text-xs text-white/50">
              Channel totals chart renders once seats are reserved.
            </div>
          ) : (
            <div className="mt-4 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.channels.slice(0, 8)}
                  margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                >
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="channel"
                    tick={{ fill: 'rgba(255,255,255,0.65)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChannelTooltip />} />
                  <Bar
                    dataKey="registrations"
                    name="Registrations"
                    fill="#8B5CF6"
                    radius={[8, 8, 0, 0]}
                    barSize={28}
                    isAnimationActive
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6 lg:col-span-6">
          <h3 className="font-display text-base font-bold text-white">
            Channel trend over time
          </h3>
          <p className="text-xs text-white/55">Daily registration curve by top sources</p>

          {analytics.channelTrendSeries.length === 0 ? (
            <div className="mt-5 flex h-56 items-center justify-center rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 text-xs text-white/50">
              Multi-day channel trend lines appear after registrations arrive.
            </div>
          ) : (
            <div className="mt-4 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={analytics.channelTrendSeries}
                  margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                >
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChannelTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11, color: '#DDD6FE' }} />
                  {analytics.channelTrendKeys.map((key, idx) => (
                    <Line
                      key={key}
                      type="monotone"
                      dataKey={key}
                      name={key}
                      stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      isAnimationActive
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Self-Reported vs Tracked Mismatch + Referral Leaderboard */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6 lg:col-span-7">
          <h3 className="font-display text-base font-bold text-white">
            Self-reported vs tracked channel
          </h3>
          <p className="text-xs text-white/55">
            Spot dark-social mismatches where links lacked UTMs
          </p>

          {analytics.sourceMismatches.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 px-4 py-8 text-center text-xs text-white/50">
              No attribution comparisons yet.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs font-medium text-white/50">
                    <th className="py-2 pr-3">Self-reported</th>
                    <th className="px-3 py-2">Tracked channel</th>
                    <th className="px-3 py-2 text-right">Count</th>
                    <th className="pl-3 py-2 text-right">Signal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {analytics.sourceMismatches.slice(0, 10).map((row) => (
                    <tr key={`${row.selfReported}-${row.trackedChannel}`}>
                      <td className="py-2.5 pr-3 text-white/85">{row.selfReported}</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-[#DDD6FE]">
                        {row.trackedChannel}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                        {row.count}
                      </td>
                      <td className="pl-3 py-2.5 text-right text-xs font-medium">
                        {row.status === 'mismatch' ? (
                          <span className="text-[#A78BFA]">Mismatch</span>
                        ) : (
                          <span className="text-white/45">Aligned</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Referral Leaderboard */}
        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Referral leaderboard
              </h3>
              <p className="text-xs text-white/55">Ticket holders bringing the most seats</p>
            </div>
            <Ticket className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
          </div>

          {analytics.referrals.length === 0 ? (
            <div className="mt-5 flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 px-4 text-center">
              <Sparkles className="h-5 w-5 text-[#A78BFA]/70" aria-hidden="true" />
              <p className="mt-2 text-xs text-white/55">
                Shared ticket links with <span className="font-mono text-white/75">?ref=</span> will rank here.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-white/10">
              {analytics.referrals.slice(0, 8).map((ref, idx) => (
                <div key={ref.ticketNumber} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {idx + 1}. {currentRole === 'viewer' ? 'Ticket holder' : ref.referrerName}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-[#A78BFA] tabular-nums">
                      {ref.ticketNumber}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-base font-bold text-[#DDD6FE] tabular-nums">
                      {ref.count}
                    </p>
                    <p className="text-[11px] text-white/45">
                      {ref.count === 1 ? 'invite' : 'invites'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* UTM Link & QR Code Builder */}
      <section className="rounded-2xl border border-[#8B5CF6]/35 bg-[#12121B] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-white">
              Tracked link & QR builder
            </h3>
            <p className="text-xs text-white/55">
              Pick a channel, speaker, or partner to generate a ready-to-share UTM URL and QR pass
            </p>
          </div>
          <Link2 className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-8">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-white/65">Source preset</span>
                <select
                  value={presetKey}
                  onChange={(e) => setPresetKey(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-sm text-white outline-none focus:border-[#8B5CF6]"
                >
                  {linkPresets.map((preset) => (
                    <option key={preset.key} value={preset.key}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-white/65">Campaign tag</span>
                <input
                  type="text"
                  value={utmCampaign}
                  onChange={(e) => setUtmCampaign(e.target.value)}
                  placeholder="btc_2026"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 font-mono text-sm text-white outline-none focus:border-[#8B5CF6]"
                />
              </label>
            </div>

            {presetKey === 'custom' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-medium text-white/65">utm_source</span>
                  <input
                    type="text"
                    value={customSource}
                    onChange={(e) => setCustomSource(e.target.value)}
                    placeholder="e.g. founder_podcast"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 font-mono text-sm text-white outline-none focus:border-[#8B5CF6]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-white/65">utm_medium</span>
                  <input
                    type="text"
                    value={utmMedium}
                    onChange={(e) => setUtmMedium(e.target.value)}
                    placeholder="e.g. audio"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 font-mono text-sm text-white outline-none focus:border-[#8B5CF6]"
                  />
                </label>
              </div>
            )}

            <div className="rounded-xl border border-white/12 bg-[#0A0A0F] p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                Generated Share URL
              </p>
              <p className="mt-1 break-all font-mono text-xs text-[#DDD6FE]">{builtLink}</p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#9F7AEA] to-[#5B21B6] px-5 py-2.5 text-xs font-semibold text-white transition-transform hover:-translate-y-0.5"
              >
                {copiedUrl ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Copied URL</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copy UTM link</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadQr}
                disabled={!qrUrl}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50"
              >
                <Download className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
                <span>Download QR PNG</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center lg:col-span-4">
            <div className="rounded-2xl border border-white/20 bg-white p-3">
              {qrUrl ? (
                <img
                  src={qrUrl}
                  alt={`QR code for ${resolvedSource}`}
                  className="h-36 w-36"
                />
              ) : (
                <div className="h-36 w-36 bg-white/80" />
              )}
            </div>
            <p className="mt-2 font-mono text-xs text-white/60">
              channel: {resolvedSource}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
