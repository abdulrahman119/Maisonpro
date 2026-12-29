import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { List, LocateFixed, Map as MapIcon, X } from 'lucide-react'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PAGE_SIZE, publicUrl, type Area, type Near } from '../lib/api'
import { errorText } from '../lib/errors'
import { locateUser } from '../lib/geo'
import { useI18n } from '../lib/i18n'
import { useRegions } from '../lib/session'
import type { StringKey } from '../lib/strings'
import type { LatLng } from '../lib/types'
import { AreaSearch, BaseMap, FitTo, Pin, YouPin, type PinTone } from './Map'
import { Empty, Field, Spinner } from './ui'

const RADII = [2, 5, 10, 25, 50]

const numbers = (text: string | null, count: number) => {
  const parts = text?.split(',').map(Number)
  return parts?.length === count && parts.every(Number.isFinite) ? parts : undefined
}

/** Search filters live in the URL, so a search can be shared, bookmarked and reached with the back button. */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  const get = (key: string) => params.get(key) ?? ''
  const positive = (key: string) => (Number(params.get(key)) > 0 ? Number(params.get(key)) : undefined)
  const near = numbers(params.get('near'), 3)
  const area = numbers(params.get('area'), 4)

  const set = (changes: Record<string, string | undefined>) => setParams((current) => {
    const next = new URLSearchParams(current)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    return next
  }, { replace: true, preventScrollReset: true })

  return {
    get, positive, set,
    near: near && ({ lat: near[0], lng: near[1], km: Math.min(near[2], 200) } satisfies Near),
    area: area && ({ south: area[0], west: area[1], north: area[2], east: area[3] } satisfies Area),
    active: [...params.keys()].filter((key) => key !== 'purpose' && key !== 'sort').length,
    clear: () => setParams(params.get('purpose') ? { purpose: params.get('purpose')! } : {}, { replace: true }),
  }
}
export type Filters = ReturnType<typeof useFilters>

export function KeywordFilter({ filters }: { filters: Filters }) {
  const { t } = useI18n()
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    filters.set({ q: String(new FormData(e.currentTarget).get('q')).trim() })
  }
  return (
    <form role="search" onSubmit={submit}>
      <Field label={t('filter.keyword')}>
        {(props) => (
          <div className="flex gap-2">
            {/* The key resets the field when the filter is cleared elsewhere. */}
            <input {...props} key={filters.get('q')} type="search" name="q" defaultValue={filters.get('q')} maxLength={80}
              placeholder={t('filter.keywordHint')} className="input min-w-0" />
            <button className="btn btn-secondary">{t('common.search')}</button>
          </div>
        )}
      </Field>
    </form>
  )
}

