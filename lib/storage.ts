import { createReadStream } from 'node:fs'
import { mkdir, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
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

interface S3Config {
  bucket: string
  endpoint?: string
  region: string
  accessKeyId: string
  secretAccessKey: string
}

let cachedS3Client: S3Client | null = null
let cachedS3Key: string | null = null

function getS3Config(): S3Config | null {
  const bucket = process.env.STORAGE_BUCKET || process.env.S3_BUCKET || process.env.BUCKET
  const accessKeyId =
    process.env.STORAGE_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY_ID || process.env.ACCESS_KEY_ID
  const secretAccessKey =
    process.env.STORAGE_SECRET_ACCESS_KEY || process.env.S3_SECRET_ACCESS_KEY || process.env.SECRET_ACCESS_KEY
  if (!bucket || !accessKeyId || !secretAccessKey) return null

  return {
    bucket,
    endpoint: process.env.STORAGE_ENDPOINT || process.env.S3_ENDPOINT || process.env.ENDPOINT || undefined,
    region: process.env.STORAGE_REGION || process.env.S3_REGION || process.env.REGION || 'auto',
    accessKeyId,
    secretAccessKey,
  }
}

function getS3Client(config: S3Config) {
  const key = `${config.bucket}|${config.endpoint ?? ''}|${config.region}|${config.accessKeyId}`
  if (!cachedS3Client || cachedS3Key !== key) {
    cachedS3Client = new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      forcePathStyle: Boolean(config.endpoint),
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    })
    cachedS3Key = key
  }
  return cachedS3Client
}

function getLocalStorageRoot() {
  return path.resolve(
    /* turbopackIgnore: true */
    process.env.STORAGE_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(process.cwd(), '.storage'),
  )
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
 * usando Railway Storage Bucket (S3) quando configurado ou Railway Volume/disco local.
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
  const buffer = Buffer.from(await file.arrayBuffer())

  const s3 = getS3Config()
  if (s3) {
    const client = getS3Client(s3)
    await client.send(
      new PutObjectCommand({
        Bucket: s3.bucket,
        Key: pathname,
        Body: buffer,
        ContentType: file.type,
      }),
    )
  } else {
    const targetPath = resolveLocalFilePath(pathname)
    await mkdir(path.dirname(targetPath), { recursive: true })
    await writeFile(targetPath, buffer)
  }

  return { pathname, contentType: file.type, size: file.size }
}

/**
 * Lê um arquivo privado do Railway Storage Bucket (S3) ou do Railway Volume/disco local.
 */
export async function readStoredFile(
  pathname: string,
  ifNoneMatch?: string,
): Promise<StoredFileResult | null> {
  const s3 = getS3Config()
  if (s3) {
    const client = getS3Client(s3)
    try {
      const response = await client.send(
        new GetObjectCommand({
          Bucket: s3.bucket,
          Key: pathname,
          ...(ifNoneMatch ? { IfNoneMatch: ifNoneMatch } : {}),
        }),
      )
      if (!response.Body) return null
      const etag = response.ETag ?? `"${pathname}"`
      const stream = response.Body.transformToWebStream() as ReadableStream<Uint8Array>
      return {
        status: 200,
        stream,
        contentType: response.ContentType || guessContentType(pathname),
        etag,
      }
    } catch (error) {
      const err = error as { name?: string; $metadata?: { httpStatusCode?: number } }
      if (err.$metadata?.httpStatusCode === 304) {
        return { status: 304, etag: ifNoneMatch ?? '' }
      }
      if (err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) {
        return null
      }
      throw error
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
    const s3 = getS3Config()
    if (s3) {
      const client = getS3Client(s3)
      await client.send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: pathname }))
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
