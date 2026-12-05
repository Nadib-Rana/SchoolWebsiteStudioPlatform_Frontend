/**
 * Client-side image resizer & compressor using the native browser Canvas API.
 * Shrinks multi-megabyte raster images (JPEG/PNG/WebP) to lightweight WebP/JPEG
 * before uploading to storage, while leaving PDFs, SVGs, GIFs, and tiny files untouched.
 */
export interface CompressImageOptions {
  maxDimension?: number
  quality?: number
  preferredMime?: 'image/webp' | 'image/jpeg'
  minSizeBytes?: number
  skip?: boolean
}

const COMPRESSIBLE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
])

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), mime, quality))
}

export async function compressImageFile(
  file: File,
  options: CompressImageOptions = {},
): Promise<File> {
  if (
    options.skip ||
    typeof window === 'undefined' ||
    !COMPRESSIBLE_TYPES.has((file.type || '').toLowerCase())
  ) {
    return file
  }

  const minSizeBytes = options.minSizeBytes ?? 80 * 1024
  if (file.size <= minSizeBytes) {
    return file
  }

  const maxDimension = options.maxDimension ?? 1920
  const quality = options.quality ?? 0.82
  const targetMime = options.preferredMime ?? 'image/webp'

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = reject
      image.src = objectUrl
    })

    const naturalW = img.naturalWidth || img.width || 1
    const naturalH = img.naturalHeight || img.height || 1
    const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH))
    const width = Math.max(1, Math.round(naturalW * scale))
    const height = Math.max(1, Math.round(naturalH * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    if (targetMime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
    }
    ctx.drawImage(img, 0, 0, width, height)

    let blob = await canvasToBlob(canvas, targetMime, quality)

    // Some browsers silently fall back to PNG when WebP encoding is unsupported; retry as JPEG.
    if (targetMime === 'image/webp' && (!blob || blob.type !== 'image/webp')) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0, width, height)
      blob = await canvasToBlob(canvas, 'image/jpeg', quality)
    }

    if (!blob || blob.size >= file.size) {
      return file
    }

    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image'
    return new File([blob], `${baseName}.${ext}`, {
      type: blob.type,
      lastModified: Date.now(),
    })
  } catch {
    return file
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

