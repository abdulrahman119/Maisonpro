import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, FileUp, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AvatarField } from '../../components/AvatarField'
import { PHONE_PATTERN } from '../../components/Detail'
import { LocationPicker } from '../../components/Map'
import { Choice, ErrorNotice, Field, Loaded, Notice, Spinner, Verified } from '../../components/ui'
import { addDocument, getDocuments, getDocumentUrl, removeDocument, saveProvider, setAccountType } from '../../lib/api'
import { useI18n, useTitle } from '../../lib/i18n'
import { useProfileDetails, useRegions, useSession, useUserId } from '../../lib/session'
import type { LatLng, Provider, ProviderDocument, ProviderKind, Role } from '../../lib/types'
import { useMyProviders } from './Listings'

const MAX_DOCUMENT = 10 * 1024 * 1024

export default function Business() {
  const { t } = useI18n()
  const { profile } = useSession()
  const providers = useMyProviders()
  useTitle(t('account.business'))
  if (!profile) return <Spinner />
  return (
    <>
      <h1 className="mb-6 text-2xl">{t('account.business')}</h1>
      <Loaded query={providers}>
        {(mine) => {
          const missing: ProviderKind | null = profile.role === 'provider' && !mine.some((p) => p.kind === 'service_provider') ? 'service_provider'
            : profile.role === 'agency' && !mine.some((p) => p.kind === 'agency') ? 'agency' : null
          return (
            <div className="max-w-3xl space-y-12">
              {mine.map((p) => <BusinessEditor key={p.id} p={p} kind={p.kind} />)}
              {missing && <BusinessEditor key={missing} p={null} kind={missing} />}
              {!mine.length && !missing && <Notice>{t('business.needType')}</Notice>}
              {profile.role !== 'admin' && <AccountType role={profile.role} />}
            </div>
          )
        }}
      </Loaded>
    </>
  )
}

function AccountType({ role }: { role: Role }) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [type, setType] = useState(role)
  const save = useMutation({
    mutationFn: () => setAccountType(type), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['profile'] }),
  })
  return (
    <section className="space-y-4 border-t border-line pt-6">
      <h2 className="text-xl">{t('account.typeChange')}</h2>
      <Choice label={t('auth.accountType')} name="account-type" value={type} onChange={setType} options={[
        { value: 'customer', label: t('auth.customer'), hint: t('auth.customerHint') },
        { value: 'provider', label: t('provider.service_provider'), hint: t('auth.providerHint') },
        { value: 'agency', label: t('provider.agency'), hint: t('auth.agencyHint') },
      ]} />
      <ErrorNotice error={save.error} />
      <button type="button" className="btn btn-secondary" disabled={save.isPending || type === role} onClick={() => save.mutate()}>{t('common.save')}</button>
    </section>
  )
}

