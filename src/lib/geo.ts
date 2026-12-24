import type { LatLng } from './types'

export const DJIBOUTI: LatLng = { lat: 11.65, lng: 42.85 }

export function distanceKm(a: LatLng, b: LatLng) {
  const rad = (degrees: number) => (degrees * Math.PI) / 180
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Rejects with the string key that explains the failure. */
export function locateUser(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject('map.geoFailed')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: +coords.latitude.toFixed(6), lng: +coords.longitude.toFixed(6) }),
      (error) => reject(error.code === error.PERMISSION_DENIED ? 'map.geoDenied' : 'map.geoFailed'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 })
  })
}

export const directionsUrl = (p: LatLng) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`
