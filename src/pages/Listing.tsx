import { useQuery } from '@tanstack/react-query'
import { Bath, BedDouble, Check, Home, Ruler } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { FavoriteButton, Grid, PropertyCard, PurposeBadge, ServiceCard, useCategoryName, useRegionName } from '../components/Cards'
import { ContactButtons, FactTiles, Gallery, LocationSection, ReportButton, RequestButton, Reviews } from '../components/Detail'
import { Avatar, Loaded, Notice, Rating, Verified } from '../components/ui'
import { getProperty, getProvider, getProviderProperties, getProviderServices, getService } from '../lib/api'
import { useI18n, useTitle } from '../lib/i18n'
import { useSession } from '../lib/session'
import type { Property, Provider, ProviderSummary, Service } from '../lib/types'
import NotFound from './NotFound'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
function useId() {
  const { id = '' } = useParams()
  return UUID.test(id) ? id : null
}

function DetailLayout({ main, aside }: { main: ReactNode; aside: ReactNode }) {
  return (
    <div className="page grid gap-10 py-8 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-12">
      <div className="min-w-0 space-y-10">{main}</div>
      <aside>
        <div className="relative grid gap-3 overflow-hidden rounded-3xl border border-line/80 bg-white p-6 shadow-(--shadow-lift) lg:sticky lg:top-24">
          <span aria-hidden className="absolute inset-x-0 top-0 h-1.5 brand-gradient" />
          {aside}
        </div>
      </aside>
    </div>
  )
}

const Description = ({ text }: { text: string }) => {
  const { t } = useI18n()
  return text ? (
    <section>
      <h2 className="text-2xl font-bold">{t('listing.description')}</h2>
      <p dir="auto" className="mt-3 max-w-[70ch] whitespace-pre-line text-[1.05rem] leading-8 text-ink/85">{text}</p>
    </section>
  ) : null
}

const BusinessLink = ({ provider }: { provider: ProviderSummary }) => (
  <Link to={`/providers/${provider.id}`} className="flex items-center gap-3 hover:text-sea">
    <Avatar name={provider.name} path={provider.logo_path} />
    <span className="min-w-0">
      <span dir="auto" className="block font-medium">{provider.name}</span>
      <span className="flex flex-wrap items-center gap-2">
        {provider.is_verified && <Verified />}<Rating avg={provider.rating_avg} count={provider.rating_count} />
      </span>
    </span>
  </Link>
)

function OwnerNotice({ status, edit }: { status: string; edit: string }) {
  const { t } = useI18n()
  return (
    <>
      <Notice>{t('listing.yours')}{status !== 'published' && <> · {t('listing.unpublished')}</>}</Notice>
      <Link to={edit} className="btn btn-secondary">{t('common.edit')}</Link>
    </>
  )
}

