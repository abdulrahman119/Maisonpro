import { useQuery } from '@tanstack/react-query'
import { KeyRound, Search, Tag, Wrench, type LucideIcon } from 'lucide-react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { CategoryIcon, Grid, PropertyCard, ProviderCard, ServiceCard, sortedMedia } from '../components/Cards'
import { BaseMap, FitTo, Pin } from '../components/Map'
import { Empty, Field, Loaded } from '../components/ui'
import {
  getFeaturedProperties, getFeaturedServices, getRegionCounts, getTrustedProviders, publicUrl, searchProperties, searchServices,
} from '../lib/api'
import { useI18n, useTitle } from '../lib/i18n'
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
    <BaseMap wheel={false} zoom={9} label={t('common.map')} className="h-[24rem] rounded-2xl border border-line shadow-lg sm:h-[30rem] lg:h-[38rem]">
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

const Section = ({ title, more, children }: { title: string; more?: string; children: ReactNode }) => {
  const { t } = useI18n()
  return (
    <section className="page mt-14">
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <h2 className="text-2xl">{title}</h2>
        {more && <Link to={more} className="link shrink-0">{t('home.seeAll')}</Link>}
      </div>
      {children}
    </section>
  )
}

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
      <div className="relative isolate overflow-hidden bg-sea-deep text-white">
        <span aria-hidden className="pointer-events-none absolute -end-24 -top-24 -z-10 size-96 rounded-full bg-sea/60 blur-3xl" />
        <span aria-hidden className="pointer-events-none absolute -bottom-32 start-10 -z-10 size-80 rounded-full bg-sun/25 blur-3xl" />
        <div className="page py-10 lg:py-14">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-sm font-medium">
            <span className="size-2 rounded-full bg-sun" aria-hidden />{t('home.kicker')}
          </p>
          <h1 className="max-w-3xl text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">{t('home.title')}</h1>
          <p className="mt-4 max-w-2xl text-lg text-white/80">{t('home.lead')}</p>
          <div className="mt-8 rounded-2xl bg-white p-4 text-ink shadow-2xl shadow-black/30 ring-1 ring-white/10 sm:p-5">
            <SearchPanel />
          </div>
        </div>
      </div>

      <section className="page mt-10 lg:mt-14" aria-labelledby="explore-title">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="explore-title" className="text-2xl font-bold">{t('home.exploreTitle')}</h2>
            <p className="mt-1 text-muted">{t('home.exploreText')}</p>
          </div>
          <Link to="/properties" className="link shrink-0">{t('home.seeAll')}</Link>
        </div>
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
          ) : <CountryMap />}
        </Loaded>
      </section>

      {Boolean(featured.data?.length || featuredServices.data?.length) && (
        <section className="page mt-14">
          <div className="mb-5">
            <h2 className="text-2xl">{t('home.featured')}</h2>
            <p className="mt-1 text-muted">{t('home.featuredText')}</p>
          </div>
          <Grid>
            {featured.data?.map((p) => <PropertyCard key={`p-${p.id}`} p={p} />)}
            {featuredServices.data?.map((s) => <ServiceCard key={`s-${s.id}`} s={s} />)}
          </Grid>
        </section>
      )}

      <Section title={t('home.latest')} more={latest.data?.items.length ? '/properties' : undefined}>
        <Loaded query={latest}>
          {({ items }) => items.length
            ? <Grid>{items.map((p) => <PropertyCard key={p.id} p={p} />)}</Grid>
            : <Empty title={t('home.empty')} hint={t('home.emptyHint')}>
                <Link to="/account/properties/new" className="btn btn-primary">{t('nav.addListing')}</Link>
              </Empty>}
        </Loaded>
      </Section>

      <Section title={t('home.categories')} more="/services">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {categories.map((c) => (
            <li key={c.id}>
              <Link to={`/services?category=${c.id}`} className="flex h-full items-center gap-3 rounded-xl bg-salt px-4 py-4 font-medium transition-colors hover:bg-sea-soft">
                <CategoryIcon icon={c.icon} className="size-6 shrink-0 text-sea" />{name(c)}
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {Boolean(trusted.data?.length) && (
        <section className="page mt-14">
          <div className="mb-5">
            <h2 className="text-2xl">{t('home.trusted')}</h2>
            <p className="mt-1 text-muted">{t('home.trustedText')}</p>
          </div>
          <Grid>{trusted.data!.map((p) => <ProviderCard key={p.id} p={p} />)}</Grid>
        </section>
      )}

      {Boolean(services.data?.items.length) && (
        <Section title={t('home.latestServices')} more="/services">
          <Grid>{services.data!.items.map((s) => <ServiceCard key={s.id} s={s} />)}</Grid>
        </Section>
      )}

      <section className="page mt-14">
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-sea-soft p-6 sm:p-10">
          <div className="max-w-2xl">
            <h2 className="text-2xl">{t('home.ownerTitle')}</h2>
            <p className="mt-2">{t('home.ownerText')}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/account/properties/new" className="btn btn-primary">{t('nav.addListing')}</Link>
            <Link to="/account/services/new" className="btn btn-secondary">{t('account.addService')}</Link>
          </div>
        </div>
      </section>
    </>
  )
}
