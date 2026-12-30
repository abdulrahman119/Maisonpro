import { Armchair, Bell, Building2, Menu, Plus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { updateProfileDetails } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useSession, useUnread, useUnreadNotifications } from '../lib/session'
import { LANGUAGES, type Language, type StringKey } from '../lib/strings'
import { AdSlot } from './AdSlot'
import { NoticeToast } from './Toast'
import { PageOutlet } from './PageOutlet'
import { Avatar } from './ui'

const LINKS: { to: string; label: StringKey }[] = [
  { to: '/properties?purpose=sale', label: 'nav.sale' },
  { to: '/properties?purpose=rent', label: 'nav.rent' },
  { to: '/services', label: 'nav.services' },
  { to: '/providers', label: 'nav.providers' },
]
const LANGUAGE_NAMES: Record<Language, string> = { ar: 'العربية', fr: 'Français', en: 'English' }

export function Logo() {
  return (
    <img src="/brand/logo-3d.jpg" alt="MISONPRO" className="h-9 w-auto" />
  )
}

function LanguagePicker() {
  const { language, setLanguage, t } = useI18n()
  const { user } = useSession()
  return (
    <select aria-label={t('nav.language')} value={language} className="input min-h-9 w-auto py-1 text-sm"
      onChange={(e) => {
        const next = e.target.value as Language
        setLanguage(next)
        // The interface already switched, so a failure here only means this device remembers it alone.
        if (user) updateProfileDetails(user.id, { locale: next }).catch(() => {})
      }}>
      {LANGUAGES.map((l) => <option key={l} value={l}>{LANGUAGE_NAMES[l]}</option>)}
    </select>
  )
}

/** Two separate buttons, one for a property and one for a service. Visitors are asked to sign in first. */
function AddButtons() {
  const { t } = useI18n()
  return (
    <>
      <Link to="/account/properties/new" className="btn btn-primary btn-small shrink-0"><Plus aria-hidden />{t('nav.addListing')}</Link>
      <Link to="/account/services/new" className="btn btn-secondary btn-small shrink-0"><Armchair aria-hidden />{t('account.addService')}</Link>
    </>
  )
}

/** One tap to "إعلاناتي", beside the logo, for everyone. Visitors are sent to sign in first. */
function ListingsShortcut() {
  const { t } = useI18n()
  const { user } = useSession()
  const { data: unread } = useUnread()
  const to = user ? '/account/listings' : '/login?next=%2Faccount%2Flistings'
  return (
    <Link to={to} className="btn btn-secondary btn-small relative min-w-0 shrink py-1 leading-tight">
      <Building2 aria-hidden />
      <span className="max-w-24 text-start text-xs sm:max-w-none sm:text-sm">{t('account.listings')}</span>
      {Boolean(unread?.length) && <span className="absolute -top-2 -end-2 size-3 rounded-full bg-ember" aria-hidden />}
    </Link>
  )
}

function AccountLinks() {
  const { t, number } = useI18n()
  const { user, profile } = useSession()
  const { data: unread } = useUnread()
  const { data: unreadNotes = 0 } = useUnreadNotifications()
  if (user === undefined) return null
  if (!user) {
    return (
      <>
        <Link to="/login" className="btn btn-quiet">{t('nav.login')}</Link>
        <Link to="/signup" className="btn btn-primary">{t('nav.signup')}</Link>
      </>
    )
  }
  return (
    <>
      <Link to="/account/notifications" className="btn btn-quiet relative min-w-11 px-2" aria-label={t('account.notifications')}>
        <Bell aria-hidden />
        {unreadNotes > 0 && (
          <span className="absolute -top-1 -end-1 grid h-5 min-w-5 place-items-center rounded-full bg-ember px-1 text-xs font-semibold text-white">
            {number(unreadNotes)}
          </span>
        )}
      </Link>
      <Link to={unread?.length ? '/account/messages' : '/account/listings'} className="btn btn-secondary relative">
        <Avatar name={profile?.full_name ?? ''} path={profile?.avatar_path ?? null} size="size-7 text-sm" />
        {t('nav.account')}
        {Boolean(unread?.length) && (
          <span className="absolute -top-2 -end-2 grid h-6 min-w-6 place-items-center rounded-full bg-ember px-1.5 text-xs font-semibold text-white"
            title={t('message.unread')}>{number(unread!.length)}</span>
        )}
      </Link>
    </>
  )
}

export function Layout() {
  const { t } = useI18n()
  const { pathname, search } = useLocation()
  const [open, setOpen] = useState(false)

  useEffect(() => { setOpen(false) }, [pathname, search])
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [pathname])

  const purpose = new URLSearchParams(search).get('purpose')
  const isActive = (to: string) => {
    const [path, query] = to.split('?')
    return pathname === path && (!query || query === `purpose=${purpose}`)
  }
  const links = LINKS.map(({ to, label }) => (
    <Link key={to} to={to} aria-current={isActive(to) ? 'page' : undefined}
      className="rounded-lg px-3 py-2 font-medium hover:bg-salt aria-[current]:text-sea aria-[current]:underline aria-[current]:decoration-2 aria-[current]:underline-offset-8">
      {t(label)}
    </Link>
  ))

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <a href="#main" className="btn btn-primary absolute start-2 -top-20 z-[2000] focus:top-2">{t('nav.skip')}</a>
      <header className="glass sticky top-0 z-40 border-b border-line/70">
        <div className="page flex min-h-16 items-center gap-4">
          <Link to="/" aria-label="MISONPRO" className="shrink-0"><Logo /></Link>
          <ListingsShortcut />
          <nav className="hidden items-center 2xl:flex">{links}</nav>
          <div className="ms-auto hidden items-center gap-2 md:flex"><div className="hidden gap-2 2xl:flex"><AddButtons /></div><LanguagePicker /><AccountLinks /></div>
          <button type="button" className="btn btn-quiet ms-auto md:ms-0 2xl:hidden" aria-expanded={open} aria-controls="menu"
            aria-label={t('nav.menu')} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
        </div>
        {open && (
          <div id="menu" className="border-t border-line 2xl:hidden">
            <nav className="page grid gap-1 py-3">{links}</nav>
            <div className="page flex flex-wrap items-center gap-2 pb-4 md:hidden"><AddButtons /><AccountLinks /><LanguagePicker /></div>
          </div>
        )}
      </header>
      <main id="main" className="flex-1"><PageOutlet depth={1} /></main>
      {['/', '/properties', '/services', '/providers'].includes(pathname) && <AdSlot />}
      <footer className="dot-grid relative mt-20 overflow-hidden bg-sea-deep text-white">
        <div className="page flex flex-wrap items-center justify-between gap-x-10 gap-y-5 py-8">
          <div>
            <Link to="/" dir="ltr" className="text-lg font-bold rtl:text-right">MISONPRO</Link>
            <p className="text-white/85">{t('footer.about')}</p>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2">
            {LINKS.map(({ to, label }) => <Link key={to} to={to} className="hover:underline">{t(label)}</Link>)}
            <Link to="/privacy" className="hover:underline">{t('footer.privacy')}</Link>
          </nav>
        </div>
      </footer>
      <NoticeToast />
    </div>
  )
}
