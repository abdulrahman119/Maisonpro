import { supabase } from './supabase'
import type {
  AdminUser, Category, Conversation, ListingStatus, Media, Message, Profile, ProfileDetails, Property, PropertyCard,
  PropertyPin, Provider, ProviderDocument, ProviderKind, Region, RegionCount, Report, ReportReason, ReportStatus, Request, RequestStatus, Review, Role,
  Service, ServiceCard, ServicePin,
  AppNotification, AuditEntry, DashboardStats,
} from './types'

export const PAGE_SIZE = 24
const PIN_LIMIT = 500

const PERSON = 'id,full_name,avatar_path'
const PROVIDER_SUMMARY = 'id,owner_id,name,logo_path,is_verified,phone,whatsapp,rating_avg,rating_count'
const PROPERTY_PIN = 'id,title,purpose,price,currency,rent_period,lat,lng'
const PROPERTY_CARD =
  `${PROPERTY_PIN},type,bedrooms,bathrooms,area_m2,region_id,neighborhood,status,rating_avg,rating_count,published_at,featured_until,media(id,storage_path,position)`
const PROPERTY_FULL =
  `${PROPERTY_CARD},owner_id,provider_id,description,furnished,amenities,address,contact_phone,`
  + `owner:profiles!properties_owner_id_fkey(${PERSON}),provider:providers!properties_provider_id_fkey(${PROVIDER_SUMMARY})`
const SERVICE_PIN = 'id,title,price_type,price,currency,lat,lng'
const SERVICE_BASE =
  `${SERVICE_PIN},category_id,region_id,status,rating_avg,rating_count,published_at,featured_until,media(id,storage_path,position)`
const SERVICE_CARD = `${SERVICE_BASE},provider:providers!services_provider_id_fkey(id,name,is_verified)`
const SERVICE_FULL =
  `${SERVICE_BASE},provider_id,description,address,provider:providers!services_provider_id_fkey(${PROVIDER_SUMMARY})`

type Result = { data: unknown; error: unknown; count?: number | null }

async function rows<T>(query: PromiseLike<Result>): Promise<T> {
  const { data, error } = await query
  if (error) throw error
  return data as T
}

async function page<T>(query: PromiseLike<Result>) {
  const { data, error, count } = await query
  if (error) throw error
  return { items: data as T[], total: count ?? 0 }
}

const containing = (text: string) => `%${text.trim().replace(/[\\%_]/g, '\\$&')}%`

// Reference data -------------------------------------------------------------
export const getRegions = () => rows<Region[]>(supabase.from('regions').select().order('sort_order'))
export const getCategories = () => rows<Category[]>(supabase.from('service_categories').select().order('sort_order'))
export const getRegionCounts = () => rows<RegionCount[]>(supabase.rpc('region_listing_counts'))

// Search ---------------------------------------------------------------------
export interface Area { south: number; west: number; north: number; east: number }
export interface Near { lat: number; lng: number; km: number }
interface CommonFilters { q?: string; region?: string; area?: Area; near?: Near }
export interface PropertyFilters extends CommonFilters {
  purpose?: string
  type?: string
  minPrice?: number
  maxPrice?: number
  bedrooms?: number
  minArea?: number
  maxArea?: number
  sort?: string
}
export interface ServiceFilters extends CommonFilters { category?: string }

function propertyQuery(f: PropertyFilters, columns: string) {
  let query = f.near
    ? supabase.rpc('properties_near', { p_lat: f.near.lat, p_lng: f.near.lng, p_radius_km: f.near.km }, { count: 'exact' })
        .select(columns)
    : supabase.from('properties').select(columns, { count: 'exact' })
  // Owners may read their own drafts, so public pages always ask for published listings.
  query = query.eq('status', 'published')
  if (f.purpose) query = query.eq('purpose', f.purpose)
  if (f.type) query = query.eq('type', f.type)
  if (f.region) query = query.eq('region_id', f.region)
  if (f.minPrice) query = query.gte('price', f.minPrice)
  if (f.maxPrice) query = query.lte('price', f.maxPrice)
  if (f.bedrooms) query = query.gte('bedrooms', f.bedrooms)
  if (f.minArea) query = query.gte('area_m2', f.minArea)
  if (f.maxArea) query = query.lte('area_m2', f.maxArea)
  if (f.q) query = query.ilike('search_text', containing(f.q))
  if (f.area) {
    query = query.gte('lat', f.area.south).lte('lat', f.area.north).gte('lng', f.area.west).lte('lng', f.area.east)
  }
  return query
}

