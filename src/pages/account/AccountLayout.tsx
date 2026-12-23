import { Briefcase, Heart, House, Inbox, LogOut, MessageCircle, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router'
import { PageOutlet } from '../../components/PageOutlet'
import { useI18n } from '../../lib/i18n'
import { useSession, useUnread } from '../../lib/session'
import type { StringKey } from '../../lib/strings'
import { supabase } from '../../lib/supabase'

export default function AccountLayout() {
  const { t, number } = useI18n()
  const { profile } = useSession()
  const { data: unread } = useUnread()
  const navigate = useNavigate()

  const links: [string, StringKey, LucideIcon][] = [
    ['listings', 'account.listings', House],
    ['requests', 'account.requests', Inbox],
    ['messages', 'account.messages', MessageCircle],
    ['favorites', 'account.favorites', Heart],
    ['business', 'account.business', Briefcase],
    ['profile', 'account.profile', UserRound],
  ]
  if (profile?.role === 'admin') links.push(['admin', 'account.admin', ShieldCheck])

  return (
    <div className="page grid gap-6 py-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
      <nav aria-label={t('nav.account')} className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:px-0">
        {links.map(([to, label, Icon]) => (
          <NavLink key={to} to={`/account/${to}`}
            className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 font-medium hover:bg-salt aria-[current=page]:bg-sea-soft aria-[current=page]:text-sea-deep">
            <Icon className="size-5" aria-hidden />{t(label)}
            {to === 'messages' && Boolean(unread?.length) && (
              <span className="ms-auto rounded-full bg-ember px-2 text-sm text-white" title={t('message.unread')}>{number(unread!.length)}</span>
            )}
          </NavLink>
        ))}
        <button type="button" className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-start font-medium text-muted hover:bg-salt"
          onClick={async () => {
            // "local" signs out this device even when the server cannot be reached.
            await supabase.auth.signOut({ scope: 'local' })
            navigate('/')
          }}><LogOut className="size-5 rtl:-scale-x-100" aria-hidden />{t('nav.logout')}</button>
      </nav>
      <div className="min-w-0"><PageOutlet depth={2} /></div>
    </div>
  )
}
