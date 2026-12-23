/** Shrinks a photo in the browser before upload, so pages stay fast on mobile connections. */
export async function shrinkImage(file: File, maxSide: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('canvas unavailable')
  // JPEG has no transparency, so give transparent logos a white background.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.82))
  // Safari cannot encode WebP and silently returns PNG instead.
  const webp = await encode('image/webp')
  const result = webp?.type === 'image/webp' ? webp : await encode('image/jpeg')
  if (!result) throw new Error('image encoding failed')
  return result
}
