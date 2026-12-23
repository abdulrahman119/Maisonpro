import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { AvatarField } from '../../components/AvatarField'
import { PHONE_PATTERN } from '../../components/Detail'
import { LocationPicker } from '../../components/Map'
import { ErrorNotice, Field, Loaded, Notice, Spinner } from '../../components/ui'
import { updateProfile, updateProfileDetails } from '../../lib/api'
import { useI18n, useTitle } from '../../lib/i18n'
import { useProfileDetails, useRegions, useSession } from '../../lib/session'
import type { LatLng, Profile, ProfileDetails } from '../../lib/types'

export default function ProfilePage() {
  const { t } = useI18n()
  const { profile } = useSession()
  const details = useProfileDetails()
  useTitle(t('account.profile'))
  if (!profile) return <Spinner />
  return (
    <>
      <h1 className="mb-6 text-2xl">{t('account.profile')}</h1>
      <Loaded query={details}>{(d) => <ProfileForm key={profile.id} profile={profile} details={d} />}</Loaded>
    </>
  )
}

function ProfileForm({ profile, details }: { profile: Profile; details: ProfileDetails }) {
  const { t, name } = useI18n()
  const { user } = useSession()
  const queryClient = useQueryClient()
  const { data: regions = [] } = useRegions()
  const [region, setRegion] = useState(details.region_id ?? '')
  const [place, setPlace] = useState<LatLng | null>(details.lat !== null && details.lng !== null ? { lat: details.lat, lng: details.lng } : null)
  const refresh = () => Promise.all(['profile', 'profile-details'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
  const save = useMutation({
    mutationFn: async (form: FormData) => {
      const text = (key: string) => String(form.get(key)).trim()
      await updateProfile(profile.id, { full_name: text('name') })
      await updateProfileDetails(profile.id, {
        phone: text('phone') || null, address: text('address') || null, region_id: region || null, lat: place?.lat ?? null, lng: place?.lng ?? null,
      })
    },
    onSuccess: refresh,
  })
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)) }
  return (
    <div className="max-w-2xl space-y-8">
      <AvatarField label={t('account.photo')} name={profile.full_name} path={profile.avatar_path}
        save={async (path) => { await updateProfile(profile.id, { avatar_path: path }); await refresh() }} />
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('auth.name')}>
          {(props) => <input {...props} name="name" required minLength={2} maxLength={120} dir="auto" autoComplete="name" defaultValue={profile.full_name} className="input" />}
        </Field>
        <Field label={t('auth.email')}>
          {(props) => <input {...props} type="email" dir="ltr" readOnly value={user?.email ?? ''} className="input bg-salt" />}
        </Field>
        <Field label={t('auth.phone')} hint={t('request.phoneHint')} optional>
          {(props) => <input {...props} name="phone" type="tel" dir="ltr" pattern={PHONE_PATTERN} title={t('error.phone')} autoComplete="tel" defaultValue={details.phone ?? ''} className="input" />}
        </Field>
        <Field label={t('filter.region')} optional>
          {(props) => (
            <select {...props} value={region} onChange={(e) => setRegion(e.target.value)} className="input">
              <option value="" />
              {regions.map((r) => <option key={r.id} value={r.id}>{name(r)}</option>)}
            </select>
          )}
        </Field>
        <Field label={t('account.address')} optional>
          {(props) => <input {...props} name="address" maxLength={300} dir="auto" autoComplete="street-address" defaultValue={details.address ?? ''} className="input" />}
        </Field>
        <div>
          <p className="font-medium">{t('account.homeLocation')} <span className="font-normal text-muted">({t('common.optional')})</span></p>
          <p className="mb-2 text-sm text-muted">{t('account.homeLocationHint')}</p>
          <LocationPicker value={place} onChange={setPlace} label={t('account.homeLocation')} focus={regions.find((r) => r.id === region)} clearable />
        </div>
        <ErrorNotice error={save.error} />
        {save.isSuccess && <Notice tone="success">{t('common.saved')}</Notice>}
        <button className="btn btn-primary" disabled={save.isPending}>{t('common.save')}</button>
      </form>
    </div>
  )
}
