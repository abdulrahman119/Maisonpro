import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ClipboardList, Star, Wrench, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Empty, Loaded } from '../../components/ui'
import { getNotifications, markNotificationsRead } from '../../lib/api'
import { alertsEnabled, setAlertsEnabled } from '../../lib/alerts'
import { useI18n, useTitle } from '../../lib/i18n'
import type { NotificationKind } from '../../lib/types'
import type { StringKey } from '../../lib/strings'

const KINDS: Record<NotificationKind, { icon: LucideIcon; text: StringKey }> = {
  request_received: { icon: Wrench, text: 'notif.requestReceived' },
  request_updated: { icon: ClipboardList, text: 'notif.requestUpdated' },
  review_received: { icon: Star, text: 'notif.reviewReceived' },
}

export default function Notifications() {
  const { t, dateTime } = useI18n()
  useTitle(t('account.notifications'))
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['notifications', 'list'], queryFn: getNotifications })
  const hasUnread = Boolean(query.data?.some((n) => !n.read_at))
  const markRead = useMutation({
    mutationFn: markNotificationsRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })

  // Opening the page marks what is shown as read. The badge clears with it.
  // A failed attempt is not retried in a loop: the next visit tries again.
  useEffect(() => {
    if (hasUnread && !markRead.isPending && !markRead.isError) markRead.mutate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasUnread])

  const [alerts, setAlerts] = useState(alertsEnabled)
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  const toggleAlerts = () => { setAlertsEnabled(!alerts); setAlerts(!alerts) }
  const allowDevice = () => { void Notification.requestPermission().then(setPermission) }

  return (
    <section className="grid gap-4">
      <h1 className="text-2xl font-bold">{t('account.notifications')}</h1>
      <div className="grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold">{t('notif.alerts')}</p>
            <p className="text-sm text-muted">{t('notif.alertsText')}</p>
          </div>
          <button type="button" role="switch" aria-checked={alerts} onClick={toggleAlerts}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${alerts ? 'bg-sea' : 'bg-line'}`}>
            <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition ${alerts ? 'start-[1.375rem]' : 'start-0.5'}`} aria-hidden />
          </button>
        </div>
        {permission === 'default' && (
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold">{t('notif.deviceOn')}</p>
              <p className="text-sm text-muted">{t('notif.deviceOnText')}</p>
            </div>
            <button type="button" onClick={allowDevice} className="btn btn-primary shrink-0">{t('notif.deviceOn')}</button>
          </div>
        )}
        {permission === 'denied' && <p className="text-sm text-ember sm:col-span-2">{t('notif.blocked')}</p>}
      </div>
      <Loaded query={query}>
        {(items) => items.length ? (
          <ul className="grid gap-3">
            {items.map((n) => {
              const { icon: Icon, text } = KINDS[n.kind]
              return (
                <li key={n.id}
                  className={`flex items-start gap-4 rounded-2xl border p-4 ${n.read_at ? 'border-line bg-white' : 'border-sea/40 bg-sea-soft/50'}`}>
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-sea-deep text-white">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{t(text)}</p>
                    {n.request && <p dir="auto" className="truncate text-sm text-muted">{n.request.subject}</p>}
                    <p className="mt-1 text-xs text-muted">{dateTime(n.created_at)}</p>
                  </div>
                  {n.request_id && <Link to="/account/requests" className="link shrink-0 self-center">{t('notif.open')}</Link>}
                </li>
              )
            })}
          </ul>
        ) : (
          <Empty title={t('notif.empty')} hint={t('notif.emptyHint')} />
        )}
      </Loaded>
    </section>
  )
}
