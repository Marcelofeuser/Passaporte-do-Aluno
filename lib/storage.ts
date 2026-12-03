import { createReadStream } from 'node:fs'
import { mkdir, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { del, get, put } from '@vercel/blob'
import { logger } from '@/lib/logger'

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export const DOCUMENT_TYPES = [...IMAGE_TYPES, 'application/pdf'] as const

const EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
}

export class UploadError extends Error {}

export type StoredFileResult =
  | { status: 304; etag: string }
  | { status: 200; stream: ReadableStream<Uint8Array>; contentType: string; etag: string }

function hasVercelBlob() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim())
}

function getLocalStorageRoot() {
  return path.resolve(/* turbopackIgnore: true */ process.env.STORAGE_DIR || path.join(process.cwd(), '.storage'))
}

function resolveLocalFilePath(pathname: string) {
  const root = getLocalStorageRoot()
  const fullPath = path.resolve(/* turbopackIgnore: true */ root, pathname)
  if (!fullPath.startsWith(`${root}${path.sep}`)) {
    throw new Error('Invalid storage path')
  }
  return fullPath
}

function guessContentType(pathname: string) {
  const ext = path.extname(pathname).toLowerCase()
  return MIME_BY_EXT[ext] ?? 'application/octet-stream'
}

export function getUploadedFile(formData: FormData, field: string): File | null {
  const value = formData.get(field)
  return value instanceof File && value.size > 0 ? value : null
}

/**
 * Valida e grava um arquivo privado sob `schools/<schoolId>/<folder>/`
 * usando Vercel Blob privado (produção) ou diretório local (desenvolvimento sem token).
 * O prefixo da escola é o que a rota de download usa para autorizar o acesso.
 */
export async function storeSchoolFile(
  file: File,
  opts: { schoolId: string; folder: string; allowed: readonly string[]; maxBytes: number },
) {
  if (!opts.allowed.includes(file.type)) throw new UploadError('Formato de arquivo não permitido.')
  if (file.size > opts.maxBytes) {
    throw new UploadError(`Arquivo muito grande (máx. ${Math.round(opts.maxBytes / 1024 / 1024)} MB).`)
  }
  const pathname = `schools/${opts.schoolId}/${opts.folder}/${crypto.randomUUID()}.${EXT[file.type]}`

  if (hasVercelBlob()) {
    const blob = await put(pathname, file, { access: 'private', contentType: file.type })
    return { pathname: blob.pathname, contentType: file.type, size: file.size }
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const targetPath = resolveLocalFilePath(pathname)
  await mkdir(path.dirname(targetPath), { recursive: true })
  await writeFile(targetPath, buffer)
  return { pathname, contentType: file.type, size: file.size }
}

/**
 * Lê um arquivo privado do Vercel Blob (produção) ou do disco local (dev).
 */
export async function readStoredFile(
  pathname: string,
  ifNoneMatch?: string,
): Promise<StoredFileResult | null> {
  if (hasVercelBlob()) {
    const result = await get(pathname, {
      access: 'private',
      ifNoneMatch,
    })
    if (!result) return null
    if (result.statusCode === 304) {
      return { status: 304, etag: result.blob.etag }
    }
    return {
      status: 200,
      stream: result.stream,
      contentType: result.blob.contentType || guessContentType(pathname),
      etag: result.blob.etag,
    }
  }

  const targetPath = resolveLocalFilePath(pathname)
  try {
    const info = await stat(/* turbopackIgnore: true */ targetPath)
    if (!info.isFile()) return null
    const etag = `W/"${info.size}-${Math.trunc(info.mtimeMs)}"`
    if (ifNoneMatch && ifNoneMatch === etag) {
      return { status: 304, etag }
    }
    const stream = Readable.toWeb(
      createReadStream(/* turbopackIgnore: true */ targetPath),
    ) as ReadableStream<Uint8Array>
    return {
      status: 200,
      stream,
      contentType: guessContentType(pathname),
      etag,
    }
  } catch (error) {
    const err = error as NodeJS.ErrnoException
    if (err.code === 'ENOENT') return null
    throw error
  }
}

export async function removeStoredFile(pathname: string | null | undefined) {
  if (!pathname) return
  try {
    if (hasVercelBlob()) {
      await del(pathname)
    } else {
      const targetPath = resolveLocalFilePath(pathname)
      await rm(targetPath, { force: true })
    }
  } catch (error) {
    logger.warn('storage.delete_failed', { pathname, error })
  }
}

export function fileUrl(pathname: string) {
  return `/api/files?pathname=${encodeURIComponent(pathname)}`
}