function PropertyView({ p }: { p: Property }) {
  const { t, price, date, compact, number } = useI18n()
  const { user } = useSession()
  const regionName = useRegionName()
  useTitle(p.title)
  return (
    <DetailLayout
      main={
        <>
          <Gallery media={p.media} title={p.title} />
          <header>
            <div className="flex flex-wrap items-center gap-2">
              <PurposeBadge purpose={p.purpose} /><span className="badge bg-salt">{t(`type.${p.type}`)}</span>
              {p.furnished && <span className="badge bg-salt">{t('listing.furnished')}</span>}
              <Rating avg={p.rating_avg} count={p.rating_count} />
            </div>
            <h1 dir="auto" className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">{p.title}</h1>
            <p className="mt-3 text-lg font-semibold text-sea-deep sm:hidden">{price(p)}</p>
            <div className="mt-6"><FactTiles items={[
              ...(p.bedrooms ? [{ icon: BedDouble, label: t('listing.bedrooms'), value: number(p.bedrooms) }] : []),
              ...(p.bathrooms ? [{ icon: Bath, label: t('listing.bathrooms'), value: number(p.bathrooms) }] : []),
              ...(p.area_m2 ? [{ icon: Ruler, label: t('listing.area'), value: `${number(p.area_m2)} m²` }] : []),
              { icon: Home, label: t('filter.type'), value: t(`type.${p.type}`) },
            ]} /></div>
            {p.published_at && <p className="mt-2 text-sm text-muted">{t('listing.published', { date: date(p.published_at) })}</p>}
          </header>
          <Description text={p.description} />
          {p.amenities.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold">{t('listing.amenities')}</h2>
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {p.amenities.map((a) => <li key={a} className="flex items-center gap-3 rounded-xl bg-sea-soft/50 px-3 py-2.5 font-medium"><span className="grid size-7 place-items-center rounded-full bg-sea text-white"><Check className="size-4" aria-hidden /></span>{t(`amenity.${a}`)}</li>)}
              </ul>
            </section>
          )}
          <LocationSection at={p} tone={p.purpose} label={compact(p.price)}
            address={[p.address, p.neighborhood, regionName(p.region_id)].filter(Boolean).join(' · ')} />
          <Reviews target="property" id={p.id} />
          <div className="border-t border-line pt-4"><ReportButton target={{ property_id: p.id }} /></div>
        </>
      }
      aside={
        <>
          <p className="text-3xl font-bold tracking-tight text-sea-deep">{price(p)}</p>
          {p.provider ? <BusinessLink provider={p.provider} /> : p.owner && (
            <div className="flex items-center gap-3">
              <Avatar name={p.owner.full_name} path={p.owner.avatar_path} />
              <div><p dir="auto" className="font-medium">{p.owner.full_name}</p><p className="text-sm text-muted">{t('listing.owner')}</p></div>
            </div>
          )}
          {user?.id === p.owner_id
            ? <OwnerNotice status={p.status} edit={`/account/properties/${p.id}`} />
            : (
              <>
                <RequestButton target={{ property_id: p.id }} kinds={p.purpose === 'sale' ? ['viewing', 'purchase'] : ['viewing', 'rental']} />
                <ContactButtons target={{ type: 'property', id: p.id }} phone={p.contact_phone ?? p.provider?.phone} whatsapp={p.provider?.whatsapp} />
                <FavoriteButton target={{ property_id: p.id }} withLabel />
              </>
            )}
        </>
      } />
  )
}

function ServiceView({ s }: { s: Service }) {
  const { t, servicePrice, date, compact } = useI18n()
  const { user } = useSession()
  const regionName = useRegionName()
  const categoryName = useCategoryName()
  useTitle(s.title)
  return (
    <DetailLayout
      main={
        <>
          <Gallery media={s.media} title={s.title} />
          <header>
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge bg-ink text-white">{categoryName(s.category_id)}</span><Rating avg={s.rating_avg} count={s.rating_count} />
            </div>
            <h1 dir="auto" className="mt-3 text-2xl sm:text-3xl">{s.title}</h1>
            {s.published_at && <p className="mt-2 text-sm text-muted">{t('listing.published', { date: date(s.published_at) })}</p>}
          </header>
          <Description text={s.description} />
          {s.lat !== null && s.lng !== null && (
            <LocationSection at={{ lat: s.lat, lng: s.lng }} tone="service" label={s.price ? compact(s.price) : t('priceType.quote')}
              address={[s.address, regionName(s.region_id)].filter(Boolean).join(' · ')} />
          )}
          <Reviews target="service" id={s.id} />
          <div className="border-t border-line pt-4"><ReportButton target={{ service_id: s.id }} /></div>
        </>
      }
      aside={
        <>
          <p className="text-3xl font-bold tracking-tight text-sea-deep">{servicePrice(s)}</p>
          <p className="text-muted">{regionName(s.region_id)}</p>
          {s.provider && <BusinessLink provider={s.provider} />}
          {user && user.id === s.provider?.owner_id
            ? <OwnerNotice status={s.status} edit={`/account/services/${s.id}`} />
            : (
              <>
                <RequestButton target={{ service_id: s.id }} kinds={['service']} />
                <ContactButtons target={{ type: 'service', id: s.id }} phone={s.provider?.phone} whatsapp={s.provider?.whatsapp} />
                <FavoriteButton target={{ service_id: s.id }} withLabel />
              </>
            )}
        </>
      } />
  )
}

