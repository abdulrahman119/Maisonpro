import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { PHONE_PATTERN } from '../components/Detail'
import { Choice, ErrorNotice, Field, Notice, Spinner } from '../components/ui'
import { useI18n, useTitle } from '../lib/i18n'
import { useSession } from '../lib/session'
import { authLinkError, supabase } from '../lib/supabase'

/** Only paths inside this site are accepted, so a crafted link cannot send people elsewhere after sign-in. */
function useNext() {
  const next = useSearchParams()[0].get('next') ?? ''
  return /^\/(?![/\\])/.test(next) ? next : '/account/listings'
}
const withNext = (path: string, next: string) =>
  next === '/account/listings' ? path : `${path}?next=${encodeURIComponent(next)}`
const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim()

function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  useTitle(title)
  return (
    <div className="page max-w-lg py-10">
      <h1 className="mb-6 text-3xl">{title}</h1>
      {children}
    </div>
  )
}

function EmailField() {
  const { t } = useI18n()
  return (
    <Field label={t('auth.email')}>
      {(props) => <input {...props} name="email" type="email" dir="ltr" required maxLength={254} autoComplete="email" className="input" />}
    </Field>
  )
}
function PasswordField({ label, isNew }: { label: string; isNew?: boolean }) {
  const { t } = useI18n()
  return (
    <Field label={label} hint={isNew ? t('auth.passwordHint') : undefined}>
      {(props) => <input {...props} name="password" type="password" dir="ltr" required minLength={isNew ? 8 : undefined} maxLength={72}
        autoComplete={isNew ? 'new-password' : 'current-password'} className="input" />}
    </Field>
  )
}

export function Login() {
  const { t } = useI18n()
  const { user } = useSession()
  const next = useNext()
  const login = useMutation({
    mutationFn: async (form: FormData) => {
      const { error } = await supabase.auth.signInWithPassword({ email: text(form, 'email'), password: String(form.get('password')) })
      if (error) throw error
    },
  })
  if (user) return <Navigate to={next} replace />
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); login.mutate(new FormData(e.currentTarget)) }
  return (
    <AuthPage title={t('nav.login')}>
      <form onSubmit={submit} className="space-y-4">
        {authLinkError && !login.isError && <ErrorNotice error={{ code: authLinkError }} />}
        {next !== '/account/listings' && !authLinkError && <Notice>{t('auth.loginToContinue')}</Notice>}
        <EmailField />
        <PasswordField label={t('auth.password')} />
        <ErrorNotice error={login.error} />
        <button className="btn btn-primary w-full" disabled={login.isPending}>{t('nav.login')}</button>
        <p><Link to="/forgot-password" className="link">{t('auth.forgot')}</Link></p>
        <p>{t('auth.noAccount')} <Link to={withNext('/signup', next)} className="link">{t('nav.signup')}</Link></p>
      </form>
    </AuthPage>
  )
}

export function Signup() {
  const { t, language } = useI18n()
  const { user } = useSession()
  const next = useNext()
  const [type, setType] = useState<'customer' | 'provider' | 'agency'>('customer')
  const [sentTo, setSentTo] = useState<string>()
  const signup = useMutation({
    mutationFn: async (form: FormData) => {
      const email = text(form, 'email')
      const { data, error } = await supabase.auth.signUp({
        email,
        password: String(form.get('password')),
        options: {
          emailRedirectTo: window.location.origin + next,
          data: { full_name: text(form, 'name'), phone: text(form, 'phone'), account_type: type, locale: language },
        },
      })
      if (error) throw error
      if (!data.session) setSentTo(email)
    },
  })
  const resend = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.resend({
        type: 'signup', email: sentTo!, options: { emailRedirectTo: window.location.origin + next },
      })
      if (error) throw error
    },
  })
  if (user) return <Navigate to={next} replace />

  if (sentTo) {
    return (
      <AuthPage title={t('auth.checkEmail')}>
        <div className="space-y-4">
          <Notice tone="success">{t('auth.checkEmailText', { email: sentTo })}</Notice>
          <ErrorNotice error={resend.error} />
          {resend.isSuccess && <Notice tone="success">{t('auth.resent')}</Notice>}
          <button type="button" className="btn btn-secondary" disabled={resend.isPending} onClick={() => resend.mutate()}>{t('auth.resend')}</button>
          <p>{t('auth.haveAccount')} <Link to={withNext('/login', next)} className="link">{t('nav.login')}</Link></p>
        </div>
      </AuthPage>
    )
  }

  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); signup.mutate(new FormData(e.currentTarget)) }
  return (
    <AuthPage title={t('nav.signup')}>
      <form onSubmit={submit} className="space-y-4">
        <Choice label={t('auth.accountType')} name="type" value={type} onChange={setType} options={[
          { value: 'customer', label: t('auth.customer'), hint: t('auth.customerHint') },
          { value: 'provider', label: t('provider.service_provider'), hint: t('auth.providerHint') },
          { value: 'agency', label: t('provider.agency'), hint: t('auth.agencyHint') },
        ]} />
        <Field label={t('auth.name')}>
          {(props) => <input {...props} name="name" required minLength={2} maxLength={120} autoComplete="name" dir="auto" className="input" />}
        </Field>
        <Field label={t('auth.phone')} hint={t('error.phone')} optional>
          {(props) => <input {...props} name="phone" type="tel" dir="ltr" pattern={PHONE_PATTERN} title={t('error.phone')} autoComplete="tel" className="input" />}
        </Field>
        <EmailField />
        <PasswordField label={t('auth.password')} isNew />
        <ErrorNotice error={signup.error} />
        <button className="btn btn-primary w-full" disabled={signup.isPending}>{t('nav.signup')}</button>
        <p>{t('auth.haveAccount')} <Link to={withNext('/login', next)} className="link">{t('nav.login')}</Link></p>
      </form>
    </AuthPage>
  )
}

export function ForgotPassword() {
  const { t } = useI18n()
  const [sentTo, setSentTo] = useState<string>()
  const send = useMutation({
    mutationFn: async (email: string) => {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })
      if (error) throw error
      setSentTo(email)
    },
  })
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); send.mutate(text(new FormData(e.currentTarget), 'email')) }
  return (
    <AuthPage title={t('auth.resetTitle')}>
      {sentTo ? <Notice tone="success">{t('auth.resetSent', { email: sentTo })}</Notice> : (
        <form onSubmit={submit} className="space-y-4">
          <EmailField />
          <ErrorNotice error={send.error} />
          <button className="btn btn-primary w-full" disabled={send.isPending}>{t('auth.resetSend')}</button>
        </form>
      )}
    </AuthPage>
  )
}

export function ResetPassword() {
  const { t } = useI18n()
  const { user } = useSession()
  const navigate = useNavigate()
  const save = useMutation({
    mutationFn: async (password: string) => {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
    },
    onSuccess: () => navigate('/account/listings', { replace: true }),
  })
  if (user === undefined) return <Spinner />
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); save.mutate(String(new FormData(e.currentTarget).get('password'))) }
  return (
    <AuthPage title={t('auth.resetTitle')}>
      {user ? (
        <form onSubmit={submit} className="space-y-4">
          <PasswordField label={t('auth.newPassword')} isNew />
          <ErrorNotice error={save.error} />
          <button className="btn btn-primary w-full" disabled={save.isPending}>{t('common.save')}</button>
        </form>
      ) : (
        <div className="space-y-4">
          <Notice tone="error">{t('auth.resetExpired')}</Notice>
          <Link to="/forgot-password" className="btn btn-primary">{t('auth.resetSend')}</Link>
        </div>
      )}
    </AuthPage>
  )
}
