import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Empty, ErrorNotice, Loaded, Spinner, StatusBadge, Verified } from '../../components/ui'
import {
  adminListListings, adminListProviders, adminListUsers, adminReviewListing, adminSetFeatured, adminSetRole, adminSuspendListing, adminUpdateProvider, getReports, setReportStatus, type ListingTable,
} from '../../lib/api'
import { useI18n, useTitle } from '../../lib/i18n'
import { useSession } from '../../lib/session'
import type { Report, ReportStatus, Role } from '../../lib/types'
import NotFound from '../NotFound'
import { DocumentLink } from './Business'
import { AdminAudit, AdminOverview } from './AdminOverview'

const TABS = ['overview', 'users', 'providers', 'properties', 'services', 'reports', 'audit'] as const

/** Hiding this page is a convenience. The database checks the admin role again on every call. */
export default function Admin() {
  const { t } = useI18n()
  const { profile } = useSession()
  const [tab, setTab] = useState<(typeof TABS)[number]>('overview')
  useTitle(t('account.admin'))
  if (!profile) return <Spinner />
  if (profile.role !== 'admin') return <NotFound />
  return (
    <>
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-widest text-sea">{t('account.admin')}</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">{t('account.admin')}</h1>
      </header>
      <div role="group" aria-label={t('account.admin')} className="scroll-soft mb-6 flex gap-1.5 overflow-x-auto rounded-2xl bg-salt p-1.5">
        {TABS.map((key) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
            className={`min-h-10 shrink-0 rounded-xl px-4 text-sm font-semibold transition ${tab === key ? 'bg-white text-sea-deep shadow-(--shadow-soft)' : 'text-muted hover:text-ink'}`}>
            {t(`admin.${key}`)}
          </button>
        ))}
      </div>
      {tab === 'overview' ? <AdminOverview /> : tab === 'audit' ? <AdminAudit /> : tab === 'users' ? <Users /> : tab === 'providers' ? <Businesses /> : tab === 'reports' ? <Reports /> : <ListingsTable key={tab} table={tab} />}
    </>
  )
}

function useAdminAction<T>(run: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: run, onSettled: () => queryClient.invalidateQueries() })
}

function Users() {
  const { t, date } = useI18n()
  const { user } = useSession()
  const [search, setSearch] = useState('')
  const query = useQuery({ queryKey: ['admin', 'users', search], queryFn: () => adminListUsers(search) })
  const setRole = useAdminAction(({ id, role }: { id: string; role: Role }) => adminSetRole(id, role))
  const labels: Record<Role, string> = {
    customer: t('auth.customer'), provider: t('provider.service_provider'), agency: t('provider.agency'), admin: t('admin.roleAdmin'),
  }
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); setSearch(String(new FormData(e.currentTarget).get('q')).trim()) }
  return (
    <div className="space-y-4">
      <form role="search" onSubmit={submit} className="flex max-w-md gap-2">
        <input type="search" name="q" aria-label={t('admin.searchUsers')} placeholder={t('admin.searchUsers')} className="input" />
        <button className="btn btn-secondary">{t('common.search')}</button>
      </form>
      <ErrorNotice error={setRole.error} />
      <Loaded query={query}>
        {(users) => users.length ? (
          <ul className="space-y-3">
            {users.map((u) => (
              <li key={u.id} className="panel flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-48 flex-1">
                  <p dir="auto" className="font-medium rtl:text-right">{u.full_name}</p>
                  <p className="break-all text-muted"><bdi dir="ltr">{u.email}</bdi> · {date(u.created_at)}</p>
                </div>
                <select aria-label={`${t('admin.role')}: ${u.full_name}`} className="input w-auto" value={u.role}
                  disabled={u.id === user?.id || setRole.isPending} onChange={(e) => setRole.mutate({ id: u.id, role: e.target.value as Role })}>
                  {(Object.keys(labels) as Role[]).map((role) => <option key={role} value={role}>{labels[role]}</option>)}
                </select>
              </li>
            ))}
          </ul>
        ) : <Empty title={t('filter.none')} />}
      </Loaded>
    </div>
  )
}

