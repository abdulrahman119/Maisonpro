import { Component, Suspense, type ReactNode } from 'react'
import { Outlet, useLocation } from 'react-router'
import { useI18n } from '../lib/i18n'
import { Empty, Spinner } from './ui'

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/**
 * The current page, with a message in its place when it crashes or when a new deployment removed
 * the files of an open tab. `depth` is the part of the path whose change means a different page.
 */
export function PageOutlet({ depth }: { depth: number }) {
  const { t } = useI18n()
  const { pathname } = useLocation()
  return (
    <Boundary key={pathname.split('/')[depth]} fallback={
      <div className="page py-16">
        <Empty title={t('error.load')} hint={t('error.generic')}>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>{t('common.retry')}</button>
        </Empty>
      </div>
    }><Suspense fallback={<Spinner />}><Outlet /></Suspense></Boundary>
  )
}
