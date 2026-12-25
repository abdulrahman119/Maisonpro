import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Flag, ImageOff, MessageCircle, Navigation, Phone, Star, Trash2, type LucideIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { createReport, deleteReview, getReviews, publicUrl, sendRequest, startConversation, type ReportTarget } from '../lib/api'
import { directionsUrl, distanceKm } from '../lib/geo'
import { useI18n } from '../lib/i18n'
import { useLoginGate, useProfileDetails, useSession } from '../lib/session'
import { PROPERTY_CATEGORIES, SERVICE_CATEGORIES, type CategoryKey, type LatLng, type Media, type ReportReason, type Review, type RequestKind } from '../lib/types'
import { sortedMedia } from './Cards'
import { BaseMap, LocationPicker, Pin, YouPin, type PinTone } from './Map'
import { Avatar, Choice, Dialog, Empty, ErrorNotice, Field, Loaded, Notice } from './ui'

export const PHONE_PATTERN = '\\+?[0-9 \\(\\)\\-]{6,20}'

export function Gallery({ media, title }: { media: Media[]; title: string }) {
  const { t, dir, number } = useI18n()
  const [index, setIndex] = useState(0)
  const photos = sortedMedia(media)
  if (!photos.length) {
    return (
      <div className="grid aspect-[16/10] place-items-center content-center gap-2 rounded-3xl bg-salt text-muted">
        <ImageOff className="size-9" aria-hidden />{t('listing.noPhoto')}
      </div>
    )
  }
  const step = (by: number) => setIndex((index + by + photos.length) % photos.length)
  const [Back, Next] = dir === 'rtl' ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight]
  return (
    <div>
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-ink shadow-(--shadow-lift) sm:aspect-[16/10]">
        <img src={publicUrl('listing-images', photos[index].storage_path)} className="size-full object-cover transition-opacity duration-500"
          alt={`${title}. ${t('listing.photo', { n: number(index + 1), total: number(photos.length) })}`} />
        {photos.length > 1 && (
          <>
            <button type="button" aria-label={t('listing.previous')} onClick={() => step(-1)}
              className="btn absolute start-3 top-1/2 size-11 -translate-y-1/2 bg-white p-0"><Back /></button>
            <button type="button" aria-label={t('listing.next')} onClick={() => step(1)}
              className="btn absolute end-3 top-1/2 size-11 -translate-y-1/2 bg-white p-0"><Next /></button>
            <span className="badge absolute bottom-4 end-4 bg-white/90 text-ink shadow-md backdrop-blur">
              {t('listing.photo', { n: number(index + 1), total: number(photos.length) })}
            </span>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <div className="scroll-soft mt-3 flex gap-3 overflow-x-auto p-1">
          {photos.map((photo, i) => (
            <button key={photo.id} type="button" aria-current={i === index} onClick={() => setIndex(i)}
              aria-label={t('listing.photo', { n: number(i + 1), total: number(photos.length) })}
              className="h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 border-transparent opacity-80 transition hover:opacity-100 aria-[current=true]:border-sea aria-[current=true]:opacity-100">
              <img src={publicUrl('listing-images', photo.storage_path)} alt="" loading="lazy" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function FactTiles({ items }: { items: { icon: LucideIcon; label: string; value: string }[] }) {
  if (!items.length) return null
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map(({ icon: Icon, label, value }) => (
        <li key={label} className="rounded-2xl border border-line/80 bg-salt/60 p-4">
          <Icon className="size-5 text-sea" aria-hidden />
          <p className="mt-2 text-lg font-bold leading-tight" dir="auto">{value}</p>
          <p className="text-sm text-muted">{label}</p>
        </li>
      ))}
    </ul>
  )
}

export function LocationSection({ at, address, tone, label }: { at: LatLng; address: string; tone: PinTone; label: string }) {
  const { t, number } = useI18n()
  const { data: details } = useProfileDetails()
  const home = details?.lat != null && details.lng != null ? { lat: details.lat, lng: details.lng } : null
  return (
    <section>
      <h2 className="text-xl">{t('listing.location')}</h2>
      <p dir="auto" className="mt-1 text-muted">{address}</p>
      {home && <p className="text-muted">{t('map.distance', { n: number(Math.round(distanceKm(home, at) * 10) / 10) })}</p>}
      <BaseMap center={at} zoom={15} wheel={false} label={t('listing.location')} className="mt-3 h-80 rounded-xl border border-line">
        <Pin at={at} label={label} tone={tone} />
        {home && <YouPin at={home} />}
      </BaseMap>
      <a href={directionsUrl(at)} target="_blank" rel="noreferrer" className="btn btn-secondary mt-3"><Navigation />{t('map.directions')}</a>
    </section>
  )
}

function whatsappUrl(phone: string) {
  const digits = phone.replace(/\D/g, '').replace(/^00/, '')
  // Local Djibouti numbers have 8 digits, and WhatsApp needs the country code.
  return `https://wa.me/${digits.length === 8 ? `253${digits}` : digits}`
}

export function ContactButtons({ phone, whatsapp, target }: {
  phone?: string | null; whatsapp?: string | null; target: { type: 'property' | 'service' | 'provider'; id: string }
}) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const passGate = useLoginGate()
  const chat = useMutation({
    mutationFn: () => startConversation(target.type, target.id),
    onSuccess: (id) => navigate(`/account/messages/${id}`),
  })
  return (
    <>
      <button type="button" className="btn btn-secondary" disabled={chat.isPending} onClick={() => passGate() && chat.mutate()}>
        <MessageCircle />{t('listing.message')}
      </button>
      {phone && <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="btn btn-secondary"><Phone />{t('listing.call')} <bdi dir="ltr">{phone}</bdi></a>}
      {whatsapp && <a href={whatsappUrl(whatsapp)} target="_blank" rel="noreferrer" className="btn btn-secondary">WhatsApp</a>}
      <ErrorNotice error={chat.error} />
    </>
  )
}

export function ReportButton({ target }: { target: ReportTarget }) {
  const { t } = useI18n()
  const passGate = useLoginGate()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="btn btn-quiet btn-small justify-start" onClick={() => passGate() && setOpen(true)}>
        <Flag />{t('report.button')}
      </button>
      {open && <ReportDialog target={target} onClose={() => setOpen(false)} />}
    </>
  )
}

const REASONS: ReportReason[] = ['fraud', 'wrong_info', 'inappropriate', 'spam', 'other']

function ReportDialog({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const { t } = useI18n()
  const [reason, setReason] = useState<ReportReason>('wrong_info')
  const send = useMutation({
    mutationFn: (details: string) => createReport(target, reason, details),
  })
  const duplicate = (send.error as { code?: string } | null)?.code === '23505'
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    send.mutate(String(new FormData(e.currentTarget).get('details') ?? '').trim())
  }
  return (
    <Dialog title={t('report.title')} onClose={onClose}>
      {send.isSuccess ? (
        <div className="space-y-4">
          <Notice tone="success"><strong>{t('report.sent')}</strong><br />{t('report.sentHint')}</Notice>
          <button type="button" className="btn btn-secondary w-full" onClick={onClose}>{t('common.close')}</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Choice label={t('report.reason')} name="reason" value={reason} onChange={setReason}
            options={REASONS.map((r) => ({ value: r, label: t(`report.${r}`) }))} />
          <Field label={t('report.details')} optional>
            {(props) => <textarea {...props} name="details" rows={3} maxLength={1000} dir="auto" className="input" />}
          </Field>
          {duplicate ? <Notice tone="error">{t('report.already')}</Notice> : <ErrorNotice error={send.error} />}
          <button className="btn btn-primary w-full" disabled={send.isPending}>{t('report.send')}</button>
        </form>
      )}
    </Dialog>
  )
}

export function RequestButton({ target, kinds }: {
  target: { property_id: string } | { service_id: string }; kinds: RequestKind[]
}) {
  const { t } = useI18n()
  const passGate = useLoginGate()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => passGate() && setOpen(true)}>
        {t(kinds[0] === 'service' ? 'listing.requestService' : 'listing.request')}
      </button>
      {open && <RequestDialog target={target} kinds={kinds} onClose={() => setOpen(false)} />}
    </>
  )
}