function Businesses() {
  const { t } = useI18n()
  const query = useQuery({ queryKey: ['admin', 'providers'], queryFn: adminListProviders })
  const update = useAdminAction((p: { id: string; verified: boolean; suspended: boolean }) => adminUpdateProvider(p.id, p.verified, p.suspended))
  return (
    <div className="space-y-4">
      <ErrorNotice error={update.error} />
      <Loaded query={query}>
        {(providers) => providers.length ? (
          <ul className="space-y-3">
            {providers.map((p) => (
              <li key={p.id} className="panel flex flex-wrap items-start gap-3 p-4">
                <div className="min-w-48 flex-1">
                  <h2 className="text-base"><Link to={`/providers/${p.id}`} dir="auto" className="hover:text-sea">{p.name}</Link></h2>
                  <p className="text-muted">{t(`provider.${p.kind}`)}</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {p.is_verified && <Verified />}{p.is_suspended && <StatusBadge status="suspended" label={t('admin.suspended')} />}
                  </div>
                  {p.documents.length
                    ? <ul className="mt-2 space-y-1">{p.documents.map((d) => <li key={d.id}><DocumentLink document={d} /></li>)}</ul>
                    : <p className="mt-2 text-sm text-muted">{t('admin.noDocuments')}</p>}
                </div>
                {!p.is_suspended && (
                  <button type="button" className="btn btn-secondary btn-small" disabled={update.isPending}
                    onClick={() => update.mutate({ id: p.id, verified: !p.is_verified, suspended: false })}>{t(p.is_verified ? 'admin.unverify' : 'admin.verify')}</button>
                )}
                <button type="button" className={`btn btn-small ${p.is_suspended ? 'btn-secondary' : 'btn-danger'}`} disabled={update.isPending}
                  onClick={() => update.mutate({ id: p.id, verified: false, suspended: !p.is_suspended })}>{t(p.is_suspended ? 'admin.restore' : 'admin.suspend')}</button>
              </li>
            ))}
          </ul>
        ) : <Empty title={t('admin.empty')} />}
      </Loaded>
    </div>
  )
}

function ListingsTable({ table }: { table: ListingTable }) {
  const { t, date } = useI18n()
  const query = useQuery({ queryKey: ['admin', table], queryFn: () => adminListListings(table) })
  const suspend = useAdminAction((x: { id: string; suspended: boolean }) => adminSuspendListing(table, x.id, x.suspended))
  const feature = useAdminAction((x: { id: string; until: string | null }) => adminSetFeatured(table, x.id, x.until))
  const review = useAdminAction((x: { id: string; approve: boolean }) => adminReviewListing(table, x.id, x.approve))
  return (
    <div className="space-y-4">
      <ErrorNotice error={suspend.error} />
      <Loaded query={query}>
        {(items) => items.length ? (
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.id} className="panel flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-48 flex-1">
                  <h2 className="text-base"><Link to={`/${table}/${item.id}`} dir="auto" className="hover:text-sea">{item.title}</Link></h2>
                  <p className="text-muted">{date(item.created_at)}</p>
                </div>
                <StatusBadge status={item.status} label={t(`status.${item.status}`)} />
                {item.featured_until && new Date(item.featured_until) > new Date() && (
                  <span className="badge bg-ember-soft text-ember">{t('admin.featuredUntil', { d: date(item.featured_until) })}</span>
                )}
                {item.status === 'pending_review' && (
                  <>
                    <button type="button" className="btn btn-small btn-primary" disabled={review.isPending}
                      onClick={() => review.mutate({ id: item.id, approve: true })}>{t('admin.approve')}</button>
                    <button type="button" className="btn btn-small btn-danger" disabled={review.isPending}
                      onClick={() => review.mutate({ id: item.id, approve: false })}>{t('admin.reject')}</button>
                  </>
                )}
                {item.status === 'published' && (
                  <button type="button" className="btn btn-small btn-secondary" disabled={feature.isPending}
                    onClick={() => feature.mutate({
                      id: item.id,
                      until: item.featured_until && new Date(item.featured_until) > new Date()
                        ? null
                        : new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
                    })}>
                    {t(item.featured_until && new Date(item.featured_until) > new Date() ? 'admin.unfeature' : 'admin.feature')}
                  </button>
                )}
                <button type="button" className={`btn btn-small ${item.status === 'suspended' ? 'btn-secondary' : 'btn-danger'}`} disabled={suspend.isPending}
                  onClick={() => suspend.mutate({ id: item.id, suspended: item.status !== 'suspended' })}>{t(item.status === 'suspended' ? 'admin.restore' : 'admin.suspend')}</button>
              </li>
            ))}
          </ul>
        ) : <Empty title={t('admin.empty')} />}
      </Loaded>
    </div>
  )
}

