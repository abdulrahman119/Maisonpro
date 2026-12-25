import {
  Building2, ClipboardList, Heart, LogOut, MessagesSquare, PlusCircle, ShieldCheck, Store, UserRound, type LucideIcon,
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
    ['favorites', 'account.favorites', Heart],
    ['business', 'account.business', Store],
    ['profile', 'account.profile', UserRound],
  ]
  if (profile?.role === 'admin') links.push(['admin', 'account.admin', ShieldCheck])

  return (
    <div className="page grid gap-6 py-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
      <nav aria-label={t('nav.account')} className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:px-0">
        {profile && (
          <div className="hidden items-center gap-3 rounded-2xl bg-sea-deep p-4 text-white lg:flex">
            <Avatar name={profile.full_name} path={profile.avatar_path} size="size-11 text-base" />
            <div className="min-w-0">
              <p className="truncate font-semibold" dir="auto">{profile.full_name || t('account.profile')}</p>
              <p className="text-sm text-white/75">{t(`role.${profile.role}`)}</p>
            </div>
          </div>
        )}
        <NavLink to="/account/properties/new"
          className="flex shrink-0 items-center gap-2 rounded-lg bg-sun px-3 py-2.5 font-semibold text-white hover:bg-sun/90 lg:justify-center">
          <PlusCircle className="size-5" aria-hidden />{t('nav.addListing')}
        </NavLink>
        {links.map(([to, label, Icon]) => (
          <NavLink key={to} to={`/account/${to}`}
            className="group flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 font-medium text-ink hover:bg-salt aria-[current=page]:bg-sea-soft aria-[current=page]:text-sea-deep">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-salt text-sea transition-colors group-hover:bg-white group-aria-[current=page]:bg-sea group-aria-[current=page]:text-white">
              <Icon className="size-5" aria-hidden />
            </span>
            {t(label)}
            {to === 'messages' && Boolean(unread?.length) && (
              <span className="ms-auto rounded-full bg-ember px-2 text-sm text-white" title={t('message.unread')}>{number(unread!.length)}</span>
            )}
          </NavLink>
        ))}
        <button type="button" className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-start font-medium text-muted hover:bg-salt"
          onClick={async () => {
            // "local" signs out this device even when the server cannot be reached.
            await supabase.auth.signOut({ scope: 'local' })
            navigate('/')
          }}><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-salt"><LogOut className="size-5 rtl:-scale-x-100" aria-hidden /></span>{t('nav.logout')}</button>
      </nav>
      <div className="min-w-0"><PageOutlet depth={2} /></div>
    </div>
  )
}
