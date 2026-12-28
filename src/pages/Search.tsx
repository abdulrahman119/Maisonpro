import { useInfiniteQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { Link } from 'react-router'
import { Browse, KeywordFilter, RegionFilter, SelectFilter, useFilters, type MapItem } from '../components/Browse'
import { Grid, PropertyCard, ProviderCard, ServiceCard } from '../components/Cards'
import { Empty, Field, Spinner } from '../components/ui'
import {
  getPropertyPins, getServicePins, PAGE_SIZE, searchProperties, searchProviders, searchServices, type PropertyFilters,
} from '../lib/api'
import { errorText } from '../lib/errors'
import { useI18n, useTitle } from '../lib/i18n'
import { useCategories } from '../lib/session'
import { PROPERTY_TYPES, type PropertyPin, type ServicePin } from '../lib/types'

export function Properties() {
  const i18n = useI18n()
  const { t, number } = i18n
  const filters = useFilters()
  const purpose = filters.get('purpose')
  const query: PropertyFilters = {
    purpose, type: filters.get('type'), region: filters.get('region'), q: filters.get('q'),
    minPrice: filters.positive('min'), maxPrice: filters.positive('max'), bedrooms: filters.positive('beds'),
    minArea: filters.positive('minArea'), maxArea: filters.positive('maxArea'),
    sort: filters.get('sort'), near: filters.near, area: filters.area,
  }
  const title = purpose === 'sale' || purpose === 'rent'
    ? `${t('provider.properties')} · ${t(`purpose.${purpose}`)}` : t('provider.properties')
  useTitle(title)

  const toItem = useCallback((p: PropertyPin): MapItem => ({
    ...p, label: i18n.compact(p.price) + (p.currency === 'DJF' ? '' : ` ${p.currency}`), tone: p.purpose,
    to: `/properties/${p.id}`, detail: i18n.price(p), image: coverPath(p.media),
  // The labels only change with the language.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [i18n.language])

  const priceField = (name: string, label: string) => (
    <Field label={label}>
      {(props) => (
        <input {...props} name={name} key={filters.get(name)} type="number" min={0} inputMode="numeric" defaultValue={filters.get(name)} className="input"
          onBlur={(e) => filters.set({ [name]: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && filters.set({ [name]: e.currentTarget.value })} />
      )}
    </Field>
  )

  return (
    <Browse title={title} filters={filters} queryKey={['properties', query]}
      search={(offset) => searchProperties(query, offset)} pins={() => getPropertyPins(query)}
      toItem={toItem} render={(p) => <PropertyCard key={p.id} p={p} />}
      empty={
        // With only sale or only rent chosen, the other kind may still have listings.
        <Empty title={t(purpose ? 'filter.none' : 'home.empty')} hint={purpose ? undefined : t('home.emptyHint')}>
          {purpose && <Link to="/properties" className="btn btn-secondary">{t('home.seeAll')}</Link>}
          <Link to="/account/properties/new" className="btn btn-primary">{t('nav.addListing')}</Link>
        </Empty>
      }
      sort={
        <select aria-label={t('filter.sort')} className="input w-auto" value={filters.get('sort')} onChange={(e) => filters.set({ sort: e.target.value })}>
          <option value="">{filters.near ? t('map.nearMe') : t('filter.newest')}</option>
          <option value="price_asc">{t('filter.priceAsc')}</option>
          <option value="price_desc">{t('filter.priceDesc')}</option>
        </select>
      }
      controls={
        <div className="space-y-4">
          {/* The three filters most people use come first; the rest sit behind one button. */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2"><KeywordFilter filters={filters} /></div>
            <RegionFilter filters={filters} />
            <SelectFilter filters={filters} name="purpose" label={t('filter.purpose')}
              options={(['sale', 'rent'] as const).map((v) => ({ value: v, label: t(`purpose.${v}`) }))} />
          </div>
          <details className="group rounded-xl">
            <summary className="btn btn-secondary btn-small cursor-pointer list-none">{t('filter.more')}</summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SelectFilter filters={filters} name="type" label={t('filter.type')}
                options={PROPERTY_TYPES.map((v) => ({ value: v, label: t(`type.${v}`) }))} />
              <SelectFilter filters={filters} name="beds" label={t('filter.bedrooms')}
                options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${number(n)}+` }))} />
              {priceField('min', t('filter.minPrice'))}
              {priceField('max', t('filter.maxPrice'))}
              {priceField('minArea', t('filter.minArea'))}
              {priceField('maxArea', t('filter.maxArea'))}
            </div>
          </details>
        </div>
      } />
  )
}

export function Services() {
  const i18n = useI18n()
  const { t, name } = i18n
  const filters = useFilters()
  const { data: categories = [] } = useCategories()
  const query = {
    category: filters.get('category'), region: filters.get('region'), q: filters.get('q'), near: filters.near, area: filters.area,
  }
  const category = categories.find((c) => c.id === query.category)
  const title = category ? name(category) : t('nav.services')
  useTitle(title)

  const toItem = useCallback((s: ServicePin): MapItem => ({
    id: s.id, title: s.title, lat: s.lat!, lng: s.lng!, tone: 'service', to: `/services/${s.id}`, image: coverPath(s.media),
    label: s.price ? i18n.compact(s.price) + (s.currency === 'DJF' ? '' : ` ${s.currency}`) : i18n.t('priceType.quote'),
    detail: i18n.servicePrice(s),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [i18n.language])

  return (
    <Browse title={title} filters={filters} queryKey={['services', query]}
      search={(offset) => searchServices(query, offset)} pins={() => getServicePins(query)}
      toItem={toItem} render={(s) => <ServiceCard key={s.id} s={s} />}
      empty={
        <Empty title={t('service.empty')} hint={t('service.emptyHint')}>
          <Link to="/account/services/new" className="btn btn-primary">{t('account.addService')}</Link>
        </Empty>
      }
      controls={
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2"><KeywordFilter filters={filters} /></div>
          <RegionFilter filters={filters} />
          <SelectFilter filters={filters} name="category" label={t('filter.category')}
            options={categories.map((c) => ({ value: c.id, label: name(c) }))} />
        </div>
      } />
  )
}

export function Providers() {
  const { t } = useI18n()
  const filters = useFilters()
  const query = { kind: filters.get('kind'), region: filters.get('region'), q: filters.get('q') }
  const list = useInfiniteQuery({
    queryKey: ['providers', query], queryFn: ({ pageParam }) => searchProviders(query, pageParam), initialPageParam: 0,
    getNextPageParam: (last, pages) => (pages.length * PAGE_SIZE < last.total ? pages.length * PAGE_SIZE : undefined),
  })
  const items = list.data?.pages.flatMap((p) => p.items) ?? []
  useTitle(t('nav.providers'))
  return (
    <div className="page py-6">
      <h1 className="text-2xl sm:text-3xl">{t('nav.providers')}</h1>
      <div className="my-5 grid gap-4 rounded-xl bg-salt p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2"><KeywordFilter filters={filters} /></div>
        <RegionFilter filters={filters} />
        <SelectFilter filters={filters} name="kind" label={t('filter.kind')}
          options={(['agency', 'service_provider'] as const).map((k) => ({ value: k, label: t(`provider.${k}`) }))} />
      </div>
      {list.isPending ? <Spinner />
        : list.isError ? (
          <Empty title={t('error.load')} hint={errorText(list.error, t)}>
            <button type="button" className="btn btn-secondary" onClick={() => list.refetch()}>{t('common.retry')}</button>
          </Empty>
        )
        : items.length ? <Grid>{items.map((p) => <ProviderCard key={p.id} p={p} />)}</Grid>
        : filters.active ? (
          <Empty title={t('filter.none')} hint={t('filter.noneHint')}>
            <button type="button" className="btn btn-secondary" onClick={filters.clear}>{t('filter.clear')}</button>
          </Empty>
        )
        : <Empty title={t('provider.none')} hint={t('provider.noneHint')} />}
      {list.hasNextPage && (
        <div className="mt-6 text-center">
          <button type="button" className="btn btn-secondary" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>{t('common.more')}</button>
        </div>
      )}
    </div>
  )
}

/** The first photo by position, for map popups. */
const coverPath = (media?: { storage_path: string; position: number }[]) =>
  media?.toSorted((a, b) => a.position - b.position)[0]?.storage_path
