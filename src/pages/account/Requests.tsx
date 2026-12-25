import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MapPin, MessageCircle, Phone, Star } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Dialog, Empty, ErrorNotice, Field, Loaded, StatusBadge } from '../../components/ui'
import { addReview, getRequests, setRequestStatus, startConversation } from '../../lib/api'
import { useI18n, useTitle } from '../../lib/i18n'
import { useUserId } from '../../lib/session'
import { PROPERTY_CATEGORIES, SERVICE_CATEGORIES, type CategoryKey, type Request, type RequestStatus } from '../../lib/types'

export default function Requests() {
  const { t, number } = useI18n()
  const userId = useUserId()
  const [params, setParams] = useSearchParams()
  const query = useQuery({ queryKey: ['requests', userId], queryFn: () => getRequests(userId) })
  useTitle(t('account.requests'))
  return (
    <>
      <h1 className="mb-5 text-2xl">{t('account.requests')}</h1>
      <Loaded query={query}>
        {(all) => {
          const received = all.filter((r) => r.recipient_id === userId)
          const mine = all.filter((r) => r.requester_id === userId)
          // Without an explicit choice, open the side that has something in it.
          const tab = params.get('tab') ?? (received.length || !mine.length ? 'received' : 'mine')
          const shown = tab === 'mine' ? mine : received
          return (
            <>
              <div className="mb-5 flex gap-2">
                {([['received', received], ['mine', mine]] as const).map(([key, list]) => (
                  <button key={key} type="button" aria-pressed={tab === key} onClick={() => setParams({ tab: key }, { replace: true })}
                    className="btn btn-secondary aria-pressed:border-sea aria-pressed:bg-sea-soft aria-pressed:text-sea-deep">
                    {t(`request.${key}`)} ({number(list.length)})
                  </button>
                ))}
              </div>
              {shown.length
                ? <ul className="space-y-4">{shown.map((r) => <RequestItem key={r.id} r={r} incoming={tab !== 'mine'} />)}</ul>
                : <Empty title={t('request.none')} hint={t(tab === 'mine' ? 'request.noneSent' : 'request.noneReceived')} />}
            </>
          )
        }}
      </Loaded>
    </>
  )
}

function RequestItem({ r, incoming }: { r: Request; incoming: boolean }) {
  const { t, dateTime } = useI18n()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [reviewing, setReviewing] = useState(false)
  const change = useMutation({
    mutationFn: (status: RequestStatus) => setRequestStatus(r.id, status),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['requests'] }),
  })
  const chat = useMutation({
    mutationFn: () => startConversation('request', r.id), onSuccess: (id) => navigate(`/account/messages/${id}`),
  })
  const other = incoming ? r.requester : r.recipient
  const listing = r.property_id ? `/properties/${r.property_id}` : r.service_id ? `/services/${r.service_id}` : null
  const action = (status: RequestStatus, label: string, style = 'btn-secondary') => (
    <button type="button" className={`btn btn-small ${style}`} disabled={change.isPending} onClick={() => change.mutate(status)}>{label}</button>
  )
  return (
    <li className="panel space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg">{listing ? <Link to={listing} dir="auto" className="hover:text-sea">{r.subject}</Link> : <span dir="auto">{r.subject}</span>}</h2>
          <p className="text-muted">
            {t(`request.${r.kind}`)} · {t(incoming ? 'request.from' : 'request.to', { name: other?.full_name ?? '' })} · {dateTime(r.created_at)}
          </p>
        </div>
        <StatusBadge status={r.status} label={t(`request.${r.status}`)} />
      </div>
      {r.message && <p dir="auto" className="whitespace-pre-line">{r.message}</p>}
      <ul className="flex flex-wrap gap-x-6 gap-y-1">
        {r.preferred_at && <li>{t('request.when')}: <strong className="font-medium">{dateTime(r.preferred_at)}</strong></li>}
        {incoming && <li><a href={`tel:${r.contact_phone.replace(/[^\d+]/g, '')}`} className="link inline-flex items-center gap-1"><Phone className="size-4" aria-hidden /><bdi dir="ltr">{r.contact_phone}</bdi></a></li>}
        {r.address && <li dir="auto">{r.address}</li>}
        {r.lat !== null && (
          <li><a className="link inline-flex items-center gap-1" target="_blank" rel="noreferrer"
            href={`https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=17/${r.lat}/${r.lng}`}><MapPin className="size-4" aria-hidden />{t('request.showOnMap')}</a></li>
        )}
      </ul>
      <ErrorNotice error={change.error ?? chat.error} />
      <div className="flex flex-wrap gap-2">
        {incoming && r.status === 'pending' && <>{action('accepted', t('request.accept'), 'btn-primary')}{action('declined', t('request.decline'), 'btn-danger')}</>}
        {r.status === 'accepted' && action('completed', t('request.complete'), 'btn-primary')}
        {!incoming && (r.status === 'pending' || r.status === 'accepted') && action('cancelled', t('request.cancel'), 'btn-danger')}
        {!incoming && r.status === 'completed' && (r.review
          ? <span className="badge bg-sun-soft"><Star className="size-4 fill-sun text-sun" aria-hidden />{t('review.done')}</span>
          : <button type="button" className="btn btn-primary btn-small" onClick={() => setReviewing(true)}><Star />{t('review.write')}</button>)}
        {listing && <button type="button" className="btn btn-secondary btn-small" disabled={chat.isPending} onClick={() => chat.mutate()}><MessageCircle />{t('request.chat')}</button>}
      </div>
      {reviewing && <ReviewDialog requestId={r.id} title={r.subject} categories={r.property_id ? PROPERTY_CATEGORIES : SERVICE_CATEGORIES} onClose={() => setReviewing(false)} />}
    </li>
  )
}

