import { useMemo, useState } from 'react';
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
import { AlertCircle, Check } from 'lucide-react';
import type { AdminRegistration, AdminRole, EmailLogRecord } from '../../../services/adminService';
import {
  computeEmailAnalytics,
  markRegistrationAsBounced,
  type EmailEventRecord,
  type EmailQueueItemRecord,
  type EmailTemplateRecord,
} from '../../../services/emailService';
import { maskEmail } from '../../../utils/piiMask';

interface EmailAnalyticsPanelProps {
  currentRole: AdminRole;
  templates: EmailTemplateRecord[];
  emailLogs: EmailLogRecord[];
  emailEvents: EmailEventRecord[];
  registrations: AdminRegistration[];
  queueItems: EmailQueueItemRecord[];
  dailyCap: number;
  onRefresh: () => Promise<void>;
}

export function EmailAnalyticsPanel({
  currentRole,
  templates,
  emailLogs,
  emailEvents,
  registrations,
  queueItems,
  dailyCap,
  onRefresh,
}: EmailAnalyticsPanelProps) {
  const [logStatusFilter, setLogStatusFilter] = useState<
    'all' | 'sent' | 'opened' | 'bounced' | 'failed'
  >('all');
  const [busyLogId, setBusyLogId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canRevealOrBounce = currentRole === 'owner' || currentRole === 'admin' || currentRole === 'editor';

  const summary = useMemo(
    () =>
      computeEmailAnalytics({
        templates,
        emailLogs,
        emailEvents,
        registrations,
        queueItems,
        dailyCap,
      }),
    [templates, emailLogs, emailEvents, registrations, queueItems, dailyCap]
  );

  const filteredLogs = useMemo(() => {
    if (logStatusFilter === 'all') return emailLogs.slice(0, 100);
    return emailLogs.filter((l) => l.status === logStatusFilter).slice(0, 100);
  }, [emailLogs, logStatusFilter]);

  const handleMarkBounced = async (log: EmailLogRecord) => {
    if (!canRevealOrBounce || !log.registrationId) return;
    setBusyLogId(log.id);
    setNotice(null);
    try {
      await markRegistrationAsBounced({
        registrationId: log.registrationId,
        email: log.email,
        logId: log.id,
      });
      await onRefresh();
      setNotice(`Marked ${maskEmail(log.email)} as bounced and suppressed future sends.`);
    } finally {
      setBusyLogId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Sent', value: String(summary.totalSent), sub: `${summary.deliveredCount} delivered` },
          { label: 'Delivery rate', value: `${summary.deliveryRate}%`, sub: 'SMTP accepted' },
          {
            label: 'Estimated open rate',
            value: `${summary.estimatedOpenRate}%`,
            sub: `${summary.estimatedOpensCount} estimated opens`,
          },
          {
            label: 'Click rate',
            value: `${summary.clickRate}%`,
            sub: `${summary.uniqueClicksCount} clicked`,
          },
          {
            label: 'Bounce rate',
            value: `${summary.bounceRate}%`,
            sub: `${summary.bouncesCount} bounced`,
          },
          {
            label: 'Unsubscribe rate',
            value: `${summary.unsubscribeRate}%`,
            sub: `${summary.unsubscribesCount} unsubscribed`,
          },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-white/12 bg-[#12121B] p-4">
            <p className="text-[11px] font-medium text-white/55">{kpi.label}</p>
            <p className="mt-1.5 font-mono text-2xl font-extrabold text-white tabular-nums">
              {kpi.value}
            </p>
            <p className="mt-1 text-[11px] text-[#A78BFA]">{kpi.sub}</p>
          </div>
        ))}
      </section>

      <p className="rounded-xl border border-white/10 bg-[#12121B] px-4 py-2.5 text-xs text-white/60">
        <strong className="text-[#DDD6FE]">Tracking note:</strong> Open counts are{' '}
        <em>estimated opens</em> because Apple Mail Privacy Protection pre-fetches images and can
        inflate opens. Clicks and bounces are exact.
      </p>

      {/* Queue Health Strip */}
      <section className="grid gap-3 rounded-2xl border border-white/12 bg-[#12121B] p-4 sm:grid-cols-3">
        <div>
          <p className="text-[11px] text-white/55">Sent today (UTC)</p>
          <p className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
            {summary.sentToday} / {dailyCap}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-white/55">Remaining daily cap</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#DDD6FE] tabular-nums">
            {summary.remainingCap}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-white/55">Queue failures</p>
          <p
            className={`mt-1 font-mono text-xl font-bold tabular-nums ${
              summary.failuresCount > 0 ? 'text-red-300' : 'text-emerald-300'
            }`}
          >
            {summary.failuresCount}
          </p>
        </div>
      </section>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Per-Email Sequence Performance */}
        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5">
          <h3 className="font-display text-base font-bold text-white">
            Performance per email
          </h3>
          <p className="text-xs text-white/55">Sent, estimated opens, and clicks across templates</p>
          {summary.perEmailStats.length === 0 ? (
            <p className="py-16 text-center text-xs text-white/45">No sent email data yet.</p>
          ) : (
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.perEmailStats}>
                  <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
                  <XAxis dataKey="name" stroke="#9CA3AF" fontSize={11} />
                  <YAxis stroke="#9CA3AF" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0A0A0F',
                      borderColor: '#5B21B6',
                      borderRadius: '12px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="sent" name="Sent" fill="#5B21B6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="opens" name="Est. Opens" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="clicks" name="Clicks" fill="#DDD6FE" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Opens & Clicks Per Day */}
        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5">
          <h3 className="font-display text-base font-bold text-white">Opens & clicks per day</h3>
          <p className="text-xs text-white/55">Daily engagement activity</p>
          {summary.dailyTrend.length === 0 ? (
            <p className="py-16 text-center text-xs text-white/45">No daily activity logged yet.</p>
          ) : (
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={summary.dailyTrend}>
                  <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
                  <XAxis dataKey="day" stroke="#9CA3AF" fontSize={11} />
                  <YAxis stroke="#9CA3AF" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0A0A0F',
                      borderColor: '#5B21B6',
                      borderRadius: '12px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="opens"
                    name="Est. Opens"
                    stroke="#8B5CF6"
                    fill="#5B21B6"
                    fillOpacity={0.35}
                  />
                  <Area
                    type="monotone"
                    dataKey="clicks"
                    name="Clicks"
                    stroke="#DDD6FE"
                    fill="#8B5CF6"
                    fillOpacity={0.2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Breakdowns: By Channel, By Stage, Top Links */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5">
          <h3 className="text-sm font-semibold text-white">By channel</h3>
          {summary.byChannel.length === 0 ? (
            <p className="mt-4 text-xs text-white/45">No channel email metrics yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-white/8 text-xs">
              {summary.byChannel.map((row) => (
                <li key={row.channel} className="flex items-center justify-between py-2.5">
                  <span className="font-mono text-white/85">{row.channel}</span>
                  <span className="font-mono text-[11px] text-[#DDD6FE] tabular-nums">
                    {row.openRate}% open · {row.clickRate}% click
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5">
          <h3 className="text-sm font-semibold text-white">By founder stage</h3>
          {summary.byStage.length === 0 ? (
            <p className="mt-4 text-xs text-white/45">No stage email metrics yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-white/8 text-xs">
              {summary.byStage.map((row) => (
                <li key={row.stage} className="flex items-center justify-between py-2.5">
                  <span className="capitalize text-white/85">{row.stage}</span>
                  <span className="font-mono text-[11px] text-[#DDD6FE] tabular-nums">
                    {row.openRate}% open · {row.clickRate}% click
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5">
          <h3 className="text-sm font-semibold text-white">Top clicked links</h3>
          {summary.topLinks.length === 0 ? (
            <p className="mt-4 text-xs text-white/45">No link clicks recorded yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-white/8 text-xs">
              {summary.topLinks.map((row) => (
                <li key={row.url} className="flex items-center justify-between gap-2 py-2.5">
                  <span className="truncate font-mono text-[11px] text-white/80">{row.url}</span>
                  <span className="shrink-0 font-mono text-[#A78BFA] tabular-nums">
                    {row.clicks}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Email Delivery & Bounce Logs */}
      <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">Delivery & bounce log</h3>
            <p className="text-xs text-white/55">
              Mark hard bounces manually from Gmail replies or review SMTP status
            </p>
          </div>
          <select
            aria-label="Filter email logs by status"
            value={logStatusFilter}
            onChange={(e) => setLogStatusFilter(e.target.value as typeof logStatusFilter)}
            className="min-h-[38px] rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white outline-none"
          >
            <option value="all">All statuses</option>
            <option value="sent">Sent</option>
            <option value="opened">Estimated opened</option>
            <option value="bounced">Bounced</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        {notice && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-[#DDD6FE]">
            <Check className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
            <span>{notice}</span>
          </p>
        )}

        {filteredLogs.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 px-4 py-10 text-center text-xs text-white/50">
            No email delivery logs match this filter yet.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[11px] font-medium text-white/50">
                  <th className="py-2.5 pr-3">Recipient</th>
                  <th className="px-3 py-2.5">Subject</th>
                  <th className="px-3 py-2.5">Sent</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="pl-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-white/80">
                      {maskEmail(log.email)}
                    </td>
                    <td className="max-w-[220px] truncate px-3 py-2.5 text-white/85">
                      {log.subject || log.type}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-white/60 tabular-nums">
                      {log.sentAt
                        ? log.sentAt.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })
                        : '—'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] capitalize">
                      <span
                        className={
                          log.status === 'bounced' || log.status === 'failed'
                            ? 'text-red-300'
                            : log.status === 'opened'
                            ? 'text-[#A78BFA]'
                            : 'text-emerald-300'
                        }
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="pl-3 py-2.5 text-right">
                      {log.status !== 'bounced' && log.registrationId && canRevealOrBounce && (
                        <button
                          type="button"
                          disabled={busyLogId === log.id}
                          onClick={() => void handleMarkBounced(log)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-red-400/25 bg-red-950/25 px-2.5 text-[11px] font-semibold text-red-200 hover:bg-red-950/45 disabled:opacity-50"
                        >
                          <AlertCircle className="h-3 w-3" aria-hidden="true" />
                          <span>{busyLogId === log.id ? 'Updating...' : 'Mark as bounced'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
