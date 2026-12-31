import { useQuery } from '@tanstack/react-query'
import { ArrowUpLeft, Armchair, Flag, Heart, KeyRound, LocateFixed, MessageCircle, Search, Star, Tag, Wrench, Zap, type LucideIcon } from 'lucide-react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { CategoryIcon, Grid, PropertyCard, ProviderCard, ServiceCard, sortedMedia } from '../components/Cards'
import { BaseMap, FitTo, Pin } from '../components/Map'
import { Empty, Field, Loaded } from '../components/ui'
import {
  getFeaturedProperties, getFeaturedServices, getPlatformCounts, getRegionCounts, getTrustedProviders, publicUrl,
  searchProperties, searchServices,
} from '../lib/api'
import { locateUser } from '../lib/geo'
import { useI18n, useTitle } from '../lib/i18n'
import type { StringKey } from '../lib/strings'
import { useCategories, useRegions } from '../lib/session'
import type { PropertyCard as PropertyCardData } from '../lib/types'

type Goal = 'sale' | 'rent' | 'services'

const GOALS: { value: Goal; label: 'nav.sale' | 'nav.rent' | 'provider.services'; icon: LucideIcon }[] = [
  { value: 'sale', label: 'nav.sale', icon: Tag },
  { value: 'rent', label: 'nav.rent', icon: KeyRound },
  { value: 'services', label: 'provider.services', icon: Wrench },
]

