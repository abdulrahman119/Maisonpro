import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { sortedMedia } from '../../components/Cards'
import { Dialog, Empty, ErrorNotice, Loaded, Notice, StatusBadge } from '../../components/ui'
import { deleteListing, getMyProperties, getMyProviders, getMyServices, publicUrl, setListingStatus, type ListingTable } from '../../lib/api'
import { useI18n, useTitle } from '../../lib/i18n'
import { useUserId } from '../../lib/session'
import type { ListingStatus, Media } from '../../lib/types'

export function useMyProviders() {
  const userId = useUserId()
  return useQuery({ queryKey: ['providers', 'mine', userId], queryFn: () => getMyProviders(userId) })
}

function Row({ table, item, price }: {
  table: ListingTable; item: { id: string; title: string; status: ListingStatus; media: Media[] }; price: string
}) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const refresh = () => Promise.all([table, 'region-counts'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
  const change = useMutation({ mutationFn: (status: ListingStatus) => setListingStatus(table, item.id, status), onSuccess: refresh })
  const remove = useMutation({ mutationFn: () => deleteListing(table, item.id), onSuccess: refresh })
  const cover = sortedMedia(item.media)[0]
  const base = `/account/${table}/${item.id}`
  return (
    <li className="panel flex flex-wrap items-center gap-4 p-4">
      <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-salt">
        {cover && <img src={publicUrl('listing-images', cover.storage_path)} alt="" loading="lazy" className="size-full object-cover" />}
      </div>
      <div className="min-w-48 flex-1">
        <h3><Link to={`/${table}/${item.id}`} dir="auto" className="hover:text-sea">{item.title}</Link></h3>
        <p className="text-muted">{price}</p>
        <StatusBadge status={item.status} label={t(`status.${item.status}`)} />
      </div>
      <div className="flex flex-wrap gap-1">
        <Link to={base} className="btn btn-quiet btn-small">{t('common.edit')}</Link>
        {(item.status === 'draft' || item.status === 'closed') && (
          <button type="button" className="btn btn-quiet btn-small" disabled={change.isPending} onClick={() => change.mutate('published')}>{t('account.publish')}</button>
        )}
        {item.status === 'published' && (
          <button type="button" className="btn btn-quiet btn-small" disabled={change.isPending} onClick={() => change.mutate('closed')}>{t('account.closeListing')}</button>
        )}
        <button type="button" className="btn btn-danger btn-small" onClick={() => setConfirming(true)}>{t('common.delete')}</button>
      </div>
      {item.status === 'pending_review' && <p className="w-full text-sm text-muted">{t('account.reviewNote')}</p>}
      {change.error && <div className="w-full"><ErrorNotice error={change.error} /></div>}
      {confirming && (
        <Dialog title={t('common.delete')} onClose={() => setConfirming(false)}>
          <p>{t('account.confirmDelete', { title: item.title })}</p>
          <div className="my-4"><ErrorNotice error={remove.error} /></div>
          <div className="flex gap-3">
            <button type="button" className="btn bg-ember text-white" disabled={remove.isPending} onClick={() => remove.mutate()}>{t('common.delete')}</button>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirming(false)}>{t('common.cancel')}</button>
          </div>
        </Dialog>
      )}
    </li>
  )
}

const Block = ({ title, action, children }: { title: string; action: ReactNode; children: ReactNode }) => (
  <section className="mb-10">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl">{title}</h2>{action}</div>
    {children}
  </section>
)

export default function Listings() {
  const { t, price, servicePrice } = useI18n()
  const userId = useUserId()
  // Set by the form after a save, so the owner knows where the new item went.
  const submitted = useLocation().state as { submitted?: ListingTable; pending?: boolean } | null
  const properties = useQuery({ queryKey: ['properties', 'mine', userId], queryFn: () => getMyProperties(userId) })
  const { data: providers } = useMyProviders()
  const business = providers?.find((p) => p.kind === 'service_provider')
  const services = useQuery({
    queryKey: ['services', 'mine', business?.id], queryFn: () => getMyServices(business!.id), enabled: Boolean(business),
  })
  useTitle(t('account.listings'))
  return (
    <>
      <h1 className="mb-6 text-2xl">{t('account.listings')}</h1>
      {submitted?.pending && (
        <Notice tone="success">
          <strong>{t('account.submittedTitle')}</strong>
          <br />{t(submitted.submitted === 'services' ? 'account.submittedService' : 'account.submittedProperty')}
        </Notice>
      )}
      <Block title={t('provider.properties')} action={<Link to="/account/properties/new" className="btn btn-primary"><Plus />{t('account.addProperty')}</Link>}>
        <Loaded query={properties}>
          {(items) => items.length
            ? <ul className="space-y-3">{items.map((p) => <Row key={p.id} table="properties" item={p} price={price(p)} />)}</ul>
            : <Empty title={t('account.noProperties')} />}
        </Loaded>
      </Block>
      <Block title={t('provider.services')} action={<Link to="/account/services/new" className="btn btn-secondary"><Plus />{t('account.addService')}</Link>}>
        {business ? (
          <Loaded query={services}>
            {(items) => items.length
              ? <ul className="space-y-3">{items.map((s) => <Row key={s.id} table="services" item={s} price={servicePrice(s)} />)}</ul>
              : <Empty title={t('account.noServices')} />}
          </Loaded>
        ) : <Empty title={t('account.noServices')} hint={t('business.needFirst')} />}
      </Block>
    </>
  )
}
