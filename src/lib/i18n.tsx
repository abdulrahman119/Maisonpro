import { createContext, use, useEffect, useState, type ReactNode } from 'react'
import { LANGUAGES, strings, type Language, type StringKey } from './strings'
import type { Currency, PriceType, RentPeriod } from './types'

export type Translate = (key: StringKey, values?: Record<string, string | number>) => string

function initialLanguage(): Language {
  const stored = localStorage.getItem('misonpro.language')
  return LANGUAGES.find((l) => l === stored) ?? 'ar'
}

function createI18n(language: Language) {
  const index = LANGUAGES.indexOf(language)
  // Latin digits in every language, as used on prices and phone numbers in Djibouti.
  const locale = { ar: 'ar-u-nu-latn', fr: 'fr', en: 'en' }[language]
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const compact = new Intl.NumberFormat(language === 'fr' ? 'fr' : 'en', { notation: 'compact', maximumFractionDigits: 1 })
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })

  const t: Translate = (key, values) => {
    let text: string = strings[key][index]
    for (const name in values) text = text.replaceAll(`{${name}}`, String(values[name]))
    return text
  }
  const money = (amount: number, currency: Currency) => `${number.format(amount)} ${t(`currency.${currency}`)}`

  return {
    language, t, money,
    dir: language === 'ar' ? 'rtl' as const : 'ltr' as const,
    number: (n: number) => number.format(n),
    compact: (n: number) => compact.format(n),
    date: (iso: string) => date.format(new Date(iso)),
    dateTime: (iso: string) => dateTime.format(new Date(iso)),
    name: (item?: { name_ar: string; name_fr: string; name_en: string }) => item?.[`name_${language}`] ?? '',
    price: (p: { price: number; currency: Currency; rent_period: RentPeriod | null }) =>
      money(p.price, p.currency) + (p.rent_period ? ` ${t(`period.${p.rent_period}`)}` : ''),
    servicePrice: (s: { price: number | null; currency: Currency; price_type: PriceType }) => {
      if (s.price === null) return t('priceType.quote')
      const amount = money(s.price, s.currency)
      if (s.price_type === 'hourly') return `${amount} ${t('priceType.hourly')}`
      return s.price_type === 'starting_from' ? `${t('priceType.starting_from')} ${amount}` : amount
    },
  }
}

type I18n = ReturnType<typeof createI18n> & { setLanguage: (language: Language) => void }
const I18nContext = createContext<I18n | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState(initialLanguage)
  const i18n = createI18n(language)

  useEffect(() => {
    localStorage.setItem('misonpro.language', language)
    document.documentElement.lang = language
    document.documentElement.dir = i18n.dir
  }, [language, i18n.dir])

  return <I18nContext value={{ ...i18n, setLanguage }}>{children}</I18nContext>
}

export function useI18n() {
  const value = use(I18nContext)
  if (!value) throw new Error('useI18n needs I18nProvider')
  return value
}

export function useTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · MISONPRO` : 'MISONPRO'
  }, [title])
}
