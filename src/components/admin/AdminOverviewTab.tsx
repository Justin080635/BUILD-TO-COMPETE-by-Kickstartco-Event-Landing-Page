import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, BarChart3, MailOpen, Sparkles, TrendingUp, Users } from 'lucide-react';
import type { AdminRegistration } from '../../services/adminService';
import {
  buildRegistrationsPerDay,
  type AdminAnalytics,
  type DateRangeOption,
} from '../../utils/adminAnalytics';
import { CountUpNumber } from '../CountUpNumber';

interface AdminOverviewTabProps {
  analytics: AdminAnalytics;
  registrations: AdminRegistration[];
  loading: boolean;
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-2xl border border-white/10 bg-[#12121B]"
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="h-80 animate-pulse rounded-2xl border border-white/10 bg-[#12121B] lg:col-span-8" />
        <div className="h-80 animate-pulse rounded-2xl border border-white/10 bg-[#12121B] lg:col-span-4" />
      </div>
    </div>
  );
}

function TargetProgressRing({ percent }: { percent: number }) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const targetOffset = circumference - (clamped / 100) * circumference;

  return (
    <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90 shrink-0" aria-hidden="true">
      <circle
        cx="28"
        cy="28"
        r={radius}
        fill="none"
        stroke="rgba(255,255,255,0.1)"
        strokeWidth="5"
      />
      <motion.circle
        cx="28"
        cy="28"
        r={radius}
        fill="none"
        stroke="#8B5CF6"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        initial={{ strokeDashoffset: circumference }}
        animate={{ strokeDashoffset: targetOffset }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-white/15 bg-[#0A0A0F]/95 px-3 py-2 text-xs shadow-xl backdrop-blur-md">
      <p className="font-medium text-white/70">{label}</p>
      <p className="mt-0.5 font-mono text-sm font-semibold text-[#DDD6FE] tabular-nums">
        {payload[0]?.value ?? 0}
      </p>
    </div>
  );
}

export function AdminOverviewTab({
  analytics,
  registrations,
  loading,
}: AdminOverviewTabProps) {
  const [dateRange, setDateRange] = useState<DateRangeOption>('30d');

  const dailySeries = useMemo(
    () => buildRegistrationsPerDay(registrations, dateRange),
    [registrations, dateRange]
  );

  if (loading) {
    return <OverviewSkeleton />;
  }

  const funnelMax = Math.max(analytics.totalVisits, analytics.formStarts, analytics.totalRegistrations, 1);

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {/* 1. Total Registrations */}
        <div className="rounded-2xl border border-white/12 bg-[#12121B] p-4 sm:p-5">
          <p className="text-xs font-medium text-white/55">Total registrations</p>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-white sm:text-3xl">
            <CountUpNumber value={analytics.totalRegistrations} />
          </p>
          <p className="mt-1 text-[11px] text-[#A78BFA]">
            Target {analytics.targetRegistrations} seats
          </p>
        </div>

        {/* 2. Progress vs 500 Target (with animated ring) */}
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#8B5CF6]/35 bg-[#12121B] p-4 sm:p-5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-white/55">Target progress</p>
            <p className="mt-2 font-mono text-xl font-bold tracking-tight text-[#DDD6FE] sm:text-2xl">
              <CountUpNumber value={analytics.targetPct} decimals={1} suffix="%" />
            </p>
            <p className="mt-1 truncate font-mono text-[11px] text-white/50 tabular-nums">
              {analytics.totalRegistrations} / {analytics.targetRegistrations}
            </p>
          </div>
          <TargetProgressRing percent={analytics.targetPct} />
        </div>

        {/* 3. Today's Registrations */}
        <div className="rounded-2xl border border-white/12 bg-[#12121B] p-4 sm:p-5">
          <p className="text-xs font-medium text-white/55">Today</p>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-white sm:text-3xl">
            <CountUpNumber value={analytics.todayRegistrations} />
          </p>
          <p className="mt-1 text-[11px] text-white/45">New seats today</p>
        </div>

        {/* 4. Visit -> Registration Conversion Rate */}
        <div className="rounded-2xl border border-white/12 bg-[#12121B] p-4 sm:p-5">
          <p className="text-xs font-medium text-white/55">Conversion rate</p>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {analytics.visitToRegRate !== null ? (
              <CountUpNumber value={analytics.visitToRegRate} decimals={1} suffix="%" />
            ) : (
              <span className="text-white/40">—</span>
            )}
          </p>
          <p className="mt-1 font-mono text-[11px] text-white/45 tabular-nums">
            {analytics.totalVisits} visits
          </p>
        </div>

        {/* 5. Email Open Rate */}
        <div className="rounded-2xl border border-white/12 bg-[#12121B] p-4 sm:p-5">
          <p className="text-xs font-medium text-white/55">Email open rate</p>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {analytics.emailOpenRate !== null ? (
              <CountUpNumber value={analytics.emailOpenRate} decimals={1} suffix="%" />
            ) : (
              <span className="text-white/40">—</span>
            )}
          </p>
          <p className="mt-1 font-mono text-[11px] text-white/45 tabular-nums">
            {analytics.emailTrackedCount > 0 ? `${analytics.emailTrackedCount} sent` : 'No sends logged'}
          </p>
        </div>

        {/* 6. Email Bounce Rate */}
        <div className="rounded-2xl border border-white/12 bg-[#12121B] p-4 sm:p-5">
          <p className="text-xs font-medium text-white/55">Email bounce rate</p>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {analytics.emailBounceRate !== null ? (
              <CountUpNumber value={analytics.emailBounceRate} decimals={1} suffix="%" />
            ) : (
              <span className="text-white/40">—</span>
            )}
          </p>
          <p className="mt-1 text-[11px] text-white/45">Delivery health</p>
        </div>
      </div>

      {/* Primary Row: Registrations per Day + Funnel */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Registrations per Day AreaChart */}
        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-white">
                Registrations per day
              </h2>
              <p className="text-xs text-white/55">Daily seat reservations across all channels</p>
            </div>

            <div
              role="group"
              aria-label="Date range"
              className="inline-flex rounded-xl border border-white/12 bg-[#0A0A0F] p-1"
            >
              {(['7d', '30d', 'all'] as DateRangeOption[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDateRange(opt)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold uppercase transition-colors ${
                    dateRange === opt
                      ? 'bg-[#5B21B6] text-white'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          {analytics.totalRegistrations === 0 ? (
            <div className="mt-6 flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 px-6 text-center">
              <TrendingUp className="h-6 w-6 text-[#A78BFA]/70" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-white">No registrations yet</p>
              <p className="mt-1 max-w-xs text-xs text-white/55">
                Daily sign-up volume will trace here automatically once your first founders claim seats.
              </p>
            </div>
          ) : (
            <div className="mt-5 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySeries} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="btcRegGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.55} />
                      <stop offset="95%" stopColor="#5B21B6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={22}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#A78BFA"
                    strokeWidth={2.5}
                    fill="url(#btcRegGradient)"
                    isAnimationActive
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Funnel Breakdown */}
        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6 lg:col-span-4">
          <h2 className="font-display text-lg font-bold tracking-tight text-white">
            Conversion funnel
          </h2>
          <p className="text-xs text-white/55">Visits to form started to seat claimed</p>

          {analytics.totalVisits === 0 && analytics.totalRegistrations === 0 ? (
            <div className="mt-6 flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 px-5 text-center">
              <Sparkles className="h-6 w-6 text-[#A78BFA]/70" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-white">Waiting for funnel traffic</p>
              <p className="mt-1 text-xs text-white/55">
                Page visits, form starts, and submissions populate this funnel live.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              {/* Step 1: Visits */}
              <div>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-medium text-white/80">1. Page visits</span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {analytics.totalVisits}
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#DDD6FE]"
                    style={{ width: `${Math.max(4, (analytics.totalVisits / funnelMax) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-white/50">
                <span className="inline-flex items-center gap-1">
                  <ArrowRight className="h-3 w-3 text-[#8B5CF6]" aria-hidden="true" />
                  Start rate
                </span>
                <span className="font-mono tabular-nums">
                  {analytics.visitToStartRate !== null
                    ? `${analytics.visitToStartRate.toFixed(1)}% · ${(100 - analytics.visitToStartRate).toFixed(1)}% drop`
                    : '—'}
                </span>
              </div>

              {/* Step 2: Form Started */}
              <div>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-medium text-white/80">2. Form started</span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {analytics.formStarts}
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#A78BFA]"
                    style={{
                      width: `${Math.max(
                        analytics.formStarts > 0 ? 6 : 0,
                        (analytics.formStarts / funnelMax) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-white/50">
                <span className="inline-flex items-center gap-1">
                  <ArrowRight className="h-3 w-3 text-[#8B5CF6]" aria-hidden="true" />
                  Completion rate
                </span>
                <span className="font-mono tabular-nums">
                  {analytics.startToRegRate !== null
                    ? `${analytics.startToRegRate.toFixed(1)}% · ${Math.max(0, 100 - analytics.startToRegRate).toFixed(1)}% drop`
                    : '—'}
                </span>
              </div>

              {/* Step 3: Registered */}
              <div>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-medium text-white/80">3. Registered</span>
                  <span className="font-mono font-semibold text-[#DDD6FE] tabular-nums">
                    {analytics.totalRegistrations}
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#8B5CF6]"
                    style={{
                      width: `${Math.max(
                        analytics.totalRegistrations > 0 ? 6 : 0,
                        (analytics.totalRegistrations / funnelMax) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Second Row: Stage Split & Top Industries */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Stage Split */}
        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-white">
                Founder stage split
              </h2>
              <p className="text-xs text-white/55">Aspiring vs existing builders</p>
            </div>
            <Users className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
          </div>

          {analytics.totalRegistrations === 0 ? (
            <div className="mt-6 flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 px-5 text-center">
              <p className="text-xs text-white/55">Stage breakdown appears once registrants join.</p>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {analytics.stageSplit.map((item, idx) => (
                <div key={item.stage}>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-medium text-white/85">{item.label}</span>
                    <span className="font-mono text-white/75 tabular-nums">
                      {item.count} ({item.pct.toFixed(0)}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0
                          ? 'bg-[#8B5CF6]'
                          : idx === 1
                          ? 'bg-[#DDD6FE]'
                          : 'bg-[#5B21B6]'
                      }`}
                      style={{ width: `${Math.max(item.count > 0 ? 4 : 0, item.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Top Industries */}
        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-white">
                Top industries
              </h2>
              <p className="text-xs text-white/55">Most represented business categories</p>
            </div>
            <BarChart3 className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
          </div>

          {analytics.topIndustries.length === 0 ? (
            <div className="mt-6 flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 px-5 text-center">
              <p className="text-xs text-white/55">Industry insights appear once registrations arrive.</p>
            </div>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.topIndustries}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                >
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="industry"
                    width={132}
                    tick={{ fill: 'rgba(255,255,255,0.78)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar
                    dataKey="count"
                    fill="#8B5CF6"
                    radius={[0, 8, 8, 0]}
                    barSize={18}
                    isAnimationActive
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Attendance by Day — ONLY shown once check-in has data */}
      {analytics.hasAttendanceData && (
        <section className="rounded-2xl border border-[#8B5CF6]/35 bg-[#12121B] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-white">
                Attendance by day
              </h2>
              <p className="text-xs text-white/55">
                Live conference check-ins ({analytics.attendanceSummary.uniqueAttended} unique attendees)
              </p>
            </div>
            <MailOpen className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
          </div>

          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.attendanceByDay}
                margin={{ top: 10, right: 16, left: -20, bottom: 0 }}
              >
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'rgba(255,255,255,0.75)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} />
                <Bar
                  dataKey="count"
                  fill="#A78BFA"
                  radius={[10, 10, 0, 0]}
                  barSize={44}
                  isAnimationActive
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  );
}