function BusinessEditor({ p, kind }: { p: Provider | null; kind: ProviderKind }) {
  const { t, name } = useI18n()
  const queryClient = useQueryClient()
  const { data: regions = [] } = useRegions()
  const { data: details } = useProfileDetails()
  const [region, setRegion] = useState(p?.region_id ?? 'djibouti')
  const [place, setPlace] = useState<LatLng | null>(p?.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null)
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['providers'] })
  const save = useMutation({
    mutationFn: (form: FormData) => {
      const text = (key: string) => String(form.get(key)).trim()
      return saveProvider(p?.id ?? null, kind, {
        name: text('name'), description: text('description'), phone: text('phone') || null, whatsapp: text('whatsapp') || null,
        email: text('email') || null, address: text('address') || null, region_id: region, lat: place?.lat ?? null, lng: place?.lng ?? null,
      })
    },
    onSuccess: refresh,
  })
  if (p?.is_suspended) return <Notice tone="error">{t('business.suspended')}</Notice>

  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)) }
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl">{t(`provider.${kind}`)}</h2>
        {p?.is_verified && <Verified />}
        {p && <Link to={`/providers/${p.id}`} className="link ms-auto">{t('business.publicPage')}</Link>}
      </div>
      {p && <AvatarField label={t('business.logo')} name={p.name} path={p.logo_path}
        save={async (path) => { await saveProvider(p.id, kind, { logo_path: path }); await refresh() }} />}
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('business.name')}>
          {(props) => <input {...props} name="name" required minLength={2} maxLength={120} dir="auto" defaultValue={p?.name} className="input" />}
        </Field>
        <Field label={t('business.description')} optional>
          {(props) => <textarea {...props} name="description" rows={4} maxLength={3000} dir="auto" defaultValue={p?.description} className="input" />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('form.contactPhone')} hint={t('form.contactPhoneHint')} optional>
            {(props) => <input {...props} key={details?.phone} name="phone" type="tel" dir="ltr" pattern={PHONE_PATTERN} title={t('error.phone')}
              defaultValue={(p ? p.phone : details?.phone) ?? ''} className="input" />}
          </Field>
          <Field label={t('business.whatsapp')} optional>
            {(props) => <input {...props} name="whatsapp" type="tel" dir="ltr" pattern={PHONE_PATTERN} title={t('error.phone')} defaultValue={p?.whatsapp ?? ''} className="input" />}
          </Field>
          <Field label={t('auth.email')} optional>
            {(props) => <input {...props} name="email" type="email" dir="ltr" maxLength={254} defaultValue={p?.email ?? ''} className="input" />}
          </Field>
          <Field label={t('filter.region')}>
            {(props) => (
              <select {...props} required value={region} onChange={(e) => setRegion(e.target.value)} className="input">
                {regions.map((r) => <option key={r.id} value={r.id}>{name(r)}</option>)}
              </select>
            )}
          </Field>
        </div>
        <Field label={t('account.address')} optional>
          {(props) => <input {...props} name="address" maxLength={300} dir="auto" defaultValue={p?.address ?? ''} className="input" />}
        </Field>
        <div>
          <p className="font-medium">{t('form.pin')} <span className="font-normal text-muted">({t('common.optional')})</span></p>
          <p className="mb-2 text-sm text-muted">{t('form.pinHint')}</p>
          <LocationPicker value={place} onChange={setPlace} label={t('form.pin')} focus={regions.find((r) => r.id === region)} clearable />
        </div>
        <ErrorNotice error={save.error} />
        {save.isSuccess && <Notice tone="success">{t('common.saved')}</Notice>}
        <button className="btn btn-primary" disabled={save.isPending}>{t('common.save')}</button>
      </form>
      {p && <Documents providerId={p.id} />}
    </section>
  )
}

function Documents({ providerId }: { providerId: string }) {
  const { t } = useI18n()
  const userId = useUserId()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['documents', providerId], queryFn: () => getDocuments(providerId) })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['documents', providerId] })
  const add = useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_DOCUMENT) throw { statusCode: 413 }
      await addDocument(providerId, userId, file)
    },
    onSuccess: refresh,
  })
  const remove = useMutation({ mutationFn: removeDocument, onSuccess: refresh })
  return (
    <div>
      <h3>{t('business.documents')}</h3>
      <p className="mb-3 text-muted">{t('business.documentsHint')}</p>
      <Loaded query={query}>
        {(documents) => (
          <ul className="space-y-2">
            {documents.map((d) => (
              <li key={d.id} className="flex items-center gap-2 rounded-lg bg-salt px-3 py-2">
                <DocumentLink document={d} />
                <button type="button" aria-label={`${t('common.delete')} ${d.file_name}`} className="btn btn-danger btn-small ms-auto" disabled={remove.isPending} onClick={() => remove.mutate(d)}><Trash2 /></button>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
      <div className="mt-3 space-y-3">
        <label className={`btn btn-secondary has-focus-visible:outline-3 ${add.isPending ? 'opacity-55' : ''}`}>
          <FileUp />{add.isPending ? t('common.loading') : t('business.addDocument')}
          <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" disabled={add.isPending}
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) add.mutate(file) }} />
        </label>
        <ErrorNotice error={add.error ?? remove.error} />
      </div>
    </div>
  )
}

/** Opens a private file through a link that expires after five minutes. */
export function DocumentLink({ document: file }: { document: ProviderDocument }) {
  const open = useMutation({
    mutationFn: async (tab: Window | null) => {
      try {
        const url = await getDocumentUrl(file)
        if (tab) tab.location.href = url
        else window.location.href = url
      } catch (error) {
        tab?.close()
        throw error
      }
    },
  })
  return (
    <span className="min-w-0">
      {/* The tab opens during the click, because browsers block one opened after the request. */}
      <button type="button" className="link inline-flex max-w-full items-center gap-2" disabled={open.isPending} onClick={() => open.mutate(window.open('', '_blank'))}>
        <FileText className="size-4 shrink-0" aria-hidden /><span dir="auto" className="truncate">{file.file_name}</span>
      </button>
      <ErrorNotice error={open.error} />
    </span>
  )
}