function RequestDialog({ target, kinds, onClose }: {
  target: { property_id: string } | { service_id: string }; kinds: RequestKind[]; onClose: () => void
}) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const { data: details, isPending } = useProfileDetails()
  const [kind, setKind] = useState(kinds[0])
  const [place, setPlace] = useState<LatLng | null>(null)
  const isService = kinds[0] === 'service'
  const send = useMutation({
    mutationFn: (form: FormData) => {
      const when = String(form.get('when') ?? '')
      return sendRequest({
        ...target, kind,
        contact_phone: String(form.get('phone')).trim(),
        message: String(form.get('message')).trim(),
        preferred_at: when ? new Date(when).toISOString() : null,
        address: String(form.get('address') ?? '').trim() || null,
        lat: place?.lat ?? null, lng: place?.lng ?? null,
      })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['requests'] }),
  })
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); send.mutate(new FormData(e.currentTarget)) }

  if (isPending) return null
  return (
    <Dialog title={t('request.title')} onClose={onClose}>
      {send.isSuccess ? (
        <div className="space-y-4">
          <Notice tone="success"><strong>{t('request.sent')}</strong><br />{t('request.sentHint')}</Notice>
          <Link to="/account/requests?tab=mine" className="btn btn-primary">{t('request.track')}</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {kinds.length > 1 && (
            <Choice label={t('request.kind')} name="kind" value={kind} onChange={setKind}
              options={kinds.map((k) => ({ value: k, label: t(`request.${k}`) }))} />
          )}
          <Field label={t('request.phone')} hint={t('request.phoneHint')}>
            {(props) => <input {...props} name="phone" type="tel" dir="ltr" required pattern={PHONE_PATTERN} title={t('error.phone')}
              defaultValue={details?.phone ?? ''} autoComplete="tel" className="input" />}
          </Field>
          <Field label={t('request.when')} optional>
            {(props) => <input {...props} name="when" type="datetime-local" min={localNow()} className="input" />}
          </Field>
          <Field label={t('request.message')} optional={!isService}>
            {(props) => <textarea {...props} name="message" rows={3} maxLength={2000} required={isService} dir="auto" className="input" />}
          </Field>
          {isService && (
            <>
              <Field label={t('request.address')} optional>
                {(props) => <input {...props} name="address" maxLength={300} dir="auto" defaultValue={details?.address ?? ''}
                  autoComplete="street-address" className="input" />}
              </Field>
              <div>
                <p className="mb-1 font-medium">{t('request.location')} <span className="font-normal text-muted">({t('common.optional')})</span></p>
                <LocationPicker value={place} onChange={setPlace} label={t('request.location')} clearable offerSaved />
              </div>
            </>
          )}
          <ErrorNotice error={send.error} />
          <button className="btn btn-primary w-full" disabled={send.isPending}>{t('request.send')}</button>
        </form>
      )}
    </Dialog>
  )
}

