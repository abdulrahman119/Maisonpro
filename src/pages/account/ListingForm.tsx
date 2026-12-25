import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PHONE_PATTERN } from '../../components/Detail'
import { LocationPicker } from '../../components/Map'
import { PhotoEditor, syncPhotos, toPhotos, type Photo } from '../../components/PhotoEditor'
import { Choice, Empty, ErrorNotice, Field, Loaded, Notice } from '../../components/ui'
import { getProperty, getService, saveListing, type ListingTable } from '../../lib/api'
import { useI18n, useTitle } from '../../lib/i18n'
import { useCategories, useProfileDetails, useRegions, useUserId } from '../../lib/session'
import {
  AMENITIES, CURRENCIES, PRICE_TYPES, PROPERTY_TYPES, RENT_PERIODS,
  type LatLng, type Media, type PriceType, type Property, type Provider, type Purpose, type Service,
} from '../../lib/types'
import NotFound from '../NotFound'
import { useMyProviders } from './Listings'

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim()
const textOrNull = (form: FormData, name: string) => text(form, name) || null
const numberOrNull = (form: FormData, name: string) => (text(form, name) ? Number(text(form, name)) : null)

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-4 border-t border-line pt-6"><h2 className="text-xl">{title}</h2>{children}</section>
}

/** Saves the listing first, then its photos. If photos fail, saving again continues on the same listing. */
function useListingSave(table: ListingTable, existing: { id: string; media: Media[] } | null) {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [savedId, setSavedId] = useState(existing?.id ?? null)
  const [stored, setStored] = useState(existing?.media ?? [])
  const [photos, setPhotos] = useState<Photo[]>(() => toPhotos(existing?.media ?? []))
  const [photosFailed, setPhotosFailed] = useState(false)

  const save = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      setPhotosFailed(false)
      const id = await saveListing(table, savedId, values)
      setSavedId(id)
      try {
        await syncPhotos(table, id, userId, stored, photos, (key, media) => {
          setStored((current) => [...current, media])
          setPhotos((current) => current.map((p) => (p.key === key ? { ...p, saved: media, blob: undefined } : p)))
        })
      } catch (error) {
        setPhotosFailed(true)
        throw error
      }
    },
    onSuccess: (_, values) => navigate('/account/listings', { state: { submitted: table, pending: values.status === 'published' } }),
    onSettled: () => Promise.all([table, 'region-counts'].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
  })
  return { save, photos, setPhotos, photosFailed }
}

function SaveBar({ state, suspended }: { state: ReturnType<typeof useListingSave>; suspended: boolean }) {
  const { t } = useI18n()
  const { save, photosFailed } = state
  return (
    <div className="space-y-4 border-t border-line pt-6">
      {photosFailed && <Notice>{t('error.partialSave')}</Notice>}
      <ErrorNotice error={save.error} />
      {suspended && <Notice tone="error">{t('error.suspended')}</Notice>}
      <div className="flex flex-wrap gap-3">
        {suspended
          ? <button name="status" value="suspended" className="btn btn-primary" disabled={save.isPending}>{t('common.save')}</button>
          : (
            <>
              <button name="status" value="published" className="btn btn-primary" disabled={save.isPending}>
                {save.isPending ? t('form.saving') : t('form.publish')}
              </button>
              <button name="status" value="draft" className="btn btn-secondary" disabled={save.isPending}>{t('form.saveDraft')}</button>
            </>
          )}
        <Link to="/account/listings" className="btn btn-quiet">{t('common.cancel')}</Link>
      </div>
    </div>
  )
}

const formData = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault()
  // Passing the pressed button includes its name and value, which say whether to publish or keep a draft.
  return new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter)
}

function TitleAndText({ title, description }: { title?: string; description?: string }) {
  const { t } = useI18n()
  return (
    <>
      <Field label={t('form.title')} hint={t('form.titleHint')}>
        {(props) => <input {...props} name="title" required minLength={5} maxLength={140} dir="auto" defaultValue={title} className="input" />}
      </Field>
      <Field label={t('listing.description')} optional>
        {(props) => <textarea {...props} name="description" rows={5} maxLength={5000} dir="auto" defaultValue={description} className="input" />}
      </Field>
    </>
  )
}

