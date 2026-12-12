import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { PHOTO_FILE_PATTERN, PHOTO_SCHEME } from '@shared/ipc'
import { nativeImage, net, protocol } from 'electron'

/** Lado del cuadrado en el que se guardan las fotos. */
export const PHOTO_SIZE = 512
const JPEG_QUALITY = 85

export class PhotoError extends Error {}

/** Recorta al cuadrado central, reduce a PHOTO_SIZE y guarda en JPEG. Devuelve el nombre del archivo. */
export function savePhoto(dir: string, personId: string, bytes: Uint8Array): string {
  const image = nativeImage.createFromBuffer(Buffer.from(bytes))
  if (image.isEmpty()) throw new PhotoError('Formato de imagen no soportado (usa PNG o JPEG).')
  const { width, height } = image.getSize()
  const side = Math.min(width, height)
  const square = image
    .crop({
      x: Math.floor((width - side) / 2),
      y: Math.floor((height - side) / 2),
      width: side,
      height: side,
    })
    .resize({ width: PHOTO_SIZE, height: PHOTO_SIZE, quality: 'best' })
  mkdirSync(dir, { recursive: true })
  const safeId = personId.replace(/[^a-zA-Z0-9-]/g, '')
  const name = `${safeId}-${Date.now()}.jpg`
  writeFileSync(join(dir, name), square.toJPEG(JPEG_QUALITY))
  return name
}

/** Debe llamarse antes de `app.whenReady()`. */
export function registerPhotoScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: PHOTO_SCHEME, privileges: { standard: true, secure: true } },
  ])
}

/** sg-photo://p/<archivo>: solo nombres generados por savePhoto, nunca rutas. */
export function handlePhotoProtocol(dir: string): void {
  protocol.handle(PHOTO_SCHEME, (request) => {
    const name = decodeURIComponent(new URL(request.url).pathname.replace(/^\//, ''))
    if (!PHOTO_FILE_PATTERN.test(name)) return new Response('No encontrado', { status: 404 })
    return net.fetch(pathToFileURL(join(dir, name)).toString())
  })
}