export function searchProperties(f: PropertyFilters, offset = 0, limit = PAGE_SIZE) {
  let query = propertyQuery(f, PROPERTY_CARD)
  if (f.sort === 'price_asc') query = query.order('price')
  else if (f.sort === 'price_desc') query = query.order('price', { ascending: false })
  else if (!f.near) query = query.order('published_at', { ascending: false })
  // properties_near() already sorts by distance, and any extra order would replace that.
  if (f.sort || !f.near) query = query.order('id')
  return page<PropertyCard>(query.range(offset, offset + limit - 1))
}

// Pins carry the cover photo for the map popup. The list cards use PROPERTY_CARD, which already selects media.
export const getPropertyPins = (f: PropertyFilters) =>
  rows<PropertyPin[]>(propertyQuery(f, `${PROPERTY_PIN},media(storage_path,position)`).limit(PIN_LIMIT))

function serviceQuery(f: ServiceFilters, columns: string) {
  let query = f.near
    ? supabase.rpc('services_near', { p_lat: f.near.lat, p_lng: f.near.lng, p_radius_km: f.near.km }, { count: 'exact' })
        .select(columns)
    : supabase.from('services').select(columns, { count: 'exact' })
  query = query.eq('status', 'published')
  if (f.category) query = query.eq('category_id', f.category)
  if (f.region) query = query.eq('region_id', f.region)
  if (f.q) query = query.ilike('search_text', containing(f.q))
  if (f.area) {
    query = query.gte('lat', f.area.south).lte('lat', f.area.north).gte('lng', f.area.west).lte('lng', f.area.east)
  }
  return query
}

export function searchServices(f: ServiceFilters, offset = 0, limit = PAGE_SIZE) {
  let query = serviceQuery(f, SERVICE_CARD)
  if (!f.near) query = query.order('published_at', { ascending: false }).order('id')
  return page<ServiceCard>(query.range(offset, offset + limit - 1))
}

export const getServicePins = (f: ServiceFilters) =>
  rows<ServicePin[]>(serviceQuery(f, `${SERVICE_PIN},media(storage_path,position)`).not('lat', 'is', null).limit(PIN_LIMIT))

export function searchProviders(f: { q?: string; region?: string; kind?: string }, offset = 0, limit = PAGE_SIZE) {
  let query = supabase.from('providers').select('*', { count: 'exact' }).eq('is_suspended', false)
  if (f.kind) query = query.eq('kind', f.kind)
  if (f.region) query = query.eq('region_id', f.region)
  if (f.q) query = query.ilike('search_text', containing(f.q))
  return page<Provider>(
    query.order('is_verified', { ascending: false }).order('rating_avg', { ascending: false }).order('id')
      .range(offset, offset + limit - 1))
}

// Featured and trusted -------------------------------------------------------
// Featured listings are the ones an admin has promoted and whose period has not ended.
const nowIso = () => new Date().toISOString()
// Real totals from the database, shown only when there is something to count.
export async function getPlatformCounts() {
  const count = (query: PromiseLike<{ count: number | null; error: { message: string } | null }>) =>
    query.then(({ count, error }) => { if (error) throw error; return count ?? 0 })
  const [properties, services, providers] = await Promise.all([
    count(supabase.from('properties').select('id', { count: 'exact', head: true }).eq('status', 'published')),
    count(supabase.from('services').select('id', { count: 'exact', head: true }).eq('status', 'published')),
    count(supabase.from('providers').select('id', { count: 'exact', head: true }).eq('is_verified', true).eq('is_suspended', false)),
  ])
  return { properties, services, providers }
}
export const getFeaturedProperties = () =>
  rows<PropertyCard[]>(supabase.from('properties').select(PROPERTY_CARD).eq('status', 'published')
    .gt('featured_until', nowIso()).order('featured_until', { ascending: false }).limit(6))
export const getFeaturedServices = () =>
  rows<ServiceCard[]>(supabase.from('services').select(SERVICE_CARD).eq('status', 'published')
    .gt('featured_until', nowIso()).order('featured_until', { ascending: false }).limit(4))
// Only businesses an admin has verified and that are not suspended.
export const getTrustedProviders = () =>
  rows<Provider[]>(supabase.from('providers').select('*').eq('is_verified', true).eq('is_suspended', false)
    .order('rating_avg', { ascending: false }).order('id').limit(8))

// Listings -------------------------------------------------------------------
export const getProperty = (id: string) =>
  rows<Property | null>(supabase.from('properties').select(PROPERTY_FULL).eq('id', id).maybeSingle())
export const getService = (id: string) =>
  rows<Service | null>(supabase.from('services').select(SERVICE_FULL).eq('id', id).maybeSingle())
