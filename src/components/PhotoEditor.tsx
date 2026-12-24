import { ImagePlus, X } from 'lucide-react'
import { useState } from 'react'
import { addListingImage, moveListingImage, publicUrl, removeListingImage, type ListingTable } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { shrinkImage } from '../lib/image'
import type { Media } from '../lib/types'
import { sortedMedia } from './Cards'

const MAX_PHOTOS = 20
export type Photo = { key: string; url: string; saved?: Media; blob?: Blob }

export const toPhotos = (media: Media[]): Photo[] =>
  sortedMedia(media).map((m) => ({ key: m.id, url: publicUrl('listing-images', m.storage_path), saved: m }))

/**
 * Makes the stored photos match the editor. `onSaved` runs after each upload, so a retry
 * after a network failure sends only the photos that are still missing.
 */
export async function syncPhotos(
  table: ListingTable, listingId: string, userId: string, original: Media[], photos: Photo[],
  onSaved: (key: string, media: Media) => void,
) {
  const kept = new Set(photos.map((p) => p.saved?.id))
  for (const media of original) if (!kept.has(media.id)) await removeListingImage(media)
  for (const [position, photo] of photos.entries()) {
    if (photo.blob && !photo.saved) onSaved(photo.key, await addListingImage(table, listingId, userId, photo.blob, position))
    else if (photo.saved && photo.saved.position !== position) await moveListingImage(photo.saved.id, position)
  }
}

export function PhotoEditor({ photos, onChange }: { photos: Photo[]; onChange: (photos: Photo[]) => void }) {
  const { t, number } = useI18n()
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const add = async (files: File[]) => {
    setBusy(true)
    const problems: string[] = []
    const added: Photo[] = []
    for (const file of files) {
      if (photos.length + added.length >= MAX_PHOTOS) {
        problems.push(t('error.tooManyImages'))
        break
      }
      try {
        const blob = await shrinkImage(file, 1920)
        added.push({ key: crypto.randomUUID(), url: URL.createObjectURL(blob), blob })
      } catch {
        problems.push(t('error.imageType', { name: file.name }))
      }
    }
    setErrors(problems)
    setBusy(false)
    onChange([...photos, ...added])
  }

  return (
    <div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {photos.map((photo, i) => (
          <li key={photo.key} className="group relative aspect-[4/3] overflow-hidden rounded-lg bg-salt">
            <img src={photo.url} alt={t('listing.photo', { n: number(i + 1), total: number(photos.length) })} className="size-full object-cover" />
            <button type="button" aria-label={t('form.removePhoto')} className="btn absolute end-1.5 top-1.5 size-9 min-h-9 bg-white p-0 text-ember"
              onClick={() => onChange(photos.filter((p) => p !== photo))}><X /></button>
            {i === 0
              ? <span className="badge absolute bottom-1.5 start-1.5 bg-ink/80 text-white">{t('form.cover')}</span>
              : <button type="button" className="badge absolute bottom-1.5 start-1.5 bg-white text-ink"
                  onClick={() => onChange([photo, ...photos.filter((p) => p !== photo)])}>{t('form.makeCover')}</button>}
          </li>
        ))}
        {photos.length < MAX_PHOTOS && (
          <li>
            <label className="grid aspect-[4/3] cursor-pointer place-items-center content-center gap-1 rounded-lg border-2 border-dashed border-line text-center text-sea hover:border-sea has-focus-visible:outline-3">
              <ImagePlus className="size-7" aria-hidden />{busy ? t('common.loading') : t('form.addPhotos')}
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} className="sr-only"
                onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void add(files) }} />
            </label>
          </li>
        )}
      </ul>
      <p className="mt-2 text-sm text-muted">{t('form.photosHint')}</p>
      {errors.map((error) => <p key={error} role="alert" className="mt-1 text-sm text-ember">{error}</p>)}
    </div>
  )
}