function ReviewDialog({ requestId, title, categories, onClose }: {
  requestId: string; title: string; categories: CategoryKey[]; onClose: () => void
}) {
  const { t, number } = useI18n()
  const queryClient = useQueryClient()
  const [rating, setRating] = useState(0)
  const [scores, setScores] = useState<Partial<Record<CategoryKey, number>>>({})
  const send = useMutation({
    mutationFn: (comment: string) => addReview(requestId, rating, comment, scores),
    onSuccess: async () => {
      // Ratings appear on listings, providers and requests alike.
      await queryClient.invalidateQueries()
      onClose()
    },
  })
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    send.mutate(String(new FormData(e.currentTarget).get('comment')).trim())
  }
  return (
    <Dialog title={t('review.write')} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p dir="auto" className="text-muted">{title}</p>
        <fieldset>
          <legend className="mb-1 font-medium">{t('review.rating')}</legend>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="relative cursor-pointer rounded-lg p-1 has-focus-visible:outline-3">
                <input type="radio" name="rating" value={n} required checked={rating === n} onChange={() => setRating(n)} className="absolute inset-0 cursor-pointer opacity-0" />
                <span className="sr-only">{t('review.stars', { n: number(n) })}</span>
                <Star aria-hidden className={`size-9 ${n <= rating ? 'fill-sun text-sun' : 'text-muted'}`} />
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-3 rounded-2xl bg-salt/60 p-4">
          <legend className="px-1 font-medium">{t('review.categories')} <span className="font-normal text-muted">({t('common.optional')})</span></legend>
          {categories.map((key) => (
            <div key={key} className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{t(`rating.${key}`)}</span>
              <div className="flex gap-0.5" role="radiogroup" aria-label={t(`rating.${key}`)}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className="relative cursor-pointer rounded p-0.5 has-focus-visible:outline-3">
                    <input type="radio" name={`cat-${key}`} value={n} checked={scores[key] === n}
                      onChange={() => setScores({ ...scores, [key]: n })} className="absolute inset-0 cursor-pointer opacity-0" />
                    <span className="sr-only">{t('review.stars', { n: number(n) })}</span>
                    <Star aria-hidden className={`size-6 ${n <= (scores[key] ?? 0) ? 'fill-sun text-sun' : 'text-muted'}`} />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </fieldset>
        <Field label={t('review.comment')} optional>
          {(props) => <textarea {...props} name="comment" rows={4} maxLength={2000} dir="auto" className="input" />}
        </Field>
        <ErrorNotice error={send.error} />
        <button className="btn btn-primary w-full" disabled={send.isPending}>{t('review.send')}</button>
      </form>
    </Dialog>
  )
}
