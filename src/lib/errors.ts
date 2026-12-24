import type { Translate } from './i18n'
import type { StringKey } from './strings'

// Codes come from Supabase Auth, PostgreSQL, PostgREST and the exceptions raised in the migrations.
const BY_CODE: Record<string, StringKey> = {
  invalid_credentials: 'error.credentials',
  email_not_confirmed: 'error.emailNotConfirmed',
  user_already_exists: 'error.userExists',
  email_exists: 'error.userExists',
  weak_password: 'error.weakPassword',
  same_password: 'error.samePassword',
  over_email_send_rate_limit: 'error.emailRate',
  over_request_rate_limit: 'error.emailRate',
  email_address_not_authorized: 'error.emailDelivery',
  email_address_invalid: 'error.emailDelivery',
  otp_expired: 'error.linkExpired',
  '42501': 'error.notAllowed',
  PGRST116: 'error.notAllowed',
  '23514': 'error.invalid',
  '23502': 'error.invalid',
  '22P02': 'error.invalid',
  '22003': 'error.invalid',
}
const BY_MESSAGE: Record<string, StringKey> = {
  listing_unavailable: 'error.unavailable',
  own_listing: 'error.ownListing',
  invalid_transition: 'error.transition',
  listing_suspended: 'error.suspended',
  too_many_images: 'error.tooManyImages',
}

export function errorText(error: unknown, t: Translate): string {
  const { code = '', message = '', status, statusCode } = (error ?? {}) as Record<string, string | number | undefined>
  const text = String(message)
  if (text in BY_MESSAGE) return t(BY_MESSAGE[text])
  if (text.includes('requests_one_open_')) return t('error.duplicateRequest')
  if (String(code) in BY_CODE) return t(BY_CODE[String(code)])
  if (String(statusCode ?? status) === '413') return t('error.fileTooLarge')
  if (String(statusCode ?? status) === '403') return t('error.notAllowed')
  if (/failed to fetch|networkerror|load failed/i.test(text)) return t('error.network')
  return t('error.generic')
}
