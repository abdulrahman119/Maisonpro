import { useMutation } from '@tanstack/react-query'
import { replaceAvatar } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { shrinkImage } from '../lib/image'
import { useUserId } from '../lib/session'
import { Avatar, ErrorNotice } from './ui'

export function AvatarField({ label, name, path, save }: {
  label: string; name: string; path: string | null; save: (path: string) => Promise<unknown>
}) {
  const { t } = useI18n()
  const userId = useUserId()
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const image = await shrinkImage(file, 512).catch(() => { throw { message: 'unreadable', name: file.name } })
      await replaceAvatar(userId, image, save, path)
    },
  })
  const unreadable = (upload.error as { message?: string } | null)?.message === 'unreadable'
  return (
    <div>
      <p className="mb-2 font-medium">{label}</p>
      <div className="flex items-center gap-4">
        <Avatar name={name} path={path} size="size-20 text-3xl" />
        <label className={`btn btn-secondary has-focus-visible:outline-3 ${upload.isPending ? 'opacity-55' : ''}`}>
          {upload.isPending ? t('common.loading') : t('account.changePhoto')}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={upload.isPending}
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) upload.mutate(file) }} />
        </label>
      </div>
      <div className="mt-2">
        {unreadable
          ? <p role="alert" className="text-ember">{t('error.imageType', { name: (upload.error as { name?: string }).name ?? '' })}</p>
          : <ErrorNotice error={upload.error} />}
      </div>
    </div>
  )
}
