import { useEffect, useRef } from 'react'
import { ADSENSE_CLIENT, ADSENSE_SLOT, loadAdSense } from '../lib/ads'
import { useI18n } from '../lib/i18n'

/** One responsive ad unit, shown only on public pages and only when ads are configured. */
export function AdSlot() {
  const { t } = useI18n()
  const ref = useRef<HTMLModElement>(null)

  useEffect(() => {
    if (!ADSENSE_CLIENT || !ref.current) return
    loadAdSense()
    try {
      ;(window.adsbygoogle = window.adsbygoogle || []).push({})
    } catch {
      // Blocked by the visitor's browser or not yet filled: leave the space empty.
    }
  }, [])

  if (!ADSENSE_CLIENT) return null
  return (
    <aside aria-label={t('ads.label')} className="page my-12">
      <p className="mb-2 text-center text-xs opacity-70">{t('ads.label')}</p>
      <ins ref={ref} className="adsbygoogle block" style={{ display: 'block' }}
        data-ad-client={ADSENSE_CLIENT} data-ad-slot={ADSENSE_SLOT || undefined}
        data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  )
}