function PriceFields({ price, currency }: { price?: number | null; currency?: string }) {
  const { t } = useI18n()
  return (
    <>
      <Field label={t('form.price')}>
        {(props) => <input {...props} name="price" type="number" required min={1} max={999999999999} step="any" inputMode="decimal" dir="ltr"
          defaultValue={price ?? undefined} className="input" />}
      </Field>
      <Field label={t('form.currency')}>
        {(props) => (
          <select {...props} name="currency" defaultValue={currency ?? 'DJF'} className="input">
            {CURRENCIES.map((c) => <option key={c} value={c}>{t(`currency.${c}`)}</option>)}
          </select>
        )}
      </Field>
    </>
  )
}

function RegionField({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { t, name } = useI18n()
  const { data: regions = [] } = useRegions()
  return (
    <Field label={t('filter.region')}>
      {(props) => (
        <select {...props} required value={value} onChange={(e) => onChange(e.target.value)} className="input">
          <option value="" disabled />
          {regions.map((r) => <option key={r.id} value={r.id}>{name(r)}</option>)}
        </select>
      )}
    </Field>
  )
}

function PropertyEditor({ p, agency, phone }: { p: Property | null; agency?: Provider; phone: string | null }) {
  const { t } = useI18n()
  const { data: regions = [] } = useRegions()
  const state = useListingSave('properties', p)
  const [purpose, setPurpose] = useState<Purpose>(p?.purpose ?? 'sale')
  const [type, setType] = useState<string>(p?.type ?? '')
  const [region, setRegion] = useState(p?.region_id ?? 'djibouti')
  const [place, setPlace] = useState<LatLng | null>(p ? { lat: p.lat, lng: p.lng } : null)
  const [asAgency, setAsAgency] = useState(p ? (p.provider_id ? 'agency' : 'me') : agency ? 'agency' : 'me')
  const [pinMissing, setPinMissing] = useState(false)
  const isLand = type === 'land'

  const submit = (e: FormEvent<HTMLFormElement>) => {
    const form = formData(e)
    setPinMissing(!place)
    if (!place) return
    state.save.mutate({
      purpose, type, region_id: region, ...place,
      provider_id: agency && !agency.is_suspended && asAgency === 'agency' ? agency.id : null,
      title: text(form, 'title'), description: text(form, 'description'),
      price: Number(form.get('price')), currency: form.get('currency'),
      rent_period: purpose === 'rent' ? form.get('rent_period') : null,
      bedrooms: isLand ? null : numberOrNull(form, 'bedrooms'), bathrooms: isLand ? null : numberOrNull(form, 'bathrooms'),
      area_m2: numberOrNull(form, 'area_m2'), furnished: !isLand && form.has('furnished'), amenities: form.getAll('amenities'),
      neighborhood: textOrNull(form, 'neighborhood'), address: textOrNull(form, 'address'),
      contact_phone: textOrNull(form, 'contact_phone'), status: form.get('status'),
    })
  }

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-8">
      <Section title={t('form.basics')}>
        <Choice label={t('filter.purpose')} name="purpose" value={purpose} onChange={setPurpose}
          options={[{ value: 'sale', label: t('purpose.sale') }, { value: 'rent', label: t('purpose.rent') }]} />
        <Field label={t('filter.type')}>
          {(props) => (
            <select {...props} name="type" required value={type} onChange={(e) => setType(e.target.value)} className="input">
              <option value="" disabled>{t('form.chooseType')}</option>
              {PROPERTY_TYPES.map((v) => <option key={v} value={v}>{t(`type.${v}`)}</option>)}
            </select>
          )}
        </Field>
        <TitleAndText title={p?.title} description={p?.description} />
        <div className="grid gap-4 sm:grid-cols-3">
          <PriceFields price={p?.price} currency={p?.currency} />
          {purpose === 'rent' && (
            <Field label={t('form.period')}>
              {(props) => (
                <select {...props} name="rent_period" defaultValue={p?.rent_period ?? 'month'} className="input">
                  {RENT_PERIODS.map((v) => <option key={v} value={v}>{t(`period.${v}`)}</option>)}
                </select>
              )}
            </Field>
          )}
        </div>
      </Section>

      <Section title={t('form.details')}>
        <div className="grid gap-4 sm:grid-cols-3">
          {!isLand && (['bedrooms', 'bathrooms'] as const).map((field) => (
            <Field key={field} label={t(`form.${field}`)} optional>
              {(props) => <input {...props} name={field} type="number" min={0} max={100} step={1} inputMode="numeric" dir="ltr" defaultValue={p?.[field] ?? undefined} className="input" />}
            </Field>
          ))}
          <Field label={t('form.area')} optional>
            {(props) => <input {...props} name="area_m2" type="number" min={1} max={99999999} step="any" inputMode="decimal" dir="ltr" defaultValue={p?.area_m2 ?? undefined} className="input" />}
          </Field>
        </div>
        <fieldset>
          <legend className="mb-2 font-medium">{t('listing.amenities')}</legend>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
            {!isLand && (
              <label className="flex items-center gap-2"><input type="checkbox" name="furnished" defaultChecked={p?.furnished} className="size-5 accent-sea" />{t('listing.furnished')}</label>
            )}
            {AMENITIES.map((a) => (
              <label key={a} className="flex items-center gap-2">
                <input type="checkbox" name="amenities" value={a} defaultChecked={p?.amenities.includes(a)} className="size-5 accent-sea" />{t(`amenity.${a}`)}
              </label>
            ))}
          </div>
        </fieldset>
      </Section>

      <Section title={t('listing.location')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <RegionField value={region} onChange={setRegion} />
          <Field label={t('form.neighborhood')} optional>
            {(props) => <input {...props} name="neighborhood" maxLength={120} dir="auto" defaultValue={p?.neighborhood ?? ''} className="input" />}
          </Field>
        </div>
        <Field label={t('account.address')} optional>
          {(props) => <input {...props} name="address" maxLength={300} dir="auto" defaultValue={p?.address ?? ''} className="input" />}
        </Field>
        <div>
          <p className="font-medium">{t('form.pin')}</p>
          <p className="mb-2 text-sm text-muted">{t('form.pinHint')}</p>
          <LocationPicker value={place} onChange={(at) => { setPlace(at); setPinMissing(false) }} label={t('form.pin')}
            focus={regions.find((r) => r.id === region)} />
          {pinMissing && <p role="alert" className="mt-1 text-ember">{t('form.pinRequired')}</p>}
        </div>
      </Section>

      <Section title={t('form.photos')}><PhotoEditor photos={state.photos} onChange={state.setPhotos} /></Section>

      <Section title={t('form.contactPhone')}>
        <Field label={t('auth.phone')} hint={t('form.contactPhoneHint')} optional>
          {(props) => <input {...props} name="contact_phone" type="tel" dir="ltr" pattern={PHONE_PATTERN} title={t('error.phone')}
            defaultValue={(p ? p.contact_phone : phone) ?? ''} className="input" />}
        </Field>
        {agency && !agency.is_suspended && (
          <Choice label={t('form.publishAs')} name="publish-as" value={asAgency} onChange={setAsAgency}
            options={[{ value: 'agency', label: agency.name }, { value: 'me', label: t('form.asMyself') }]} />
        )}
      </Section>
      <SaveBar state={state} suspended={p?.status === 'suspended'} />
    </form>
  )
}

function ServiceEditor({ s, provider }: { s: Service | null; provider: Provider }) {
  const { t, name } = useI18n()
  const { data: categories = [] } = useCategories()
  const { data: regions = [] } = useRegions()
  const state = useListingSave('services', s)
  const [priceType, setPriceType] = useState<PriceType>(s?.price_type ?? 'fixed')
  const [region, setRegion] = useState(s?.region_id ?? provider.region_id)
  const start = s ?? provider
  const [place, setPlace] = useState<LatLng | null>(start.lat !== null && start.lng !== null ? { lat: start.lat, lng: start.lng } : null)

  const submit = (e: FormEvent<HTMLFormElement>) => {
    const form = formData(e)
    state.save.mutate({
      ...(s ? {} : { provider_id: provider.id }),
      category_id: form.get('category_id'), title: text(form, 'title'), description: text(form, 'description'),
      price_type: priceType, price: priceType === 'quote' ? null : Number(form.get('price')),
      ...(priceType === 'quote' ? {} : { currency: form.get('currency') }),
      region_id: region, address: textOrNull(form, 'address'), lat: place?.lat ?? null, lng: place?.lng ?? null,
      status: form.get('status'),
    })
  }

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-8">
      <Section title={t('form.basics')}>
        <Field label={t('filter.category')}>
          {(props) => (
            <select {...props} key={categories.length} name="category_id" required defaultValue={s?.category_id ?? ''} className="input">
              <option value="" disabled />
              {categories.map((c) => <option key={c.id} value={c.id}>{name(c)}</option>)}
            </select>
          )}
        </Field>
        <TitleAndText title={s?.title} description={s?.description} />
        <Choice label={t('form.priceType')} name="price-type" value={priceType} onChange={setPriceType}
          options={PRICE_TYPES.map((v) => ({ value: v, label: t(`priceType.${v}`) }))} />
        {priceType !== 'quote' && <div className="grid gap-4 sm:grid-cols-2"><PriceFields price={s?.price} currency={s?.currency} /></div>}
      </Section>
      <Section title={t('listing.location')}>
        <RegionField value={region} onChange={setRegion} />
        <Field label={t('account.address')} optional>
          {(props) => <input {...props} name="address" maxLength={300} dir="auto" defaultValue={(s ? s.address : provider.address) ?? ''} className="input" />}
        </Field>
        <div>
          <p className="font-medium">{t('form.pin')} <span className="font-normal text-muted">({t('common.optional')})</span></p>
          <p className="mb-2 text-sm text-muted">{t('form.pinHint')}</p>
          <LocationPicker value={place} onChange={setPlace} label={t('form.pin')} focus={regions.find((r) => r.id === region)} clearable />
        </div>
      </Section>
      <Section title={t('form.photos')}><PhotoEditor photos={state.photos} onChange={state.setPhotos} /></Section>
      <SaveBar state={state} suspended={s?.status === 'suspended'} />
    </form>
  )
}

