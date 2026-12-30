import { mimeTypeForFormat, resolveOutputFormat } from './format'
import { computeTargetSize } from './sizing'
import {
  ImageCompressionError,
  type CompressionResult,
  type CompressionSettings,
  type ImageFormat,
} from './types'

async function decodeImage(source: Blob): Promise<ImageBitmap> {
  try {
    // Browsers apply EXIF orientation during decode, and the resulting bitmap
    // contains pixels only — EXIF/GPS metadata is dropped inherently.
    return await createImageBitmap(source, { imageOrientation: 'from-image' })
  } catch {
    throw new ImageCompressionError('无法解码图片，文件可能已损坏或格式不受支持')
  }
}

function rasterize(bitmap: ImageBitmap, width: number, height: number): ImageData {
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new ImageCompressionError('无法创建画布上下文')
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(bitmap, 0, 0, width, height)
  return context.getImageData(0, 0, width, height)
}

async function encodeImage(
  image: ImageData,
  format: ImageFormat,
  quality: number,
): Promise<ArrayBuffer> {
  switch (format) {
    case 'jpeg': {
      const { default: encode } = await import('@jsquash/jpeg/encode')
      return encode(image, { quality })
    }
    case 'webp': {
      const { default: encode } = await import('@jsquash/webp/encode')
      return encode(image, { quality })
    }
    case 'png': {
      const { default: encode } = await import('@jsquash/png/encode')
      const png = await encode(image)
      const { default: optimise } = await import('@jsquash/oxipng/optimise')
      return optimise(png, { level: 2 })
    }
  }
}

/**
 * Decode an input image, apply optional size limits and encode it into the
 * requested output format, all in-memory. Never upscales; metadata is dropped.
 */
export async function processImage(
  source: Blob,
  inputFormat: ImageFormat,
  settings: CompressionSettings,
): Promise<CompressionResult> {
  const outputFormat = resolveOutputFormat(settings.format, inputFormat)
  const bitmap = await decodeImage(source)
  try {
    const target = computeTargetSize(bitmap.width, bitmap.height, {
      maxWidth: settings.maxWidth,
      maxHeight: settings.maxHeight,
    })
    const imageData = rasterize(bitmap, target.width, target.height)
    const buffer = await encodeImage(imageData, outputFormat, settings.quality)
    const blob = new Blob([buffer], { type: mimeTypeForFormat(outputFormat) })
    return {
      blob,
      size: blob.size,
      width: target.width,
      height: target.height,
      format: outputFormat,
    }
  } finally {
    bitmap.close()
  }
}
