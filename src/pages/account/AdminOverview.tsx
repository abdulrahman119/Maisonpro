import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Area, AreaChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts'
import { Empty, Loaded } from '../../components/ui'
import { adminAuditLog, adminDashboardStats } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import type { StringKey } from '../../lib/strings'
import type { DashboardStats } from '../../lib/types'

const SEA = '#0e6e78', SUN = '#d99100', EMBER = '#b04326', INK = '#10262b', MUTED = '#4d6267', LINE = '#d3dfe0'

function Kpi({ label, value, hint, tone = 'sea' }: { label: string; value: number | string; hint?: string; tone?: 'sea' | 'sun' | 'ember' }) {
  const bar = { sea: 'bg-sea', sun: 'bg-sun', ember: 'bg-ember' }[tone]
  return (
    <div className="panel relative overflow-hidden p-5">
      <span aria-hidden className={`absolute inset-y-0 start-0 w-1 ${bar}`} />
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-3xl font-extrabold tabular-nums tracking-tight" dir="ltr">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}

function Card({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`panel p-5 ${className}`}>
      <h2 className="mb-4 text-base font-bold">{title}</h2>
      {children}
    </section>
  )
}

function Overview({ s }: { s: DashboardStats }) {
  const { t, number, language } = useI18n()
  const mix = [
    { name: t('nav.sale'), value: s.properties.sale, color: SEA },
    { name: t('nav.rent'), value: s.properties.rent, color: SUN },
  ].filter((x) => x.value > 0)
  const requests = [
    { name: t('request.pending' as StringKey), value: s.requests.pending, color: SUN },
    { name: t('request.accepted' as StringKey), value: s.requests.accepted, color: SEA },
    { name: t('request.completed' as StringKey), value: s.requests.completed, color: '#2e8b57' },
    { name: t('request.declined' as StringKey), value: s.requests.declined, color: EMBER },
  ]
  const short = new Intl.DateTimeFormat(language === 'ar' ? 'ar' : language, { day: 'numeric', month: 'numeric' })
  const series = s.daily.map((d) => ({ ...d, label: short.format(new Date(d.day)) }))
  const awaiting = s.properties.pending + s.services.pending
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={t('admin.kpiListings')} value={number(s.properties.published)} hint={`${number(s.properties.sale)} · ${number(s.properties.rent)}`} />
        <Kpi label={t('admin.kpiServices')} value={number(s.services.published)} />
        <Kpi label={t('admin.kpiUsers')} value={number(s.users.total)} hint={`+${number(s.users.new30)} · 30d`} />
        <Kpi label={t('admin.kpiRequests')} value={number(s.requests.total)} hint={`${number(s.requests.pending)} · ${t('request.pending' as StringKey)}`} />
        <Kpi label={t('admin.kpiPending')} value={number(awaiting)} tone="sun" />
        <Kpi label={t('admin.kpiReports')} value={number(s.reports.open)} tone="ember" />
        <Kpi label={t('admin.kpiProviders')} value={number(s.providers.total)} hint={`${number(s.providers.verified)} ✓`} />
        <Kpi label={t('admin.avgRating')} value={s.reviews.average ?? '—'} hint={`${number(s.reviews.total)}`} />
      </div>

      <Card title={t('admin.chartTitle')}>
        {series.length ? (
          <div className="h-72 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="gReq" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={SEA} stopOpacity={0.35} /><stop offset="100%" stopColor={SEA} stopOpacity={0} /></linearGradient>
                  <linearGradient id="gUsr" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={SUN} stopOpacity={0.35} /><stop offset="100%" stopColor={SUN} stopOpacity={0} /></linearGradient>
                </defs>
                <CartesianGrid stroke={LINE} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: MUTED, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
                <YAxis allowDecimals={false} tick={{ fill: MUTED, fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: `1px solid ${LINE}` }} labelStyle={{ color: INK, fontWeight: 700 }} />
                <Legend wrapperStyle={{ fontSize: 13 }} />
                <Area type="monotone" dataKey="requests" name={t('admin.chartRequests')} stroke={SEA} strokeWidth={2.5} fill="url(#gReq)" />
                <Area type="monotone" dataKey="users" name={t('admin.chartUsers')} stroke={SUN} strokeWidth={2.5} fill="url(#gUsr)" />
                <Area type="monotone" dataKey="listings" name={t('admin.chartListings')} stroke={INK} strokeWidth={1.5} fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : <Empty title={t('filter.none')} />}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={t('admin.purposeTitle')}>
          {mix.length ? (
            <div className="h-64" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={mix} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={3}>
                    {mix.map((m) => <Cell key={m.name} fill={m.color} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty title={t('filter.none')} />}
        </Card>
        <Card title={t('admin.requestsTitle')}>
          <div className="h-64" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={requests} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke={LINE} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: MUTED, fontSize: 12 }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: MUTED, fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: '#f1f6f6' }} />
                <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                  {requests.map((r) => <Cell key={r.name} fill={r.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  )
}

export function AdminOverview() {
  const query = useQuery({ queryKey: ['admin', 'stats'], queryFn: adminDashboardStats, refetchInterval: 60_000 })
  return <Loaded query={query}>{(s) => <Overview s={s} />}</Loaded>
}

const ACTIONS: Record<string, StringKey> = {
  listing_status: 'admin.act.listingStatus',
  listing_featured: 'admin.act.listingFeatured',
  user_role: 'admin.act.userRole',
  provider_verified: 'admin.act.providerVerified',
  provider_suspended: 'admin.act.providerSuspended',
  report_status: 'admin.act.reportStatus',
}

/** Read-only log. The database writes every row, so an admin action cannot skip it. */
export function AdminAudit() {
  const { t, dateTime } = useI18n()
  const query = useQuery({ queryKey: ['admin', 'audit'], queryFn: adminAuditLog })
  return (
    <Loaded query={query}>
      {(entries) => entries.length ? (
        <ul className="panel divide-y divide-line/70">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t(ACTIONS[e.action] ?? 'admin.act.other')}</p>
                <p className="text-sm text-muted">
                  {e.actor?.full_name ?? t('admin.act.system')} · <span dir="ltr">{dateTime(e.created_at)}</span>
                </p>
              </div>
              <span className="badge">{t(`admin.table.${e.target_table}` as StringKey)}</span>
            </li>
          ))}
        </ul>
      ) : <Empty title={t('admin.auditEmpty')} />}
    </Loaded>
  )
}
