import type { User } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, use, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { Spinner } from '../components/ui'
import { announce } from './alerts'
import type { NotificationKind } from './types'
import { getFavoriteIds, getProfile, getProfileDetails, getRegions, getCategories, getUnread, getUnreadNotificationCount } from './api'
import { supabase } from './supabase'
import type { Profile } from './types'

interface Session {
  /** undefined until the stored session has been read. */
  user: User | null | undefined
  profile: Profile | undefined
}
const SessionContext = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>()
  const queryClient = useQueryClient()

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user ?? null
      // Token refreshes return a new object for the same person: keep the old one to avoid a re-render.
      setUser((current) => (current !== undefined && current?.id === next?.id ? current : next))
      if (event === 'SIGNED_OUT') queryClient.clear()
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

  const userId = user?.id
  const { data: profile } = useQuery({
    queryKey: ['profile', userId], queryFn: () => getProfile(userId!), enabled: Boolean(userId),
  })

  // New messages and request changes arrive live. RLS limits the events to the user's own rows.
  useEffect(() => {
    if (!userId) return
    const refresh = (...keys: string[]) => keys.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))
    const channel = supabase.channel(`inbox-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        refresh('messages', 'conversations', 'unread')
        // Your own messages stay silent.
        if ((payload.new as { sender_id?: string }).sender_id !== userId) announce('message')
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'requests' }, () => refresh('requests'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
        refresh('notifications')
        announce((payload.new as { kind: NotificationKind }).kind)
      })
      .subscribe()
    return () => void supabase.removeChannel(channel)
  }, [userId, queryClient])

  return <SessionContext value={{ user, profile }}>{children}</SessionContext>
}

export function useSession() {
  const value = use(SessionContext)
  if (!value) throw new Error('useSession needs SessionProvider')
  return value
}

/** The signed-in user's id. Only for pages inside RequireAuth. */
export function useUserId() {
  const { user } = useSession()
  if (!user) throw new Error('useUserId needs RequireAuth')
  return user.id
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useSession()
  const { pathname, search } = useLocation()
  if (user === undefined) return <Spinner />
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />
  return children
}

/** Returns a check that sends visitors to the sign-in page and then back here. */
export function useLoginGate() {
  const { user } = useSession()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  return () => {
    if (user) return true
    navigate(`/login?next=${encodeURIComponent(pathname + search)}`)
    return false
  }
}

// Shared queries -------------------------------------------------------------
export const useRegions = () => useQuery({ queryKey: ['regions'], queryFn: getRegions, staleTime: Infinity })
export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: getCategories, staleTime: Infinity })

export function useProfileDetails() {
  const userId = useSession().user?.id
  return useQuery({
    queryKey: ['profile-details', userId], queryFn: () => getProfileDetails(userId!), enabled: Boolean(userId),
  })
}
export function useFavoriteIds() {
  const userId = useSession().user?.id
  return useQuery({ queryKey: ['favorite-ids', userId], queryFn: getFavoriteIds, enabled: Boolean(userId) })
}
export function useUnreadNotifications() {
  const userId = useSession().user?.id
  return useQuery({
    queryKey: ['notifications', 'unread', userId],
    queryFn: getUnreadNotificationCount,
    enabled: Boolean(userId),
    refetchInterval: 60_000,
  })
}
export function useUnread() {
  const userId = useSession().user?.id
  return useQuery({ queryKey: ['unread', userId], queryFn: () => getUnread(userId!), enabled: Boolean(userId) })
}
