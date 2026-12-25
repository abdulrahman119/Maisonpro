import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Armchair, Bath, BedDouble, BrickWall, Bug, Droplets, Hammer, Heart, ImageOff, Lamp, LayoutGrid, MapPin, PaintRoller, Ruler,
  Shield, Snowflake, Sparkles, Truck, WashingMachine, Wrench, Zap, type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { addFavorite, publicUrl, removeFavorite } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useCategories, useFavoriteIds, useLoginGate, useRegions } from '../lib/session'
import type { Media, PropertyCard as PropertyCardData, Provider, ServiceCard as ServiceCardData } from '../lib/types'
import { Avatar, Rating, Verified } from './ui'

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  wrench: Wrench, zap: Zap, snowflake: Snowflake, sparkles: Sparkles, paint_roller: PaintRoller, hammer: Hammer,
  brick_wall: BrickWall, washing_machine: WashingMachine, truck: Truck, droplets: Droplets, bug: Bug, shield: Shield,
  layout_grid: LayoutGrid, armchair: Armchair, lamp: Lamp,
}
export function CategoryIcon({ icon, className }: { icon: string; className?: string }) {
  const Icon = CATEGORY_ICONS[icon] ?? Wrench
  return <Icon aria-hidden className={className} />
}

export const sortedMedia = (media: Media[]) => media.toSorted((a, b) => a.position - b.position)

export function useRegionName() {
  const { data } = useRegions()
  const { name } = useI18n()
  return (id: string) => name(data?.find((r) => r.id === id))
}
export function useCategoryName() {
  const { data } = useCategories()
  const { name } = useI18n()
  return (id: string) => name(data?.find((c) => c.id === id))
}

export function FavoriteButton({ target, withLabel, className = '' }: {
  target: { property_id: string } | { service_id: string }; withLabel?: boolean; className?: string
}) {
  const { t } = useI18n()
  const passGate = useLoginGate()
  const queryClient = useQueryClient()
  const { data: ids } = useFavoriteIds()
  const saved = ids?.find((f) =>
    'property_id' in target ? f.property_id === target.property_id : f.service_id === target.service_id)
  const toggle = useMutation({
    mutationFn: async () => { await (saved ? removeFavorite(saved.id) : addFavorite(target)) },
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['favorite-ids'] }),
      queryClient.invalidateQueries({ queryKey: ['favorites'] }),
    ]),
  })
  const label = t(saved ? 'listing.unsave' : 'listing.save')
  return (
    <button type="button" aria-pressed={Boolean(saved)} aria-label={withLabel ? undefined : label} disabled={toggle.isPending}
      className={`btn ${withLabel ? 'btn-secondary' : 'size-11 bg-white p-0 shadow-md hover:text-ember'} ${className}`}
      onClick={() => passGate() && toggle.mutate()}>
      <Heart className={saved ? 'fill-ember text-ember' : ''} />{withLabel && label}
    </button>
  )
}

function Card({ to, media, title, badge, favorite, children }: {
  to: string; media: Media[]; title: string; badge?: ReactNode; favorite?: ReactNode; children: ReactNode
}) {
  const { t } = useI18n()
  const cover = sortedMedia(media)[0]
  return (
    <article className="panel group relative flex flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-(--shadow-lift)">
      <div className="relative aspect-[4/3] bg-salt">
        {cover
          ? <img src={publicUrl('listing-images', cover.storage_path)} alt="" loading="lazy" className="card-zoom size-full object-cover" />
          : <span className="grid size-full place-items-center content-center gap-1 text-sm text-muted">
              <ImageOff className="size-7" aria-hidden />{t('listing.noPhoto')}
            </span>}
        <div className="absolute start-3 top-3">{badge}</div>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="order-2 line-clamp-2 font-medium">
          {/* The link covers the whole card; the favorite button sits above it. */}
          <Link to={to} dir="auto" className="after:absolute after:inset-0 group-hover:text-sea">{title}</Link>
        </h3>
        {children}
      </div>
      {favorite && <div className="absolute end-3 top-3 z-10">{favorite}</div>}
    </article>
  )
}

