import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Send } from 'lucide-react'
import { useEffect, useRef, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { Avatar, Empty, ErrorNotice, Loaded } from '../../components/ui'
import { getConversations, getMessages, markRead, sendMessage } from '../../lib/api'
import { useI18n, useTitle } from '../../lib/i18n'
import { useUnread, useUserId } from '../../lib/session'
import type { Conversation } from '../../lib/types'

export default function Messages() {
  const { t, dateTime } = useI18n()
  const { id } = useParams()
  const userId = useUserId()
  const { data: unread = [] } = useUnread()
  const query = useQuery({ queryKey: ['conversations', userId], queryFn: getConversations })
  const other = (c: Conversation) => (c.initiator_id === userId ? c.recipient : c.initiator)
  useTitle(t('account.messages'))
  return (
    <>
      <h1 className="mb-5 text-2xl">{t('account.messages')}</h1>
      <Loaded query={query}>
        {(conversations) => {
          if (!conversations.length) return <Empty title={t('message.none')} hint={t('message.noneHint')} />
          const current = conversations.find((c) => c.id === id)
          return (
            <div className="panel grid grid-cols-1 overflow-hidden md:h-[70dvh] md:min-h-96 md:grid-cols-[18rem_minmax(0,1fr)]">
              <ul className={`divide-y divide-line overflow-y-auto border-line md:border-e ${current ? 'max-md:hidden' : ''}`}>
                {conversations.map((c) => (
                  <li key={c.id}>
                    <Link to={`/account/messages/${c.id}`} aria-current={c.id === id ? 'page' : undefined}
                      className="flex gap-3 p-4 hover:bg-salt aria-[current]:bg-sea-soft">
                      <Avatar name={other(c)?.full_name ?? ''} path={other(c)?.avatar_path ?? null} size="size-10" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 font-medium">
                          <span dir="auto" className="truncate">{other(c)?.full_name}</span>
                          {unread.includes(c.id) && <span role="img" aria-label={t('message.unread')} className="size-2.5 shrink-0 rounded-full bg-ember" />}
                        </span>
                        <span dir="auto" className="block truncate text-sm">{c.subject}</span>
                        <span dir="auto" className="block truncate text-sm text-muted">{c.last_message ?? dateTime(c.last_message_at)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {current
                ? <Thread key={current.id} c={current} name={other(current)?.full_name ?? ''} />
                : <p className="hidden place-items-center text-muted md:grid">{t('message.choose')}</p>}
            </div>
          )
        }}
      </Loaded>
    </>
  )
}

function Thread({ c, name }: { c: Conversation; name: string }) {
  const { t, dir, dateTime } = useI18n()
  const userId = useUserId()
  const queryClient = useQueryClient()
  const endRef = useRef<HTMLDivElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const query = useQuery({ queryKey: ['messages', c.id], queryFn: () => getMessages(c.id) })
  const messages = query.data
  const hasUnread = Boolean(messages?.some((m) => m.sender_id !== userId && !m.read_at))

  useEffect(() => {
    if (!hasUnread) return
    markRead(c.id).then(
      () => Promise.all([['unread'], ['messages', c.id]].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
      // Still unread, so the next visit or message tries again.
      () => {})
  }, [hasUnread, c.id, queryClient])
  // Braces matter: newer browsers return a promise here, and React would call it as a cleanup function.
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest' }) }, [messages?.length])

  const send = useMutation({
    mutationFn: (body: string) => sendMessage(c.id, body),
    onSuccess: () => {
      formRef.current?.reset()
      return Promise.all(['messages', 'conversations'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
    },
  })
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const body = String(new FormData(e.currentTarget).get('body')).trim()
    if (body) send.mutate(body)
  }
  const listing = c.property_id ? `/properties/${c.property_id}` : c.service_id ? `/services/${c.service_id}` : c.provider_id ? `/providers/${c.provider_id}` : null
  const Back = dir === 'rtl' ? ArrowRight : ArrowLeft

  return (
    <div className="flex min-h-0 min-w-0 flex-col max-md:h-[72dvh]">
      <header className="flex items-center gap-2 border-b border-line p-3">
        <Link to="/account/messages" aria-label={t('message.back')} className="btn btn-quiet btn-small md:hidden"><Back /></Link>
        <div className="min-w-0">
          <h2 dir="auto" className="truncate">{name}</h2>
          {listing ? <Link to={listing} dir="auto" className="link block truncate text-sm">{c.subject}</Link> : <p dir="auto" className="truncate text-sm text-muted">{c.subject}</p>}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto bg-salt p-4" aria-live="polite">
        <Loaded query={query}>
          {(items) => items.length ? (
            <ol className="space-y-3">
              {items.map((m) => {
                const mine = m.sender_id === userId
                return (
                  <li key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <p dir="auto" className={`max-w-[85%] whitespace-pre-line break-words rounded-2xl px-4 py-2 ${mine ? 'bg-sea text-white' : 'bg-white'}`}>{m.body}</p>
                    <time dateTime={m.created_at} className="mt-0.5 px-1 text-xs text-muted">{dateTime(m.created_at)}</time>
                  </li>
                )
              })}
            </ol>
          ) : <p className="py-10 text-center text-muted">{t('message.first')}</p>}
        </Loaded>
        <div ref={endRef} />
      </div>
      <form ref={formRef} onSubmit={submit} className="border-t border-line p-3">
        <ErrorNotice error={send.error} />
        <div className="flex items-end gap-2">
          <textarea name="body" rows={1} required maxLength={4000} dir="auto" aria-label={t('message.write')} placeholder={t('message.write')}
            className="input min-w-0 max-h-40 field-sizing-content resize-none"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                e.currentTarget.form?.requestSubmit()
              }
            }} />
          <button className="btn btn-primary" disabled={send.isPending} aria-label={t('message.send')}><Send className="rtl:-scale-x-100" /></button>
        </div>
      </form>
    </div>
  )
}