function SearchPanel() {
  const { t, name } = useI18n()
  const navigate = useNavigate()
  const { data: regions = [] } = useRegions()
  const [goal, setGoal] = useState<Goal>('sale')
  const formRef = useRef<HTMLFormElement>(null)

  // Opens the matching results page for the current region and keyword.
  const open = (next: Goal) => {
    const form = formRef.current ? new FormData(formRef.current) : null
    const params = new URLSearchParams()
    if (next !== 'services') params.set('purpose', next)
    for (const key of ['region', 'q']) {
      const value = String(form?.get(key) ?? '').trim()
      if (value) params.set(key, value)
    }
    navigate(`${next === 'services' ? '/services' : '/properties'}?${params}`)
  }
  // Tapping a tab shows its results right away; the button still works for region and keyword changes.
  const choose = (next: Goal) => {
    setGoal(next)
    open(next)
  }

  return (
    <form ref={formRef} role="search" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); open(goal) }}
      className="grid gap-4 lg:grid-cols-[auto_minmax(0,15rem)_minmax(0,1fr)_auto] lg:items-end">
      <fieldset className="min-w-0">
        <legend className="mb-2 font-medium">{t('home.searchFor')}</legend>
        <div role="radiogroup" className="grid grid-cols-3 gap-1.5 rounded-xl bg-salt p-1.5 lg:w-[25rem]">
          {GOALS.map(({ value, label, icon: Icon }) => {
            const active = goal === value
            return (
              <label key={value} className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg px-2 py-2.5 text-sm font-semibold transition-colors has-focus-visible:outline-3 has-focus-visible:outline-sea ${active ? 'bg-sea-deep text-white shadow-md shadow-sea-deep/30' : 'text-ink hover:bg-white'}`}>
                <input type="radio" name="goal" value={value} checked={active} onChange={() => {}} onClick={() => choose(value)} className="sr-only" />
                <Icon className="size-5" aria-hidden />
                {t(label)}
              </label>
            )
          })}
        </div>
      </fieldset>
      <Field label={t('filter.region')}>
        {(props) => (
          <select {...props} name="region" className="input">
            <option value="">{t('filter.allRegions')}</option>
            {regions.map((r) => <option key={r.id} value={r.id}>{name(r)}</option>)}
          </select>
        )}
      </Field>
      <Field label={t('filter.keyword')} optional>
        {(props) => <input {...props} type="search" name="q" maxLength={80} placeholder={t('filter.keywordHint')} className="input" />}
      </Field>
      <button className="btn btn-primary h-11 w-full lg:w-auto lg:px-8"><Search />{t('common.search')}</button>
    </form>
  )
}

/** Listings on a real map: price pills, and a photo, price and link on each pin. */
function ListingsMap({ items }: { items: PropertyCardData[] }) {
  const { t, price, compact } = useI18n()
  const located = items.filter((p) => p.lat != null && p.lng != null)
  return (
    <BaseMap wheel={false} zoom={9} label={t('common.map')} className="h-[20rem] rounded-2xl border border-line shadow-lg sm:h-[25rem] lg:h-[32rem]">
      <FitTo points={located.map((p) => ({ lat: p.lat!, lng: p.lng! }))} />
      {located.map((p) => {
        const cover = sortedMedia(p.media)[0]
        return (
          <Pin key={p.id} at={{ lat: p.lat!, lng: p.lng! }} label={compact(p.price) + (p.currency === 'DJF' ? '' : ` ${p.currency}`)} tone={p.purpose} title={p.title}>
            <div className="w-56">
              {cover && <img src={publicUrl('listing-images', cover.storage_path)} alt="" className="mb-2 aspect-[4/3] w-full rounded-lg object-cover" loading="lazy" />}
              <p className="font-semibold" dir="auto">{p.title}</p>
              <p className="text-sea-deep">{price(p)}</p>
              <Link to={`/properties/${p.id}`} className="map-link font-medium">{t('home.viewListing')}</Link>
            </div>
          </Pin>
        )
      })}
    </BaseMap>
  )
}

function CountryMap() {
  const { t, name, number } = useI18n()
  const { data: regions = [] } = useRegions()
  const { data: counts = [] } = useQuery({ queryKey: ['region-counts'], queryFn: getRegionCounts })
  return (
    <BaseMap wheel={false} zoom={9} label={t('common.map')} className="h-80 rounded-2xl border border-line shadow-lg sm:h-[26rem] lg:h-[38rem]">
      {regions.map((r) => {
        const count = counts.find((c) => c.region_id === r.id)
        return (
          <Pin key={r.id} at={r} label={name(r)} tone="place">
            <span dir="auto" className="block font-semibold">{name(r)}</span>
            <span dir="auto" className="block">
              {t('home.regionCounts', { p: number(count?.property_count ?? 0), s: number(count?.service_count ?? 0) })}
            </span>
            <Link to={`/properties?region=${r.id}`} className="map-link font-medium">{t('provider.properties')}</Link>
            {' · '}
            <Link to={`/services?region=${r.id}`} className="map-link font-medium">{t('provider.services')}</Link>
          </Pin>
        )
      })}
    </BaseMap>
  )
}

const Section = ({ id, title, text, more, children }: { id?: string; title: string; text?: string; more?: string; children: ReactNode }) => {
  const { t } = useI18n()
  return (
    <section className="page mt-16 lg:mt-20" aria-labelledby={id}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={id} className="text-2xl font-bold sm:text-3xl">{title}</h2>
          {text && <p className="mt-1 text-muted">{text}</p>}
        </div>
        {more && <Link to={more} className="link shrink-0">{t('home.seeAll')}</Link>}
      </div>
      {children}
    </section>
  )
}

/** Live totals straight from the database. A total is shown only when it is above zero. */
function PlatformStats() {
  const { t, number } = useI18n()
  const { data } = useQuery({ queryKey: ['platform-counts'], queryFn: getPlatformCounts })
  if (!data || (!data.properties && !data.services && !data.providers)) return null
  const items: [number, StringKey][] = [
    [data.properties, 'home.statProperties'], [data.services, 'home.statServices'], [data.providers, 'home.statProviders'],
  ]
  return (
    <ul className="grid grid-cols-3 gap-2 sm:gap-4" aria-label={t('home.kicker')}>
      {items.filter(([n]) => n > 0).map(([n, label]) => (
        <li key={label} className="lift rounded-2xl border border-line/70 bg-white px-2 py-4 text-center shadow-(--shadow-soft) sm:px-5 sm:py-7">
          <p className="text-2xl font-extrabold tracking-tight text-sea-deep sm:text-4xl" dir="ltr">{number(n)}</p>
          <p className="mt-1 text-xs leading-snug text-muted sm:text-base">{t(label)}</p>
        </li>
      ))}
    </ul>
  )
}

function QuickActions() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [error, setError] = useState<StringKey>()
  const [locating, setLocating] = useState(false)
  const nearMe = () => {
    setError(undefined)
    setLocating(true)
    locateUser()
      .then((at) => navigate(`/properties?near=${at.lat.toFixed(5)},${at.lng.toFixed(5)},10`))
      .catch((key: StringKey) => setError(key))
      .finally(() => setLocating(false))
  }
  const chip = 'inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition hover:bg-white hover:text-sea-deep focus-visible:outline-3 focus-visible:outline-sun'
  return (
    <div className="reveal reveal-3 mt-6">
      <p className="mb-2 text-sm text-white/70">{t('home.quickTitle')}</p>
      <div className="scroll-soft -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <button type="button" className={`${chip} shrink-0`} onClick={nearMe} disabled={locating}>
          <LocateFixed className="size-4" aria-hidden />{t('map.nearMe')}
        </button>
        <Link to="/properties?purpose=sale" className={`${chip} shrink-0`}><Tag className="size-4" aria-hidden />{t('nav.sale')}</Link>
        <Link to="/properties?purpose=rent" className={`${chip} shrink-0`}><KeyRound className="size-4" aria-hidden />{t('nav.rent')}</Link>
        <Link to="/services" className={`${chip} shrink-0`}><Wrench className="size-4" aria-hidden />{t('provider.services')}</Link>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-sun">{t(error)}</p>}
    </div>
  )
}

const FEATURES: { icon: LucideIcon; title: StringKey; text: StringKey }[] = [
  { icon: Star, title: 'home.feat1', text: 'home.feat1Text' },
  { icon: Flag, title: 'home.feat2', text: 'home.feat2Text' },
  { icon: MessageCircle, title: 'home.feat3', text: 'home.feat3Text' },
  { icon: Heart, title: 'home.feat4', text: 'home.feat4Text' },
]
/** Three large entry points. Each opens its results directly. */
const ENTRY_POINTS: { to: string; icon: LucideIcon; title: StringKey; text: StringKey }[] = [
  { to: '/properties?purpose=sale', icon: Tag, title: 'home.goalBuy', text: 'home.goalBuyText' },
  { to: '/properties?purpose=rent', icon: KeyRound, title: 'home.goalRent', text: 'home.goalRentText' },
  { to: '/services', icon: Wrench, title: 'home.goalServices', text: 'home.goalServicesText' },
]

/** Real category names scrolling in a loop. The list is repeated once so the loop joins up seamlessly. */
function Marquee({ items }: { items: string[] }) {
  if (!items.length) return null
  const row = items.map((label, i) => (
    <span key={i} className="flex shrink-0 items-center gap-3 px-6 text-lg font-extrabold text-ink">
      <span className="size-2.5 rounded-full bg-ink" aria-hidden />{label}
    </span>
  ))
  return (
    <div className="mt-16 overflow-hidden bg-sun py-4 lg:mt-20" aria-hidden>
      <div className="marquee flex w-max">{row}{row}</div>
    </div>
  )
}

function Goals() {
  const { t } = useI18n()
  return (
    <section className="page mt-12 lg:mt-16" aria-labelledby="goals-title">
      <h2 id="goals-title" className="mb-5 text-2xl font-bold sm:text-3xl">{t('home.goalsTitle')}</h2>
      <ul className="grid gap-4 md:grid-cols-3">
        {ENTRY_POINTS.map(({ to, icon: Icon, title, text }) => (
          <li key={to}>
            <Link to={to} className="lift group relative flex h-full items-start gap-4 overflow-hidden rounded-3xl bg-[#0b2a30] p-6 text-white ring-1 ring-white/10 hover:ring-sun/60 sm:p-7">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-sun text-ink transition group-hover:scale-110">
                <Icon className="size-7" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-extrabold">{t(title)}</span>
                <span className="mt-1 block text-white/70">{t(text)}</span>
              </span>
              <ArrowUpLeft className="absolute end-5 top-5 size-5 text-sun opacity-0 transition group-hover:opacity-100" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
const STEPS: { title: StringKey; text: StringKey }[] = [
  { title: 'home.step1', text: 'home.step1Text' },
  { title: 'home.step2', text: 'home.step2Text' },
  { title: 'home.step3', text: 'home.step3Text' },
]

export default function Home() {
  const { t, name } = useI18n()
  const { data: categories = [] } = useCategories()
  const latest = useQuery({ queryKey: ['properties', 'latest'], queryFn: () => searchProperties({}, 0, 6) })
  const services = useQuery({ queryKey: ['services', 'latest'], queryFn: () => searchServices({}, 0, 3) })
  // Real rows only: a section with nothing to show is hidden rather than filled with placeholders.
  const featured = useQuery({ queryKey: ['properties', 'featured'], queryFn: getFeaturedProperties })
  const featuredServices = useQuery({ queryKey: ['services', 'featured'], queryFn: getFeaturedServices })
  const trusted = useQuery({ queryKey: ['providers', 'trusted'], queryFn: getTrustedProviders })
  useTitle(undefined)
  return (
    <>
      <section className="relative isolate overflow-hidden bg-[#061a1e] text-white">
        <div aria-hidden className="hero-grid pointer-events-none absolute inset-0 -z-10" />
        <span aria-hidden className="drift pointer-events-none absolute -end-40 -top-40 -z-10 size-[34rem] rounded-full bg-sea/50 blur-3xl" />
        <span aria-hidden className="drift pointer-events-none absolute -bottom-40 start-0 -z-10 size-96 rounded-full bg-sun/25 blur-3xl [animation-delay:-5s]" />
        <div className="page grid grid-cols-[minmax(0,1fr)] gap-12 pb-36 pt-14 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-end lg:pb-44 lg:pt-24">
          <div>
            <p className="reveal mb-6 inline-flex items-center gap-2 rounded-full border border-sun/40 bg-sun/10 px-4 py-1.5 text-sm font-semibold text-sun">
              <span className="relative flex size-2.5" aria-hidden><span className="absolute inline-flex size-full animate-ping rounded-full bg-sun opacity-75" /><span className="relative inline-flex size-2.5 rounded-full bg-sun" /></span>
              {t('home.kicker')}
            </p>
            <h1 className="reveal reveal-2 max-w-4xl text-5xl font-extrabold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl xl:text-8xl">{t('home.title')}</h1>
            <p className="reveal reveal-2 mt-6 max-w-xl text-lg text-white/75 sm:text-xl">{t('home.lead')}</p>
            <QuickActions />
          </div>
          <div className="reveal reveal-3">
            <PlatformStats />
          </div>
        </div>
      </section>

      <div className="page relative z-10 -mt-20 lg:-mt-28">
        <div className="reveal reveal-3 rounded-3xl bg-white p-4 text-ink shadow-[0_30px_80px_-20px_rgb(10_75_84/0.55)] ring-1 ring-line/60 sm:p-6">
          <SearchPanel />
        </div>
      </div>

      <Marquee items={categories.map((c) => name(c))} />

      <Goals />

      <Section title={t('home.categories')} text={t('home.categoriesText')} more="/services">
        <ul className="grid auto-rows-fr grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {categories.map((c, i) => (
            <li key={c.id} className={i === 0 ? 'col-span-2' : ''}>
              <Link to={`/services?category=${c.id}`}
                className="lift group flex h-full min-h-28 flex-col justify-between gap-6 rounded-3xl bg-[#0b2a30] p-5 text-white ring-1 ring-white/10 hover:ring-sun/60">
                <span className="grid size-12 place-items-center rounded-2xl bg-sun/15 text-sun transition group-hover:bg-sun group-hover:text-ink">
                  <CategoryIcon icon={c.icon} className="size-6" />
                </span>
                <span className="text-lg font-bold leading-snug">{name(c)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {Boolean(services.data?.items.length) && (
        <Section title={t('home.latestServices')} more="/services">
          <Grid>{services.data!.items.map((s) => <ServiceCard key={s.id} s={s} />)}</Grid>
        </Section>
      )}

      {Boolean(featured.data?.length || featuredServices.data?.length) && (
        <Section title={t('home.featured')} text={t('home.featuredText')}>
          <div className="scroll-soft -mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
            {featured.data?.map((p) => <div key={`p-${p.id}`} className="w-[18rem] shrink-0 snap-start sm:w-[22rem]"><PropertyCard p={p} /></div>)}
            {featuredServices.data?.map((s) => <div key={`s-${s.id}`} className="w-[18rem] shrink-0 snap-start sm:w-[22rem]"><ServiceCard s={s} /></div>)}
          </div>
        </Section>
      )}

      <Section id="explore-title" title={t('home.exploreTitle')} text={t('home.exploreText')} more="/properties">
        <Loaded query={latest}>
          {({ items }) => items.length ? (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-start">
              <div className="order-2 flex snap-x gap-4 overflow-x-auto pb-2 lg:order-1 lg:max-h-[38rem] lg:flex-col lg:overflow-y-auto lg:pe-2">
                {items.map((p) => <div key={p.id} className="w-[18rem] shrink-0 snap-start sm:w-[20rem] lg:w-full"><PropertyCard p={p} /></div>)}
              </div>
              <div className="order-1 lg:order-2 lg:sticky lg:top-24">
                <ListingsMap items={items} />
              </div>
            </div>
          ) : (
            <div className="grid gap-6">
              <Empty title={t('home.empty')} hint={t('home.emptyHint')}>
                <Link to="/account/properties/new" className="btn btn-primary">{t('nav.addListing')}</Link>
              </Empty>
              <CountryMap />
            </div>
          )}
        </Loaded>
      </Section>

      <section className="mt-16 bg-[#061a1e] py-16 text-white lg:mt-24 lg:py-24" aria-labelledby="how-title">
        <div className="page">
          <h2 id="how-title" className="mb-10 text-3xl font-extrabold tracking-tight sm:text-4xl">{t('home.howTitle')}</h2>
          <ol className="grid gap-8 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="border-t-2 border-sun pt-6">
                <span className="text-6xl font-black tabular-nums text-sun" aria-hidden>0{i + 1}</span>
                <h3 className="mt-4 text-xl font-bold">{t(step.title)}</h3>
                <p className="mt-2 text-white/70">{t(step.text)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {Boolean(trusted.data?.length) && (
        <Section title={t('home.trusted')} text={t('home.trustedText')}>
          <Grid>{trusted.data!.map((p) => <ProviderCard key={p.id} p={p} />)}</Grid>
        </Section>
      )}

      <section className="page mt-16 lg:mt-24" aria-labelledby="features-title">
        <h2 id="features-title" className="mb-6 text-2xl font-bold sm:text-3xl">{t('home.featTitle')}</h2>
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className={`lift rounded-3xl p-6 ${i === 0 ? 'bg-sun text-ink' : 'border border-line bg-white'}`}>
              <span className={`grid size-12 place-items-center rounded-2xl ${i === 0 ? 'bg-ink text-sun' : 'bg-sun/15 text-ember'}`}>
                <Icon className="size-6" aria-hidden />
              </span>
              <h3 className="mt-6 text-lg font-bold">{t(title)}</h3>
              <p className={`mt-2 ${i === 0 ? 'text-ink/75' : 'text-muted'}`}>{t(text)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="page mb-16 mt-16 lg:mt-24" aria-labelledby="cta-title">
        <div className="relative isolate flex flex-wrap items-center justify-between gap-8 overflow-hidden rounded-3xl bg-sun p-8 text-ink sm:p-12">
          <div className="max-w-2xl">
            <h2 id="cta-title" className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t('home.ctaTitle')}</h2>
            <p className="mt-3 text-ink/75">{t('home.ctaText')}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/account/properties/new" className="btn bg-ink text-white hover:bg-ink/90"><Zap aria-hidden />{t('nav.addListing')}</Link>
            <Link to="/account/services/new" className="btn border border-ink/30 bg-white/40 text-ink hover:bg-white">
              <Armchair aria-hidden />{t('account.addService')}
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