export function SelectFilter({ filters, name, label, options, any }: {
  filters: Filters; name: string; label: string; options: { value: string; label: string }[]; any?: string
}) {
  const { t } = useI18n()
  return (
    <Field label={label}>
      {(props) => (
        <select {...props} className="input" value={filters.get(name)} onChange={(e) => filters.set({ [name]: e.target.value })}>
          <option value="">{any ?? t('common.all')}</option>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Field>
  )
}

export function RegionFilter({ filters }: { filters: Filters }) {
  const { t, name } = useI18n()
  const { data = [] } = useRegions()
  return <SelectFilter filters={filters} name="region" label={t('filter.region')} any={t('filter.allRegions')}
    options={data.map((r) => ({ value: r.id, label: name(r) }))} />
}

function PlaceFilter({ filters }: { filters: Filters }) {
  const { t, number } = useI18n()
  const [error, setError] = useState<StringKey>()
  const [busy, setBusy] = useState(false)
  const { near, area } = filters

  const search = (at: LatLng, km: number) =>
    filters.set({ near: `${at.lat.toFixed(5)},${at.lng.toFixed(5)},${km}`, area: undefined, region: undefined })

  if (near) {
    return (
      <div className="flex gap-2">
        <select aria-label={t('map.nearMe')} className="input w-auto" value={near.km} onChange={(e) => search(near, Number(e.target.value))}>
          {[...new Set([...RADII, near.km])].map((km) => <option key={km} value={km}>{t('map.within', { n: number(km) })}</option>)}
        </select>
        <button type="button" className="btn btn-secondary" onClick={() => filters.set({ near: undefined })}><X />{t('map.nearMe')}</button>
      </div>
    )
  }
  if (area) {
    return <button type="button" className="btn btn-secondary" onClick={() => filters.set({ area: undefined })}><X />{t('map.areaActive')}</button>
  }
  return (
    <div>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => {
        setBusy(true)
        setError(undefined)
        locateUser().then((at) => search(at, 5), setError).finally(() => setBusy(false))
      }}><LocateFixed />{t('map.nearMe')}</button>
      {error && <p role="alert" className="mt-1 max-w-sm text-sm text-ember">{t(error)}</p>}
    </div>
  )
}

export interface MapItem extends LatLng { id: string; title: string; label: string; tone: PinTone; to: string; detail: string; image?: string }

/** The card shown when a visitor taps a map pin: photo, price, title and one clear button. */
function MapPopup({ item }: { item: MapItem }) {
  const { t } = useI18n()
  return (
    <div className="w-60">
      {item.image && <img src={publicUrl('listing-images', item.image)} alt="" loading="lazy" className="mb-2 aspect-[16/10] w-full rounded-lg object-cover" />}
      <p className="text-lg font-bold text-sea-deep">{item.detail}</p>
      <p dir="auto" className="line-clamp-2 font-semibold">{item.title}</p>
      <Link to={item.to} className="btn btn-primary btn-small mt-3 w-full">{t('home.viewListing')}</Link>
    </div>
  )
}

/** Results on one side and the same results on a live map on the other. */
export function Browse<T extends { id: string }, P>({ title, filters, controls, sort, queryKey, search, pins, toItem, render, empty }: {
  title: string
  filters: Filters
  controls: ReactNode
  sort?: ReactNode
  queryKey: unknown[]
  search: (offset: number) => Promise<{ items: T[]; total: number }>
  pins: () => Promise<P[]>
  toItem: (pin: P) => MapItem
  render: (item: T) => ReactNode
  /** Shown when nothing is published at all, as opposed to nothing matching the filters. */
  empty: ReactNode
}) {
  const { t, number } = useI18n()
  const [view, setView] = useState<'list' | 'map'>('list')
  const list = useInfiniteQuery({
    queryKey: [...queryKey, 'list'],
    queryFn: ({ pageParam }) => search(pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (pages.length * PAGE_SIZE < last.total ? pages.length * PAGE_SIZE : undefined),
  })
  const { data: pinData } = useQuery({ queryKey: [...queryKey, 'pins'], queryFn: pins })
  const items = useMemo(() => pinData?.map(toItem) ?? [], [pinData, toItem])
  const results = list.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <div className="page py-6">
      <h1 className="text-2xl sm:text-3xl">{title}</h1>
      <div className="mt-4 rounded-xl bg-salt p-4">{controls}</div>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <PlaceFilter filters={filters} />
        {filters.active > 0 && <button type="button" className="btn btn-quiet" onClick={filters.clear}>{t('filter.clear')}</button>}
        <div className="ms-auto flex items-center gap-3">{sort}</div>
        <button type="button" className="btn btn-secondary lg:hidden" onClick={() => setView(view === 'list' ? 'map' : 'list')}>
          {view === 'list' ? <><MapIcon />{t('common.map')}</> : <><List />{t('common.list')}</>}
        </button>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-label={t('common.list')} className={view === 'map' ? 'max-lg:hidden' : ''}>
          {list.data && results.length > 0 && (
            <p aria-live="polite" className="mb-3 text-muted">{t('common.results', { n: number(list.data.pages[0].total) })}</p>
          )}
          {list.isPending ? <Spinner />
            : list.isError ? (
              <Empty title={t('error.load')} hint={errorText(list.error, t)}>
                <button type="button" className="btn btn-secondary" onClick={() => list.refetch()}>{t('common.retry')}</button>
              </Empty>
            )
            : results.length === 0 ? (
              filters.active > 0
                ? <Empty title={t('filter.none')} hint={t('filter.noneHint')}>
                    <button type="button" className="btn btn-secondary" onClick={filters.clear}>{t('filter.clear')}</button>
                  </Empty>
                : empty
            )
            : <div className="grid gap-5 sm:grid-cols-2">{results.map(render)}</div>}
          {list.hasNextPage && (
            <div className="mt-6 text-center">
              <button type="button" className="btn btn-secondary" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
                {t('common.more')}
              </button>
            </div>
          )}
        </section>
        <div className={view === 'list' ? 'max-lg:hidden' : ''}>
          <BaseMap label={t('common.map')} className="h-[70dvh] rounded-xl border border-line lg:sticky lg:top-4 lg:h-[calc(100dvh-2rem)]">
            <FitTo points={items} near={filters.near} area={filters.area} />
            <AreaSearch onSearch={(a) => filters.set({
              area: [a.south, a.west, a.north, a.east].map((n) => n.toFixed(5)).join(','), near: undefined, region: undefined,
            })} />
            {filters.near && <YouPin at={filters.near} km={filters.near.km} />}
            {items.map((item) => (
              <Pin key={item.id} at={item} label={item.label} tone={item.tone} title={item.title}>
                <MapPopup item={item} />
              </Pin>
            ))}
          </BaseMap>
        </div>
      </div>
    </div>
  )
}
