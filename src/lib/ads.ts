// Google AdSense settings. Both values are public (the client ID appears in every ad request).
// Ads stay off until VITE_ADSENSE_CLIENT is set, so nothing shows before the account is approved.
export const ADSENSE_CLIENT = (import.meta.env.VITE_ADSENSE_CLIENT ?? '').trim()
export const ADSENSE_SLOT = (import.meta.env.VITE_ADSENSE_SLOT ?? '').trim()

declare global {
  interface Window {
    adsbygoogle?: unknown[]
  }
}

let loaded = false

/** Loads the AdSense script once. Does nothing when ads are off. */
export function loadAdSense() {
  if (loaded || !ADSENSE_CLIENT) return
  loaded = true
  const script = document.createElement('script')
  script.async = true
  script.crossOrigin = 'anonymous'
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADSENSE_CLIENT)}`
  document.head.appendChild(script)
}