export const getProvider = (id: string) =>
  rows<Provider | null>(supabase.from('providers').select().eq('id', id).maybeSingle())

export const getProviderProperties = (id: string) =>
  rows<PropertyCard[]>(supabase.from('properties').select(PROPERTY_CARD).eq('provider_id', id).eq('status', 'published')
    .order('published_at', { ascending: false }).limit(60))
export const getProviderServices = (id: string) =>
  rows<ServiceCard[]>(supabase.from('services').select(SERVICE_CARD).eq('provider_id', id).eq('status', 'published')
    .order('published_at', { ascending: false }).limit(60))

export const getMyProperties = (userId: string) =>
  rows<PropertyCard[]>(supabase.from('properties').select(PROPERTY_CARD).eq('owner_id', userId)
    .order('created_at', { ascending: false }))
export const getMyServices = (providerId: string) =>
  rows<ServiceCard[]>(supabase.from('services').select(SERVICE_CARD).eq('provider_id', providerId)
    .order('created_at', { ascending: false }))

export type ListingTable = 'properties' | 'services'

export async function saveListing(table: ListingTable, id: string | null, values: Record<string, unknown>) {
  const query = id
    ? supabase.from(table).update(values).eq('id', id).select('id').single()
    : supabase.from(table).insert(values).select('id').single()
  return (await rows<{ id: string }>(query)).id
}

export async function setListingStatus(table: ListingTable, id: string, status: ListingStatus) {
  await rows(supabase.from(table).update({ status }).eq('id', id).select('id').single())
}

export async function deleteListing(table: ListingTable, id: string) {
  const media = await rows<Media[]>(
    supabase.from('media').select('id,storage_path,position').eq(table === 'properties' ? 'property_id' : 'service_id', id))
  // Row first: if it fails, the listing keeps its photos.
  await rows(supabase.from(table).delete().eq('id', id).select('id').single())
  if (media.length) await supabase.storage.from('listing-images').remove(media.map((m) => m.storage_path))
}

// Files ----------------------------------------------------------------------
export const publicUrl = (bucket: 'listing-images' | 'avatars', path: string) =>
  supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl

const EXTENSIONS: Record<string, string> = {
  'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf',
}

async function upload(bucket: string, folder: string, file: Blob) {
  const path = `${folder}/${crypto.randomUUID()}.${EXTENSIONS[file.type] ?? 'bin'}`
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, cacheControl: '31536000' })
  if (error) throw error
  return path
}

export async function addListingImage(table: ListingTable, listingId: string, userId: string, file: Blob, position: number) {
  const path = await upload('listing-images', `${userId}/${table}/${listingId}`, file)
  try {
    return await rows<Media>(supabase.from('media').insert({
      [table === 'properties' ? 'property_id' : 'service_id']: listingId,
      storage_path: path, mime_type: file.type, size_bytes: file.size, position,
    }).select('id,storage_path,position').single())
  } catch (error) {
    await supabase.storage.from('listing-images').remove([path])
    throw error
  }
}

export async function removeListingImage(media: Media) {
  await rows(supabase.from('media').delete().eq('id', media.id).select('id').single())
  await supabase.storage.from('listing-images').remove([media.storage_path])
}

export const moveListingImage = (id: string, position: number) =>
  rows(supabase.from('media').update({ position }).eq('id', id).select('id').single())

/** Uploads a new avatar or logo and removes the one it replaces. */
export async function replaceAvatar(userId: string, file: Blob, save: (path: string) => Promise<unknown>, old: string | null) {
  const path = await upload('avatars', userId, file)
  try {
    await save(path)
  } catch (error) {
    await supabase.storage.from('avatars').remove([path])
    throw error
  }
  if (old) await supabase.storage.from('avatars').remove([old])
}

// Account --------------------------------------------------------------------
export const getProfile = (id: string) =>
  rows<Profile>(supabase.from('profiles').select('id,full_name,avatar_path,role,created_at').eq('id', id).single())
export const getProfileDetails = (id: string) =>
  rows<ProfileDetails>(
    supabase.from('profile_details').select('phone,region_id,address,lat,lng').eq('profile_id', id).single())
export const updateProfile = (id: string, values: Partial<Pick<Profile, 'full_name' | 'avatar_path'>>) =>
  rows(supabase.from('profiles').update(values).eq('id', id).select('id').single())
export const updateProfileDetails = (id: string, values: Partial<ProfileDetails> & { locale?: string }) =>
  rows(supabase.from('profile_details').update(values).eq('profile_id', id).select('profile_id').single())
