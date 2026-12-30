// Row shapes returned by the queries in api.ts. They mirror supabase/migrations.

export type Role = 'customer' | 'provider' | 'agency' | 'admin'
export type ProviderKind = 'service_provider' | 'agency'
export type Purpose = 'sale' | 'rent'
export type ListingStatus = 'draft' | 'pending_review' | 'published' | 'closed' | 'suspended'
export type RequestKind = 'viewing' | 'purchase' | 'rental' | 'service'
export type RequestStatus = 'pending' | 'accepted' | 'declined' | 'completed' | 'cancelled'
export type Currency = 'DJF' | 'USD' | 'EUR'

export const PROPERTY_TYPES = [
  'apartment', 'house', 'villa', 'room', 'land', 'office', 'shop', 'warehouse', 'building',
] as const
export type PropertyType = (typeof PROPERTY_TYPES)[number]

export const RENT_PERIODS = ['day', 'week', 'month', 'year'] as const
export type RentPeriod = (typeof RENT_PERIODS)[number]

export const PRICE_TYPES = ['fixed', 'hourly', 'starting_from', 'quote'] as const
export type PriceType = (typeof PRICE_TYPES)[number]

export const CURRENCIES = ['DJF', 'USD', 'EUR'] as const

export const AMENITIES = [
  'air_conditioning', 'parking', 'garden', 'pool', 'elevator', 'generator',
  'water_tank', 'security', 'balcony', 'sea_view', 'internet', 'kitchen',
] as const
export type Amenity = (typeof AMENITIES)[number]

export interface LatLng { lat: number; lng: number }

interface Named { name_ar: string; name_fr: string; name_en: string }
export interface Region extends Named { id: string; lat: number; lng: number; zoom: number }
export interface Category extends Named { id: string; icon: string }
export interface RegionCount { region_id: string; property_count: number; service_count: number }

export interface Media { id: string; storage_path: string; position: number }
export interface Person { id: string; full_name: string; avatar_path: string | null }

export interface Profile extends Person { role: Role; created_at: string }
export interface ProfileDetails {
  phone: string | null
  region_id: string | null
  address: string | null
  lat: number | null
  lng: number | null
}

export interface Provider {
  id: string
  owner_id: string
  kind: ProviderKind
  name: string
  description: string
  phone: string | null
  whatsapp: string | null
  email: string | null
  logo_path: string | null
  region_id: string
  address: string | null
  lat: number | null
  lng: number | null
  is_verified: boolean
  is_suspended: boolean
  rating_avg: number
  rating_count: number
  created_at: string
}
export type ProviderSummary = Pick<Provider,
  'id' | 'owner_id' | 'name' | 'logo_path' | 'is_verified' | 'phone' | 'whatsapp' | 'rating_avg' | 'rating_count'>

export interface PropertyPin extends LatLng {
  id: string
  title: string
  purpose: Purpose
  price: number
  currency: Currency
  rent_period: RentPeriod | null
  media?: Media[]
}
export interface PropertyCard extends PropertyPin {
  type: PropertyType
  bedrooms: number | null
  bathrooms: number | null
  area_m2: number | null
  region_id: string
  neighborhood: string | null
  status: ListingStatus
  rating_avg: number
  rating_count: number
  published_at: string | null
  featured_until: string | null
  media: Media[]
}
export interface Property extends PropertyCard {
  owner_id: string
  provider_id: string | null
  description: string
  furnished: boolean
  amenities: Amenity[]
  address: string | null
  contact_phone: string | null
  owner: Person | null
  provider: ProviderSummary | null
}

export interface ServicePin {
  id: string
  title: string
  price_type: PriceType
  price: number | null
  currency: Currency
  lat: number | null
  lng: number | null
  media?: Media[]
}
export interface ServiceCard extends ServicePin {
  category_id: string
  region_id: string
  status: ListingStatus
  rating_avg: number
  rating_count: number
  published_at: string | null
  media: Media[]
  provider: Pick<Provider, 'id' | 'name' | 'is_verified'> | null
}
export interface Service extends Omit<ServiceCard, 'provider'> {
  provider_id: string
  description: string
  address: string | null
  provider: ProviderSummary | null
}

export interface Request {
  id: string
  requester_id: string
  recipient_id: string
  property_id: string | null
  service_id: string | null
  subject: string
  kind: RequestKind
  message: string
  contact_phone: string
  preferred_at: string | null
  address: string | null
  lat: number | null
  lng: number | null
  status: RequestStatus
  created_at: string
  requester: Person | null
  recipient: Person | null
  review: { id: string } | null
}

export interface Conversation {
  id: string
  initiator_id: string
  recipient_id: string
  property_id: string | null
  service_id: string | null
  provider_id: string | null
  subject: string
  last_message: string | null
  last_message_at: string
  initiator: Person | null
  recipient: Person | null
}
export interface Message {
  id: string
  conversation_id: string
  sender_id: string
  body: string
  read_at: string | null
  created_at: string
}

export type CategoryKey = 'location' | 'quality' | 'value' | 'communication' | 'punctuality'
/** Stars shown per kind of listing, like the detailed ratings on Airbnb. */
export const PROPERTY_CATEGORIES: CategoryKey[] = ['location', 'quality', 'value', 'communication']
export const SERVICE_CATEGORIES: CategoryKey[] = ['quality', 'punctuality', 'communication', 'value']

export interface Review {
  id: string
  author_id: string
  rating: number
  comment: string
  created_at: string
  category_ratings: Partial<Record<CategoryKey, number>>
  author: Person | null
}

export type ReportReason = 'fraud' | 'wrong_info' | 'inappropriate' | 'spam' | 'other'
export type ReportStatus = 'open' | 'resolved' | 'dismissed'
export interface Report {
  id: string
  reason: ReportReason
  details: string
  status: ReportStatus
  created_at: string
  property_id: string | null
  service_id: string | null
  provider_id: string | null
  property: { id: string; title: string; status: ListingStatus } | null
  service: { id: string; title: string; status: ListingStatus } | null
  provider: { id: string; name: string } | null
}

export interface ProviderDocument { id: string; storage_path: string; file_name: string; created_at: string }
export interface AdminUser { id: string; email: string; full_name: string; role: Role; created_at: string }

export type NotificationKind = 'request_received' | 'request_updated' | 'review_received'

export interface AppNotification {
  id: string
  kind: NotificationKind
  request_id: string | null
  created_at: string
  read_at: string | null
  request: { subject: string } | null
}

export interface DashboardStats {
  properties: { published: number; sale: number; rent: number; pending: number; suspended: number; featured: number }
  services: { published: number; pending: number; suspended: number; featured: number }
  providers: { total: number; verified: number; suspended: number }
  users: { total: number; new30: number; customers: number; providers: number; agencies: number; admins: number }
  requests: { total: number; pending: number; accepted: number; completed: number; declined: number; cancelled: number }
  reviews: { total: number; average: number | null }
  reports: { open: number; resolved: number }
  daily: { day: string; requests: number; users: number; listings: number }[]
}

export interface AuditEntry {
  id: string
  action: string
  target_table: string
  target_id: string | null
  details: Record<string, unknown>
  created_at: string
  actor: { full_name: string } | null
}
