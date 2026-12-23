import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const isConfigured = Boolean(url && key)

// Supabase puts a failed email link's reason in the URL hash. Read it before the client clears it.
export const authLinkError = new URLSearchParams(window.location.hash.slice(1)).get('error_code')

export const supabase = createClient(url || 'https://not-configured.invalid', key || 'not-configured')
