import { useI18n, useTitle } from '../lib/i18n'

export default function Privacy() {
  const { t } = useI18n()
  useTitle(t('privacy.title'))
  const sections = ['privacy.collect', 'privacy.use', 'privacy.ads', 'privacy.rights'] as const
  return (
    <article className="page max-w-3xl py-12">
      <h1 className="text-3xl font-bold">{t('privacy.title')}</h1>
      <p className="mt-2 text-sm opacity-70">{t('privacy.updated')}</p>
      <div className="mt-8 grid gap-6 leading-8">
        {sections.map((key) => (
          <section key={key}>
            <h2 className="text-xl font-semibold">{t(`${key}.title` as never)}</h2>
            <p className="mt-2">{t(`${key}.body` as never)}</p>
          </section>
        ))}
      </div>
    </article>
  )
}
