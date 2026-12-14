/**
 * Lightweight client-side image compression before network upload.
 * Reduces typical 3–8 MB smartphone photos to ~80–160 KB JPEG so uploads
 * succeed reliably on 2G/3G networks in regional POSTA branches.
 */

export interface CompressOptions {
  maxDimension?: number
  quality?: number
  minSizeBytes?: number
}

const COMPRESSIBLE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])

export async function compressImageIfNeeded(
  file: File,
  options: CompressOptions = {}
): Promise<File> {
  const { maxDimension = 1280, quality = 0.76, minSizeBytes = 140 * 1024 } = options

  if (!file || !COMPRESSIBLE_TYPES.has((file.type || '').toLowerCase())) {
    return file
  }
  if (file.size <= minSizeBytes) {
    return file
  }
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return file
  }

  let objectUrl: string | null = null
  try {
    objectUrl = URL.createObjectURL(file)
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Image decode failed'))
      el.src = objectUrl!
    })

    const srcW = img.naturalWidth || img.width
    const srcH = img.naturalHeight || img.height
    if (!srcW || !srcH) return file

    let targetW = srcW
    let targetH = srcH
    if (srcW > maxDimension || srcH > maxDimension) {
      if (srcW >= srcH) {
        targetW = maxDimension
        targetH = Math.max(1, Math.round((srcH * maxDimension) / srcW))
      } else {
        targetH = maxDimension
        targetW = Math.max(1, Math.round((srcW * maxDimension) / srcH))
      }
    }

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    // Fill white background before JPEG encoding (in case of transparent PNG)
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, targetW, targetH)
    ctx.drawImage(img, 0, 0, targetW, targetH)

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
    )

    if (!blob || blob.size >= file.size) {
      return file
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo'
    return new File([blob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    })
  } catch {
    // Graceful fallback: never block an upload if canvas compression fails
    return file
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  }
}

export async function compressFormDataImages(
  formData: FormData,
  options: CompressOptions = {}
): Promise<FormData> {
  const next = new FormData()
  const entries = Array.from(formData.entries())
  for (const [key, value] of entries) {
    if (value instanceof File) {
      const optimized = await compressImageIfNeeded(value, options)
      next.append(key, optimized, optimized.name)
    } else {
      next.append(key, value)
    }
  }
  return next
}