const REPORT_STATUSES: ReportStatus[] = ['open', 'resolved', 'dismissed']

/** Reports from anyone about listings or providers. Admins read them here and act on them. */
function Reports() {
  const { t, date } = useI18n()
  const [status, setStatus] = useState<ReportStatus>('open')
  const query = useQuery({ queryKey: ['admin', 'reports', status], queryFn: () => getReports(status) })
  const resolve = useAdminAction(({ id, next }: { id: string; next: ReportStatus }) => setReportStatus(id, next))
  const suspend = useAdminAction((x: { table: ListingTable; id: string }) => adminSuspendListing(x.table, x.id, true))
  return (
    <div className="space-y-4">
      <div role="group" aria-label={t('admin.reports')} className="flex flex-wrap gap-1.5">
        {REPORT_STATUSES.map((key) => (
          <button key={key} type="button" aria-pressed={status === key} onClick={() => setStatus(key)}
            className={`min-h-9 rounded-xl px-3 text-sm font-semibold transition ${status === key ? 'bg-sea-soft text-sea-deep' : 'text-muted hover:text-ink'}`}>
            {key === 'open' ? t('admin.reportOpen') : key === 'resolved' ? t('admin.reportResolved') : t('admin.reportDismissed')}
          </button>
        ))}
      </div>
      <ErrorNotice error={resolve.error ?? suspend.error} />
      <Loaded query={query}>
        {(items: Report[]) => items.length ? (
          <ul className="space-y-3">
            {items.map((r) => {
              const target = r.property ?? r.service
              const table: ListingTable | null = r.property ? 'properties' : r.service ? 'services' : null
              const label = target ? target.title : (r.provider?.name ?? '')
              const href = r.provider_id ? `/providers/${r.provider_id}` : table && target ? `/${table}/${target.id}` : undefined
              return (
                <li key={r.id} className="panel space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm text-muted">{date(r.created_at)} · {t(`report.${r.reason}`)}</p>
                      <h2 className="text-base">
                        {href ? <Link to={href} dir="auto" className="hover:text-sea">{label}</Link> : <span dir="auto">{label}</span>}
                      </h2>
                    </div>
                    <span className="badge">{t(r.provider_id ? 'admin.providers' : table === 'services' ? 'admin.services' : 'admin.properties')}</span>
                  </div>
                  {r.details && <p dir="auto" className="whitespace-pre-line text-sm">{r.details}</p>}
                  {status === 'open' && (
                    <div className="flex flex-wrap gap-2">
                      {table && target && (target.status !== 'suspended') && (
                        <button type="button" className="btn btn-small btn-danger" disabled={suspend.isPending}
                          onClick={() => suspend.mutate({ table, id: target.id }, { onSuccess: () => resolve.mutate({ id: r.id, next: 'resolved' }) })}>
                          {t('admin.suspendTarget')}
                        </button>
                      )}
                      <button type="button" className="btn btn-small btn-primary" disabled={resolve.isPending}
                        onClick={() => resolve.mutate({ id: r.id, next: 'resolved' })}>{t('admin.resolve')}</button>
                      <button type="button" className="btn btn-small btn-secondary" disabled={resolve.isPending}
                        onClick={() => resolve.mutate({ id: r.id, next: 'dismissed' })}>{t('admin.dismiss')}</button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        ) : <Empty title={t('admin.noReports')} />}
      </Loaded>
    </div>
  )
}