function ProviderView({ p }: { p: Provider }) {
  const { t } = useI18n()
  const { user } = useSession()
  const regionName = useRegionName()
  const isAgency = p.kind === 'agency'
  const properties = useQuery({ queryKey: ['properties', 'provider', p.id], queryFn: () => getProviderProperties(p.id), enabled: isAgency })
  const services = useQuery({ queryKey: ['services', 'provider', p.id], queryFn: () => getProviderServices(p.id), enabled: !isAgency })
  useTitle(p.name)
  return (
    <DetailLayout
      main={
        <>
          <header className="flex items-center gap-5">
            <Avatar name={p.name} path={p.logo_path} size="size-20 text-3xl" />
            <div>
              <h1 dir="auto" className="text-2xl sm:text-3xl">{p.name}</h1>
              <p className="text-muted">{t(`provider.${p.kind}`)} · {regionName(p.region_id)}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3">{p.is_verified && <Verified />}<Rating avg={p.rating_avg} count={p.rating_count} /></div>
            </div>
          </header>
          <Description text={p.description} />
          {isAgency ? Boolean(properties.data?.length) && (
            <section><h2 className="mb-3 text-xl">{t('provider.properties')}</h2><Grid>{properties.data!.map((x) => <PropertyCard key={x.id} p={x} />)}</Grid></section>
          ) : Boolean(services.data?.length) && (
            <section><h2 className="mb-3 text-xl">{t('provider.services')}</h2><Grid>{services.data!.map((x) => <ServiceCard key={x.id} s={x} />)}</Grid></section>
          )}
          {p.lat !== null && p.lng !== null && (
            <LocationSection at={{ lat: p.lat, lng: p.lng }} tone="place" label={p.name}
              address={[p.address, regionName(p.region_id)].filter(Boolean).join(' · ')} />
          )}
          <Reviews target="provider" id={p.id} />
          <div className="border-t border-line pt-4"><ReportButton target={{ provider_id: p.id }} /></div>
        </>
      }
      aside={user?.id === p.owner_id
        ? <Link to="/account/business" className="btn btn-secondary">{t('common.edit')}</Link>
        : (
          <>
            <ContactButtons target={{ type: 'provider', id: p.id }} phone={p.phone} whatsapp={p.whatsapp} />
            {p.email && <a href={`mailto:${p.email}`} className="link break-all text-center">{p.email}</a>}
          </>
        )} />
  )
}

export function PropertyPage() {
  const id = useId()
  const query = useQuery({ queryKey: ['properties', 'one', id], queryFn: () => getProperty(id!), enabled: Boolean(id) })
  if (!id) return <NotFound />
  return <Loaded query={query}>{(p) => (p ? <PropertyView key={p.id} p={p} /> : <NotFound />)}</Loaded>
}
export function ServicePage() {
  const id = useId()
  const query = useQuery({ queryKey: ['services', 'one', id], queryFn: () => getService(id!), enabled: Boolean(id) })
  if (!id) return <NotFound />
  return <Loaded query={query}>{(s) => (s ? <ServiceView key={s.id} s={s} /> : <NotFound />)}</Loaded>
}
export function ProviderPage() {
  const id = useId()
  const query = useQuery({ queryKey: ['providers', 'one', id], queryFn: () => getProvider(id!), enabled: Boolean(id) })
  if (!id) return <NotFound />
  return <Loaded query={query}>{(p) => (p ? <ProviderView key={p.id} p={p} /> : <NotFound />)}</Loaded>
}