export function PropertyForm() {
  const { t } = useI18n()
  const { id } = useParams()
  const userId = useUserId()
  const providers = useMyProviders()
  const details = useProfileDetails()
  // staleTime keeps a background refetch from resetting a half-filled form.
  const query = useQuery({ queryKey: ['properties', 'edit', id], queryFn: () => getProperty(id!), enabled: Boolean(id), staleTime: Infinity, gcTime: 0 })
  const title = t(id ? 'form.editProperty' : 'form.newProperty')
  useTitle(title)
  return (
    <>
      <h1 className="mb-6 text-2xl">{title}</h1>
      <Loaded query={providers}>
        {(mine) => (
          <Loaded query={details}>
            {({ phone }) => {
              const agency = mine.find((p) => p.kind === 'agency')
              if (!id) return <PropertyEditor key="new" p={null} agency={agency} phone={phone} />
              return (
                <Loaded query={query}>
                  {(p) => (p?.owner_id === userId ? <PropertyEditor key={p.id} p={p} agency={agency} phone={phone} /> : <NotFound />)}
                </Loaded>
              )
            }}
          </Loaded>
        )}
      </Loaded>
    </>
  )
}

export function ServiceForm() {
  const { t } = useI18n()
  const { id } = useParams()
  const providers = useMyProviders()
  const query = useQuery({ queryKey: ['services', 'edit', id], queryFn: () => getService(id!), enabled: Boolean(id), staleTime: Infinity, gcTime: 0 })
  const title = t(id ? 'form.editService' : 'form.newService')
  useTitle(title)
  return (
    <>
      <h1 className="mb-6 text-2xl">{title}</h1>
      <Loaded query={providers}>
        {(mine) => {
          const provider = mine.find((p) => p.kind === 'service_provider')
          if (!provider) {
            return <Empty title={t('business.needFirst')}><Link to="/account/business" className="btn btn-primary">{t('business.setup')}</Link></Empty>
          }
          if (provider.is_suspended) return <Notice tone="error">{t('business.suspended')}</Notice>
          if (!id) return <ServiceEditor key="new" s={null} provider={provider} />
          return (
            <Loaded query={query}>
              {(s) => (s?.provider_id === provider.id ? <ServiceEditor key={s.id} s={s} provider={provider} /> : <NotFound />)}
            </Loaded>
          )
        }}
      </Loaded>
    </>
  )
}
