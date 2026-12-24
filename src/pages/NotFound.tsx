import { Link } from 'react-router'
import { Empty } from '../components/ui'
import { useI18n, useTitle } from '../lib/i18n'

export default function NotFound() {
  const { t } = useI18n()
  useTitle(t('common.notFound'))
  return (
    <div className="page py-16">
      <Empty title={t('common.notFound')} hint={t('common.notFoundHint')}>
        <Link to="/" className="btn btn-primary">{t('common.home')}</Link>
      </Empty>
    </div>
  )
}
