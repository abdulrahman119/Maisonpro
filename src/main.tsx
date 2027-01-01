import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import './index.css'
import { I18nProvider } from './lib/i18n'
import { RequireAuth, SessionProvider } from './lib/session'
import { isConfigured } from './lib/supabase'
import { ForgotPassword, Login, ResetPassword, Signup } from './pages/Auth'
import Home from './pages/Home'
import Privacy from './pages/Privacy'
import { PropertyPage, ProviderPage, ServicePage } from './pages/Listing'
import NotFound from './pages/NotFound'
import { Properties, Providers, Services } from './pages/Search'

const AccountLayout = lazy(() => import('./pages/account/AccountLayout'))
const Listings = lazy(() => import('./pages/account/Listings'))
const PropertyForm = lazy(() => import('./pages/account/ListingForm').then((m) => ({ default: m.PropertyForm })))
const ServiceForm = lazy(() => import('./pages/account/ListingForm').then((m) => ({ default: m.ServiceForm })))
const Requests = lazy(() => import('./pages/account/Requests'))
const Messages = lazy(() => import('./pages/account/Messages'))
const Notifications = lazy(() => import('./pages/account/Notifications'))
const Favorites = lazy(() => import('./pages/account/Favorites'))
const Business = lazy(() => import('./pages/account/Business'))
const ProfilePage = lazy(() => import('./pages/account/ProfilePage'))
const Admin = lazy(() => import('./pages/account/Admin'))

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } })

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <BrowserRouter>
          <SessionProvider>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="properties" element={<Properties />} />
                <Route path="properties/:id" element={<PropertyPage />} />
                <Route path="services" element={<Services />} />
                <Route path="services/:id" element={<ServicePage />} />
                <Route path="providers" element={<Providers />} />
                <Route path="providers/:id" element={<ProviderPage />} />
                <Route path="privacy" element={<Privacy />} />
                <Route path="login" element={<Login />} />
                <Route path="signup" element={<Signup />} />
                <Route path="forgot-password" element={<ForgotPassword />} />
                <Route path="reset-password" element={<ResetPassword />} />
                <Route path="account" element={<RequireAuth><AccountLayout /></RequireAuth>}>
                  <Route index element={<Navigate to="listings" replace />} />
                  <Route path="listings" element={<Listings />} />
                  <Route path="properties/new" element={<PropertyForm />} />
                  <Route path="properties/:id" element={<PropertyForm />} />
                  <Route path="services/new" element={<ServiceForm />} />
                  <Route path="services/:id" element={<ServiceForm />} />
                  <Route path="requests" element={<Requests />} />
                  <Route path="messages/:id?" element={<Messages />} />
                  <Route path="notifications" element={<Notifications />} />
                  <Route path="favorites" element={<Favorites />} />
                  <Route path="business" element={<Business />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="admin" element={<Admin />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </SessionProvider>
        </BrowserRouter>
      </I18nProvider>
    </QueryClientProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isConfigured ? <App /> : (
      <p style={{ padding: 32 }}>
        إعدادات الاتصال ناقصة: أضف VITE_SUPABASE_URL و VITE_SUPABASE_PUBLISHABLE_KEY كما في ملف .env.example.
      </p>
    )}
    {!['localhost', '127.0.0.1'].includes(window.location.hostname) && <Analytics />}
    {!['localhost', '127.0.0.1'].includes(window.location.hostname) && <SpeedInsights />}
  </StrictMode>,
)
