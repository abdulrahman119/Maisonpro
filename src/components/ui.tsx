import type { UseQueryResult } from '@tanstack/react-query'
import { BadgeCheck, Star, X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { publicUrl } from '../lib/api'
import { errorText } from '../lib/errors'
import { useI18n } from '../lib/i18n'

export function Spinner() {
  const { t } = useI18n()
  return (
    <div role="status" className="flex min-h-48 items-center justify-center gap-3 text-muted">
      <span className="size-5 animate-spin rounded-full border-2 border-line border-t-sea" />
      {t('common.loading')}
    </div>
  )
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error' | 'success'; children: ReactNode }) {
  const style = {
    info: 'bg-sun-soft', error: 'bg-ember-soft text-ember', success: 'bg-sea-soft text-sea-deep',
  }[tone]
  return <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg px-4 py-3 ${style}`}>{children}</div>
}

export function ErrorNotice({ error }: { error: unknown }) {
  const { t } = useI18n()
  return error ? <Notice tone="error">{errorText(error, t)}</Notice> : null
}

export function Empty({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-salt px-6 py-12 text-center">
      <p className="text-lg font-medium">{title}</p>
      {hint && <p className="mx-auto mt-1 max-w-md text-muted">{hint}</p>}
      {children && <div className="mt-5 flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  )
}

/** Shows the loading and error states of a query, then its data. */
export function Loaded<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  const { t } = useI18n()
  if (query.data !== undefined) return children(query.data)
  if (!query.isError) return <Spinner />
  return (
    <Empty title={t('error.load')} hint={errorText(query.error, t)}>
      <button type="button" className="btn btn-secondary" onClick={() => query.refetch()}>{t('common.retry')}</button>
    </Empty>
  )
}

export function Field({ label, hint, optional, children, className = '' }: {
  label: string; hint?: string; optional?: boolean; className?: string
  children: (props: { id: string; 'aria-describedby'?: string }) => ReactNode
}) {
  const { t } = useI18n()
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block font-medium">
        {label}{optional && <span className="font-normal text-muted"> ({t('common.optional')})</span>}
      </label>
      {children({ id, 'aria-describedby': hint ? `${id}-hint` : undefined })}
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  )
}

/** A row of mutually exclusive choices, built on radio buttons. */
export function Choice<T extends string>({ label, name, value, options, onChange }: {
  label: string; name: string; value: T; options: { value: T; label: string; hint?: string }[]; onChange: (value: T) => void
}) {
  const detailed = options.some((o) => o.hint)
  return (
    <fieldset>
      <legend className="mb-1 font-medium">{label}</legend>
      <div className={detailed ? 'grid gap-2' : 'flex flex-wrap gap-2'}>
        {options.map((o) => (
          <label key={o.value} className="relative cursor-pointer rounded-lg border border-line px-4 py-2.5 hover:border-sea has-checked:border-sea has-checked:bg-sea-soft has-focus-visible:outline-3 has-focus-visible:outline-sea">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)}
              className="absolute inset-0 cursor-pointer opacity-0" />
            <span className="font-medium">{o.label}</span>
            {o.hint && <span className="block text-sm text-muted">{o.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}
      className="m-auto max-h-[92dvh] w-[min(36rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl p-5 sm:p-7">
      <div className="mb-4 flex items-start justify-between gap-4">
        <h2 className="text-xl">{title}</h2>
        <button type="button" className="btn btn-quiet btn-small -me-2" aria-label={t('common.close')}
          onClick={() => ref.current?.close()}><X /></button>
      </div>
      {children}
    </dialog>
  )
}

export function Rating({ avg, count }: { avg: number; count: number }) {
  const { number, t } = useI18n()
  if (!count) return null
  return (
    <span className="inline-flex items-center gap-1" title={t('review.stars', { n: number(avg) })}>
      <Star className="size-4 fill-sun text-sun" aria-hidden />
      <span className="font-medium">{number(avg)}</span>
      <span className="text-muted">({number(count)})</span>
    </span>
  )
}

export function Verified() {
  const { t } = useI18n()
  return <span className="badge bg-sea-soft text-sea-deep"><BadgeCheck className="size-4" aria-hidden />{t('common.verified')}</span>
}

export function Avatar({ name, path, size = 'size-12' }: { name: string; path: string | null; size?: string }) {
  if (path) return <img src={publicUrl('avatars', path)} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
  return (
    <span aria-hidden className={`${size} grid shrink-0 place-items-center rounded-full bg-sea-soft font-semibold text-sea-deep`}>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

const STATUS_STYLE: Record<string, string> = {
  published: 'bg-sea-soft text-sea-deep', accepted: 'bg-sea-soft text-sea-deep', completed: 'bg-sea-soft text-sea-deep',
  draft: 'bg-salt text-muted', closed: 'bg-salt text-muted', cancelled: 'bg-salt text-muted',
  pending: 'bg-sun-soft text-ink', pending_review: 'bg-sun-soft text-ink', suspended: 'bg-ember-soft text-ember', declined: 'bg-ember-soft text-ember',
}
export const StatusBadge = ({ status, label }: { status: string; label: string }) =>
  <span className={`badge ${STATUS_STYLE[status] ?? 'bg-salt'}`}>{label}</span>