export const setAccountType = (type: Role) => rows(supabase.rpc('set_account_type', { p_type: type }))

export const getMyProviders = (userId: string) =>
  rows<Provider[]>(supabase.from('providers').select().eq('owner_id', userId))
export async function saveProvider(id: string | null, kind: ProviderKind, values: Record<string, unknown>) {
  const query = id
    ? supabase.from('providers').update(values).eq('id', id).select().single()
    : supabase.from('providers').insert({ ...values, kind }).select().single()
  return rows<Provider>(query)
}

export const getDocuments = (providerId: string) =>
  rows<ProviderDocument[]>(supabase.from('provider_documents').select('id,storage_path,file_name,created_at')
    .eq('provider_id', providerId).order('created_at'))
export async function addDocument(providerId: string, userId: string, file: File) {
  const path = await upload('provider-documents', `${userId}/${providerId}`, file)
  try {
    await rows(supabase.from('provider_documents').insert({
      provider_id: providerId, storage_path: path, file_name: file.name.slice(0, 200), mime_type: file.type, size_bytes: file.size,
    }).select('id').single())
  } catch (error) {
    await supabase.storage.from('provider-documents').remove([path])
    throw error
  }
}
export async function removeDocument(document: ProviderDocument) {
  await rows(supabase.from('provider_documents').delete().eq('id', document.id).select('id').single())
  await supabase.storage.from('provider-documents').remove([document.storage_path])
}
export async function getDocumentUrl(document: ProviderDocument) {
  const { data, error } = await supabase.storage.from('provider-documents').createSignedUrl(document.storage_path, 300)
  if (error) throw error
  return data.signedUrl
}

// Favorites ------------------------------------------------------------------
export interface FavoriteId { id: string; property_id: string | null; service_id: string | null }
export const getFavoriteIds = () => rows<FavoriteId[]>(supabase.from('favorites').select('id,property_id,service_id'))
export const getFavorites = () =>
  rows<{ id: string; property: PropertyCard | null; service: ServiceCard | null }[]>(
    supabase.from('favorites')
      .select(`id,property:properties!favorites_property_id_fkey(${PROPERTY_CARD}),service:services!favorites_service_id_fkey(${SERVICE_CARD})`)
      .order('created_at', { ascending: false }))
export const addFavorite = (target: { property_id?: string; service_id?: string }) =>
  rows(supabase.from('favorites').insert(target).select('id').single())
export const removeFavorite = (id: string) => rows(supabase.from('favorites').delete().eq('id', id).select('id'))