export function PropertySpecs({ p }: { p: Pick<PropertyCardData, 'bedrooms' | 'bathrooms' | 'area_m2'> }) {
  const { t, number } = useI18n()
  const items: [LucideIcon, string][] = []
  if (p.bedrooms) items.push([BedDouble, `${number(p.bedrooms)} ${t('listing.bedrooms')}`])
  if (p.bathrooms) items.push([Bath, `${number(p.bathrooms)} ${t('listing.bathrooms')}`])
  if (p.area_m2) items.push([Ruler, `${number(p.area_m2)} ${t('listing.area')}`])
  if (!items.length) return null
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {items.map(([Icon, text]) => (
        <li key={text} className="inline-flex items-center gap-1.5"><Icon className="size-4 text-muted" aria-hidden />{text}</li>
      ))}
    </ul>
  )
}

export const PurposeBadge = ({ purpose }: { purpose: 'sale' | 'rent' }) => {
  const { t } = useI18n()
  return <span className={`badge text-white ${purpose === 'sale' ? 'bg-sea' : 'bg-ember'}`}>{t(`purpose.${purpose}`)}</span>
}

export function PropertyCard({ p }: { p: PropertyCardData }) {
  const { t, price } = useI18n()
  const regionName = useRegionName()
  return (
    <Card to={`/properties/${p.id}`} media={p.media} title={p.title} badge={<PurposeBadge purpose={p.purpose} />}
      favorite={<FavoriteButton target={{ property_id: p.id }} />}>
      <p className="order-1 text-lg font-semibold text-sea-deep">{price(p)}</p>
      <p className="order-3 flex items-center gap-1 text-muted">
        <MapPin className="size-4 shrink-0" aria-hidden />
        <span className="truncate">{[p.neighborhood, regionName(p.region_id)].filter(Boolean).join(' · ')}</span>
      </p>
      <div className="order-4 mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 text-sm">
        <span>{t(`type.${p.type}`)}</span><PropertySpecs p={p} /><Rating avg={p.rating_avg} count={p.rating_count} />
      </div>
    </Card>
  )
}

export function ServiceCard({ s }: { s: ServiceCardData }) {
  const { servicePrice } = useI18n()
  const regionName = useRegionName()
  const categoryName = useCategoryName()
  return (
    <Card to={`/services/${s.id}`} media={s.media} title={s.title}
      badge={<span className="badge bg-ink text-white">{categoryName(s.category_id)}</span>}
      favorite={<FavoriteButton target={{ service_id: s.id }} />}>
      <p className="order-1 text-lg font-semibold text-sea-deep">{servicePrice(s)}</p>
      <p className="order-3 flex items-center gap-1 text-muted"><MapPin className="size-4 shrink-0" aria-hidden />{regionName(s.region_id)}</p>
      <div className="order-4 mt-auto flex flex-wrap items-center gap-2 pt-2 text-sm">
        <span dir="auto" className="truncate">{s.provider?.name}</span>
        {s.provider?.is_verified && <Verified />}
        <span className="ms-auto"><Rating avg={s.rating_avg} count={s.rating_count} /></span>
      </div>
    </Card>
  )
}

export function ProviderCard({ p }: { p: Provider }) {
  const { t } = useI18n()
  const regionName = useRegionName()
  return (
    <article className="panel relative flex gap-4 p-5 transition-shadow hover:shadow-lg">
      <Avatar name={p.name} path={p.logo_path} size="size-16 text-2xl" />
      <div className="min-w-0 flex-1">
        <h3><Link to={`/providers/${p.id}`} dir="auto" className="after:absolute after:inset-0 hover:text-sea">{p.name}</Link></h3>
        <p className="text-muted">{t(`provider.${p.kind}`)} · {regionName(p.region_id)}</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {p.is_verified && <Verified />}<Rating avg={p.rating_avg} count={p.rating_count} />
        </div>
      </div>
    </article>
  )
}

export const Grid = ({ children }: { children: ReactNode }) =>
  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
