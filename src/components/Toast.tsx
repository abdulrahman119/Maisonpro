import { Bell, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useI18n } from '../lib/i18n'
import { NOTICE_TEXT, type NoticeKind } from '../lib/notices'

/** A short card that appears when a notice or message arrives while the app is open. */
export function NoticeToast() {
  const { t } = useI18n()
  const [notice, setNotice] = useState<NoticeKind | null>(null)

  useEffect(() => {
    let timer = 0
    const show = (e: Event) => {
      setNotice((e as CustomEvent<NoticeKind>).detail)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setNotice(null), 6000)
    }
    window.addEventListener('misonpro:notice', show)
    return () => { window.removeEventListener('misonpro:notice', show); window.clearTimeout(timer) }
  }, [])

  if (!notice) return null
  const to = notice === 'message' ? '/account/messages' : '/account/notifications'
  return (
    <div role="status" aria-live="polite"
      className="fixed inset-x-4 bottom-4 z-[1500] mx-auto flex max-w-sm items-center gap-3 rounded-2xl bg-ink p-4 text-white shadow-(--shadow-lift) md:inset-x-auto md:bottom-6 md:end-6">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sun text-ink"><Bell className="size-5" aria-hidden /></span>
      <Link to={to} onClick={() => setNotice(null)} className="min-w-0 flex-1 font-semibold leading-snug">{t(NOTICE_TEXT[notice])}</Link>
      <button type="button" onClick={() => setNotice(null)} aria-label={t('notif.close')} className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/10">
        <X className="size-5" aria-hidden />
      </button>
    </div>
  )
}
