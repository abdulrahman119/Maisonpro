import { useQuery } from '@tanstack/react-query'
import { Grid, PropertyCard, ServiceCard } from '../../components/Cards'
import { Empty, Loaded } from '../../components/ui'
import { getFavorites } from '../../lib/api'
import { useI18n, useTitle } from '../../lib/i18n'
import { useUserId } from '../../lib/session'

export default function Favorites() {
  const { t } = useI18n()
  const userId = useUserId()
  const query = useQuery({ queryKey: ['favorites', userId], queryFn: getFavorites })
  useTitle(t('account.favorites'))
  return (
    <>
      <h1 className="mb-5 text-2xl">{t('account.favorites')}</h1>
      <Loaded query={query}>
        {(all) => {
          // RLS hides listings that were unpublished after being saved.
          const items = all.filter((f) => f.property ?? f.service)
          return items.length
            ? <Grid>{items.map((f) => (f.property ? <PropertyCard key={f.id} p={f.property} /> : <ServiceCard key={f.id} s={f.service!} />))}</Grid>
            : <Empty title={t('account.noFavorites')} hint={t('account.noFavoritesHint')} />
        }}
      </Loaded>
    </>
  )
}