// Requests -------------------------------------------------------------------
export const getRequests = (userId: string) =>
  rows<Request[]>(supabase.from('requests')
    .select(`*,requester:profiles!requests_requester_id_fkey(${PERSON}),recipient:profiles!requests_recipient_id_fkey(${PERSON}),review:reviews!reviews_request_id_fkey(id)`)
    // Admins may read every request, so name the user explicitly.
    .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`)
    .order('created_at', { ascending: false }).limit(200))
export const sendRequest = (values: Record<string, unknown>) =>
  rows(supabase.from('requests').insert(values).select('id').single())
export const setRequestStatus = (id: string, status: RequestStatus) =>
  rows(supabase.rpc('set_request_status', { p_request_id: id, p_status: status }))

// Messages -------------------------------------------------------------------
type Target = 'property' | 'service' | 'provider' | 'request'
export const startConversation = (target: Target, id: string) =>
  rows<string>(supabase.rpc('start_conversation', { [`p_${target}_id`]: id }))
export const getConversations = () =>
  rows<Conversation[]>(supabase.from('conversations')
    .select(`*,initiator:profiles!conversations_initiator_id_fkey(${PERSON}),recipient:profiles!conversations_recipient_id_fkey(${PERSON})`)
    .order('last_message_at', { ascending: false }).limit(200))
export const getMessages = async (conversationId: string) =>
  (await rows<Message[]>(supabase.from('messages').select().eq('conversation_id', conversationId)
    .order('created_at', { ascending: false }).limit(300))).reverse()
export const sendMessage = (conversationId: string, body: string) =>
  rows(supabase.from('messages').insert({ conversation_id: conversationId, body }).select('id').single())
export const markRead = (conversationId: string) =>
  rows(supabase.rpc('mark_conversation_read', { p_conversation_id: conversationId }))
/** Conversation ids of every unread message sent to me. */
// Notifications ----------------------------------------------------------------
export const getNotifications = () =>
  rows<AppNotification[]>(supabase.from('notifications')
    .select('id,kind,request_id,created_at,read_at,request:requests(subject)')
    .order('created_at', { ascending: false }).limit(50))

export const getUnreadNotificationCount = async () => {
  const { data, error } = await supabase.rpc('unread_notification_count')
  if (error) throw error
  return data as number
}

/** Marks every unread notification of the caller as read. RLS limits the update to their own rows. */
export const markNotificationsRead = () =>
  rows(supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).select('id'))

export const getUnread = async (userId: string) =>
  (await rows<{ conversation_id: string }[]>(
    supabase.from('messages').select('conversation_id').is('read_at', null).neq('sender_id', userId).limit(500)))
    .map((m) => m.conversation_id)

// Reviews --------------------------------------------------------------------
export const getReviews = (target: 'property' | 'service' | 'provider', id: string) =>
  rows<Review[]>(supabase.from('reviews')
    .select(`id,author_id,rating,comment,created_at,category_ratings,author:profiles!reviews_author_id_fkey(${PERSON})`)
    .eq(`${target}_id`, id).order('created_at', { ascending: false }).limit(50))
export const addReview = (requestId: string, rating: number, comment: string, categories: Review['category_ratings']) =>
  rows(supabase.from('reviews').insert({ request_id: requestId, rating, comment, category_ratings: categories }).select('id').single())

// Reports ---------------------------------------------------------------------
export type ReportTarget = { property_id: string } | { service_id: string } | { provider_id: string }
export const createReport = (target: ReportTarget, reason: ReportReason, details: string) =>
  rows(supabase.from('reports').insert({ ...target, reason, details }).select('id').single())
export const getReports = (status: ReportStatus) =>
  rows<Report[]>(supabase.from('reports')
    .select('id,reason,details,status,created_at,property_id,service_id,provider_id,property:properties(id,title,status),service:services(id,title,status),provider:providers(id,name)')
    .eq('status', status).order('created_at', { ascending: false }).limit(100))
export const setReportStatus = (id: string, status: ReportStatus) =>
  rows(supabase.from('reports').update({ status }).eq('id', id).select('id').single())
export const deleteReview = (id: string) => rows(supabase.from('reviews').delete().eq('id', id).select('id').single())

// Administration ---------------------------------------------------------------
export const adminDashboardStats = () =>
  rows<DashboardStats>(supabase.rpc('admin_dashboard_stats'))
export const adminAuditLog = () =>
  rows<AuditEntry[]>(supabase.from('admin_audit_log')
    .select('id,action,target_table,target_id,details,created_at,actor:profiles!admin_audit_log_actor_id_fkey(full_name)')
    .order('created_at', { ascending: false }).limit(200))
export const adminListUsers = (search: string) =>
  rows<AdminUser[]>(supabase.rpc('admin_list_users', { p_search: search }))
export const adminSetRole = (userId: string, role: Role) =>
  rows(supabase.rpc('admin_set_user_role', { p_user_id: userId, p_role: role }))
export const adminListProviders = () =>
  rows<(Provider & { documents: ProviderDocument[] })[]>(supabase.from('providers')
    .select('*,documents:provider_documents(id,storage_path,file_name,created_at)')
    .order('is_verified').order('created_at', { ascending: false }).limit(200))
export const adminUpdateProvider = (id: string, verified: boolean, suspended: boolean) =>
  rows(supabase.rpc('admin_update_provider', { p_provider_id: id, p_verified: verified, p_suspended: suspended }))
export const adminListListings = async (table: ListingTable) =>
  rows<{ id: string; title: string; status: ListingStatus; created_at: string; featured_until: string | null }[]>(
    supabase.from(table).select('id,title,status,created_at,featured_until').neq('status', 'draft')
      .order('created_at', { ascending: false }).limit(200))
// until = an ISO time to feature the listing until, or null to stop featuring it.
export const adminSetFeatured = (table: ListingTable, id: string, until: string | null) =>
  rows(supabase.rpc(table === 'properties' ? 'admin_set_property_featured' : 'admin_set_service_featured',
    table === 'properties'
      ? { p_property_id: id, p_until: until }
      : { p_service_id: id, p_until: until }))
// Approve publishes a listing that is waiting for review; reject sends it back to draft.
export const adminReviewListing = (table: ListingTable, id: string, approve: boolean) =>
  rows(supabase.rpc('admin_review_listing', { p_table: table, p_id: id, p_approve: approve }))
export const adminSuspendListing = (table: ListingTable, id: string, suspended: boolean) =>
  rows(supabase.rpc('admin_set_listing_suspended', {
    p_property_id: table === 'properties' ? id : null,
    p_service_id: table === 'services' ? id : null,
    p_suspended: suspended,
  }))
