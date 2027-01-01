import L from 'leaflet'
import { LocateFixed, MapPinHouse, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import type { Area, Near } from '../lib/api'
import { DJIBOUTI, locateUser } from '../lib/geo'
import { useI18n } from '../lib/i18n'
import { useProfileDetails } from '../lib/session'
import type { StringKey } from '../lib/strings'
import type { LatLng } from '../lib/types'

const TILES = import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = import.meta.env.VITE_MAP_ATTRIBUTION
  || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

export type PinTone = 'sale' | 'rent' | 'service' | 'place'

function pinIcon(label: string, tone: PinTone) {
  const span = document.createElement('span')
  span.dir = 'auto'
  span.textContent = label
  return L.divIcon({ className: `map-pin pin-${tone}`, html: span, iconSize: [0, 0], popupAnchor: [0, -32] })
}
const youIcon = L.divIcon({ className: 'map-you', iconSize: [14, 14] })

/** Sets the plain Leaflet credit and keeps the map correct when its container changes size, such as in a dialog or the mobile map tab. */
function Setup() {
  const map = useMap()
  useEffect(() => {
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>')
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  return null
}

export function BaseMap({ center = DJIBOUTI, zoom = 8, className = '', label, wheel = true, children }: {
  center?: LatLng; zoom?: number; className?: string; label: string; wheel?: boolean; children?: ReactNode
}) {
  return (
    <div role="region" aria-label={label} dir="ltr" className={`relative overflow-hidden ${className}`}>
      <MapContainer center={center} zoom={zoom} minZoom={6} scrollWheelZoom={wheel} zoomControl className="size-full">
        <TileLayer url={TILES} attribution={ATTRIBUTION} maxZoom={19} />
        <Setup />
        {children}
      </MapContainer>
    </div>
  )
}

export function Pin({ at, label, tone, title, children }: {
  at: LatLng; label: string; tone: PinTone; title?: string; children?: ReactNode
}) {
  const icon = useMemo(() => pinIcon(label, tone), [label, tone])
  return <Marker position={at} icon={icon} title={title ?? label}>{children && <Popup>{children}</Popup>}</Marker>
}

export function YouPin({ at, km }: { at: LatLng; km?: number }) {
  const { t } = useI18n()
  return (
    <>
      <Marker position={at} icon={youIcon} title={t('map.you')} zIndexOffset={-100} />
      {km && <Circle center={at} radius={km * 1000} pathOptions={{ color: '#2563eb', weight: 1, fillOpacity: 0.05 }} />}
    </>
  )
}

/** Frames the results, unless the visitor is searching the area they already see. */
export function FitTo({ points, near, area }: { points: LatLng[]; near?: Near; area?: Area }) {
  const map = useMap()
  const key = JSON.stringify([near, area, points.map((p) => [p.lat, p.lng])])
  useEffect(() => {
    if (area) return
    if (near) map.fitBounds(L.latLng(near).toBounds(near.km * 2000))
    else if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [50, 50], maxZoom: 15 })
    // `key` stands for the contents of points, near and area.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key])
  return null
}

/** Offers "search this area" after the visitor drags the map. */
export function AreaSearch({ onSearch }: { onSearch: (area: Area) => void }) {
  const { t } = useI18n()
  const [moved, setMoved] = useState(false)
  const map = useMapEvents({ dragend: () => setMoved(true) })
  if (!moved) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-[1000] flex justify-center">
      <button type="button" dir="auto" className="btn btn-primary btn-small pointer-events-auto shadow-lg" onClick={() => {
        const b = map.getBounds()
        setMoved(false)
        onSearch({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() })
      }}><Search />{t('map.searchArea')}</button>
    </div>
  )
}

function ClickToPlace({ onPick }: { onPick: (at: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick(rounded(e.latlng)) })
  return null
}
type View = LatLng & { zoom: number }

/** Moves the map when the chosen region changes, or when GPS or the saved address places the pin. */
function Follow({ region, jump }: { region?: View; jump?: View }) {
  const map = useMap()
  const shown = useRef(region)
  useEffect(() => {
    if (!region || (region.lat === shown.current?.lat && region.lng === shown.current.lng)) return
    shown.current = region
    map.setView(region, region.zoom)
  }, [map, region])
  useEffect(() => { if (jump) map.setView(jump, jump.zoom) }, [map, jump])
  return null
}
const rounded = (p: LatLng) => ({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })

/** Lets the user place one pin by clicking, dragging, using GPS or using their saved address. */
export function LocationPicker({ value, onChange, focus, label, clearable, offerSaved }: {
  value: LatLng | null; onChange: (at: LatLng | null) => void; focus?: View
  label: string; clearable?: boolean; offerSaved?: boolean
}) {
  const { t } = useI18n()
  const { data: details } = useProfileDetails()
  const [jump, setJump] = useState<View>()
  const [error, setError] = useState<StringKey>()
  const saved = offerSaved && details?.lat != null && details.lng != null ? { lat: details.lat, lng: details.lng } : null

  const place = (at: LatLng) => { setError(undefined); setJump({ ...at, zoom: 16 }); onChange(at) }

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-2">
        <button type="button" className="btn btn-secondary btn-small"
          onClick={() => locateUser().then(place, setError)}><LocateFixed />{t('map.useMyLocation')}</button>
        {saved && (
          <button type="button" className="btn btn-secondary btn-small" onClick={() => place(saved)}>
            <MapPinHouse />{t('map.useSaved')}
          </button>
        )}
        {clearable && value && (
          <button type="button" className="btn btn-quiet btn-small" onClick={() => onChange(null)}><X />{t('map.clear')}</button>
        )}
      </div>
      <BaseMap center={value ?? focus ?? DJIBOUTI} zoom={value ? 16 : (focus?.zoom ?? 8)} label={label}
        className="h-72 rounded-xl border border-line">
        <ClickToPlace onPick={onChange} />
        <Follow region={focus} jump={jump} />
        {value && (
          <Marker position={value} draggable icon={pickIcon} title={label} eventHandlers={{
            dragend: (e) => onChange(rounded((e.target as L.Marker).getLatLng())),
          }} />
        )}
      </BaseMap>
      <p className="mt-1 text-sm text-muted">{error ? <span role="alert" className="text-ember">{t(error)}</span> : t(value ? 'map.picked' : 'map.pick')}</p>
    </div>
  )
}
const pickIcon = pinIcon('⌂', 'sale')
