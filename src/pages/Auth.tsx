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

/** Passwordless: the visitor gets a one-time code by email and types it in. No link, no password. */
function CodeForm({ mode }: { mode: 'login' | 'signup' }) {
  const { t, language } = useI18n()
  const { user } = useSession()
  const next = useNext()
  const [type, setType] = useState<'customer' | 'provider' | 'agency'>('customer')
  const [email, setEmail] = useState<string>()
  const isSignup = mode === 'signup'
  const send = useMutation({
    mutationFn: async (form: FormData) => {
      const address = text(form, 'email')
      const profile = isSignup
        ? { full_name: text(form, 'name'), phone: text(form, 'phone'), account_type: type, locale: language }
        : undefined
      const { error } = await supabase.auth.signInWithOtp({ email: address, options: { shouldCreateUser: isSignup, data: profile } })
      if (error) throw error
      setEmail(address)
    },
  })
  const resend = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.signInWithOtp({ email: email!, options: { shouldCreateUser: isSignup } })
      if (error) throw error
    },
  })
  const verify = useMutation({
    mutationFn: async (form: FormData) => {
      const { error } = await supabase.auth.verifyOtp({ email: email!, token: text(form, 'code'), type: 'email' })
      if (error) throw error
    },
  })
  if (user) return <Navigate to={next} replace />

  const otherPage = isSignup
    ? <p>{t('auth.haveAccount')} <Link to={withNext('/login', next)} className="link">{t('nav.login')}</Link></p>
    : <p>{t('auth.noAccount')} <Link to={withNext('/signup', next)} className="link">{t('nav.signup')}</Link></p>

  if (!email) {
    const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); send.mutate(new FormData(e.currentTarget)) }
    return (
      <form onSubmit={submit} className="space-y-4">
        {!isSignup && authLinkError && <ErrorNotice error={{ code: authLinkError }} />}
        {next !== '/account/listings' && !authLinkError && <Notice>{t('auth.loginToContinue')}</Notice>}
        {isSignup && (
          <>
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
          </>
        )}
        <EmailField />
        <Notice>{t('auth.noPassword')}</Notice>
        <ErrorNotice error={send.error} />
        <button className="btn btn-primary w-full" disabled={send.isPending}>{t('auth.sendCode')}</button>
        {otherPage}
      </form>
    )
  }

  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); verify.mutate(new FormData(e.currentTarget)) }
  return (
    <div className="space-y-4">
      <Notice tone="success">{t('auth.codeSent', { email })}</Notice>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('auth.code')}>
          {(props) => <input {...props} name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6,8}" maxLength={8} dir="ltr" className="input tracking-widest" />}
        </Field>
        {verify.isError && <Notice tone="error">{t('auth.codeWrong')}</Notice>}
        <button className="btn btn-primary w-full" disabled={verify.isPending}>{t('auth.verify')}</button>
      </form>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-secondary btn-small" disabled={resend.isPending} onClick={() => resend.mutate()}>{t('auth.resend')}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => { setEmail(undefined); verify.reset() }}>{t('auth.changeEmail')}</button>
      </div>
      <ErrorNotice error={resend.error} />
      {resend.isSuccess && <Notice tone="success">{t('auth.resent')}</Notice>}
    </div>
  )
}

export function Login() {
  const { t } = useI18n()
  return <AuthPage title={t('nav.login')}><CodeForm mode="login" /></AuthPage>
}

export function Signup() {
  const { t } = useI18n()
  return <AuthPage title={t('nav.signup')}><CodeForm mode="signup" /></AuthPage>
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