function localNow() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

/** Airbnb-style summary: the overall score, then one bar per category. */
function RatingSummary({ reviews, categories }: { reviews: Review[]; categories: CategoryKey[] }) {
  const { t, number } = useI18n()
  const overall = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
  return (
    <div className="grid gap-6 rounded-2xl bg-salt/70 p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:p-6">
      <div className="text-center sm:ps-2">
        <p className="text-5xl font-bold tracking-tight text-sea-deep" aria-label={t('review.stars', { n: number(Math.round(overall * 10) / 10) })}>
          {number(Math.round(overall * 10) / 10)}
        </p>
        <Stars value={overall} />
        <p className="mt-1 text-sm text-muted">{t('review.count', { c: number(reviews.length) })}</p>
      </div>
      <ul className="grid gap-3">
        {categories.map((key) => {
          const scores = reviews.map((r) => r.category_ratings?.[key]).filter((v): v is number => typeof v === 'number')
          if (!scores.length) return null
          const avg = scores.reduce((a, b) => a + b, 0) / scores.length
          return (
            <li key={key} className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
              <span className="font-medium">{t(`rating.${key}`)}</span>
              <span className="h-2 overflow-hidden rounded-full bg-white" aria-hidden>
                <span className="block h-full rounded-full bg-sun" style={{ width: `${(avg / 5) * 100}%` }} />
              </span>
              <span className="text-end font-semibold">{number(Math.round(avg * 10) / 10)}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Stars({ value }: { value: number }) {
  const { t, number } = useI18n()
  return (
    <span role="img" aria-label={t('review.stars', { n: number(Math.round(value * 10) / 10) })} className="mt-1 flex justify-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden className={`size-4 ${n <= Math.round(value) ? 'fill-sun text-sun' : 'text-line'}`} />
      ))}
    </span>
  )
}

export function Reviews({ target, id }: { target: 'property' | 'service' | 'provider'; id: string }) {
  const { t, date, number } = useI18n()
  const { user, profile } = useSession()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['reviews', target, id], queryFn: () => getReviews(target, id) })
  const remove = useMutation({ mutationFn: deleteReview, onSuccess: () => queryClient.invalidateQueries() })
  const categories = target === 'property' ? PROPERTY_CATEGORIES : SERVICE_CATEGORIES
  return (
    <section>
      <h2 className="mb-4 text-2xl font-bold">{t('common.reviews')}</h2>
      <Loaded query={query}>
        {(reviews) => reviews.length === 0
          ? <Empty title={t('review.none')} hint={t('review.noneHint')} />
          : (
            <div className="space-y-6">
              <RatingSummary reviews={reviews} categories={categories} />
            <ul className="space-y-4">
              {reviews.map((r) => (
                <li key={r.id} className="border-b border-line pb-4">
                  <div className="flex items-center gap-3">
                    <Avatar name={r.author?.full_name ?? ''} path={r.author?.avatar_path ?? null} size="size-10" />
                    <div className="min-w-0 flex-1">
                      <p dir="auto" className="font-medium rtl:text-right">{r.author?.full_name}</p>
                      <p className="flex items-center gap-2 text-sm text-muted">
                        <span role="img" aria-label={t('review.stars', { n: number(r.rating) })} className="inline-flex">
                          {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`size-4 ${n <= r.rating ? 'fill-sun text-sun' : 'text-line'}`} />)}
                        </span>
                        {date(r.created_at)}
                      </p>
                    </div>
                    {(r.author_id === user?.id || profile?.role === 'admin') && (
                      <button type="button" className="btn btn-danger btn-small" aria-label={t('common.delete')} disabled={remove.isPending}
                        onClick={() => remove.mutate(r.id)}><Trash2 /></button>
                    )}
                  </div>
                  {r.comment && <p dir="auto" className="mt-2 whitespace-pre-line">{r.comment}</p>}
                  {Object.keys(r.category_ratings ?? {}).length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-2 text-sm">
                      {(Object.entries(r.category_ratings) as [CategoryKey, number][]).map(([key, value]) => (
                        <li key={key} className="rounded-full bg-salt px-3 py-1">{t(`rating.${key}`)} · {number(value)}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            </div>
          )}
      </Loaded>
      <ErrorNotice error={remove.error} />
    </section>
  )
}
