import {
  Bell, Building2, ClipboardList, Heart, LogOut, MessagesSquare, PlusCircle, ShieldCheck, Store, UserRound, type LucideIcon,
} from 'lucide-react'
import { NavLink, useNavigate } from 'react-router'
import { PageOutlet } from '../../components/PageOutlet'
import { useI18n } from '../../lib/i18n'
import { useSession, useUnread } from '../../lib/session'
import { Avatar } from '../../components/ui'
import type { StringKey } from '../../lib/strings'
import { supabase } from '../../lib/supabase'

export default function AccountLayout() {
  const { t, number } = useI18n()
  const { profile } = useSession()
  const { data: unread } = useUnread()
  const navigate = useNavigate()

  const links: [string, StringKey, LucideIcon][] = [
    ['listings', 'account.listings', Building2],
    ['requests', 'account.requests', ClipboardList],
    ['messages', 'account.messages', MessagesSquare],
    ['notifications', 'account.notifications', Bell],
    ['favorites', 'account.favorites', Heart],
    ['business', 'account.business', Store],
    ['profile', 'account.profile', UserRound],
  ]
  if (profile?.role === 'admin') links.push(['admin', 'account.admin', ShieldCheck])

  return (
    <div className="page grid gap-6 py-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
      <nav aria-label={t('nav.account')} className="grid grid-cols-3 gap-2 lg:flex lg:flex-col lg:gap-1">
        {profile && (
          <div className="col-span-3 hidden items-center gap-3 rounded-2xl bg-sea-deep p-4 text-white lg:flex">
            <Avatar name={profile.full_name} path={profile.avatar_path} size="size-11 text-base" />
            <div className="min-w-0">
              <p className="truncate font-semibold" dir="auto">{profile.full_name || t('account.profile')}</p>
              <p className="text-sm text-white/75">{t(`role.${profile.role}`)}</p>
            </div>
          </div>
        )}
        <NavLink to="/account/properties/new"
          className="col-span-3 flex items-center justify-center gap-2 rounded-xl bg-sun px-4 py-3.5 text-base font-bold text-white shadow-md shadow-sun/30 transition hover:bg-sun/90 active:scale-[0.99] lg:col-auto lg:justify-center lg:py-3">
          <PlusCircle className="size-5" aria-hidden />{t('nav.addListing')}
        </NavLink>
        {links.map(([to, label, Icon]) => (
          <NavLink key={to} to={`/account/${to}`}
            className="relative flex flex-col items-center justify-center gap-2 rounded-xl border border-line bg-white px-2 py-3 text-center text-sm font-semibold text-ink transition hover:border-sea hover:bg-sea-soft aria-[current=page]:border-sea-deep aria-[current=page]:bg-sea-deep aria-[current=page]:text-white lg:flex-row lg:justify-start lg:gap-3 lg:border-transparent lg:bg-transparent lg:px-3 lg:py-2.5 lg:text-start lg:text-base lg:hover:bg-salt lg:aria-[current=page]:border-transparent lg:aria-[current=page]:bg-sea-soft lg:aria-[current=page]:text-sea-deep">
            <Icon className="size-6 shrink-0 lg:size-5" aria-hidden />
            <span className="leading-tight">{t(label)}</span>
            {to === 'messages' && Boolean(unread?.length) && (
              <span className="absolute end-2 top-2 min-w-6 rounded-full bg-ember px-1.5 text-center text-xs font-bold text-white lg:static lg:ms-auto lg:px-2 lg:text-sm" title={t('message.unread')}>{number(unread!.length)}</span>
            )}
          </NavLink>
        ))}
        <button type="button" className="col-span-3 flex items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 py-3 text-base font-semibold text-muted transition hover:border-ember hover:text-ember lg:justify-start lg:border-transparent lg:bg-transparent lg:px-3 lg:py-2.5 lg:hover:bg-salt"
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
