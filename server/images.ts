import type { PrismaClient } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'

export async function normalizeImage(input: unknown, format: 'jpeg' | 'png', byteLimit: number) {
  if (!Buffer.isBuffer(input) || !input.length || input.length > byteLimit) return null
  try {
    const image = sharp(input, { failOn: 'warning', limitInputPixels: 8_000_000 })
    const metadata = await image.metadata()
    if (metadata.format !== format) return null
    if (format === 'png' && (metadata.width !== 256 || metadata.height !== 256 || metadata.pages && metadata.pages > 1)) return null
    const output = await (format === 'png' ? image.png() : image.autoOrient().jpeg({ quality: 85 })).toBuffer()
    return output.length <= byteLimit ? output : null
  } catch {
    return null
  }
}

export async function saveCommunityImage(db: PrismaClient, ownerId: string, input: Buffer, limit: number) {
  let jpeg: Buffer
  try {
    const image = sharp(input, { failOn: 'warning', limitInputPixels: 8_000_000 })
    const { format, pages } = await image.metadata()
    if (!format || !['jpeg', 'png', 'webp'].includes(format) || (pages ?? 1) > 1) return { status: 'invalid' } as const
    jpeg = await image.autoOrient().flatten({ background: '#fff' }).jpeg({ quality: 85 }).toBuffer()
  } catch {
    return { status: 'invalid' } as const
  }
  if (jpeg.length > limit) return { status: 'invalid' } as const
  const id = randomUUID()
  const rows = await db.$executeRaw`
    INSERT INTO "ChatImage" ("id", "ownerId", "data", "mime", "createdAt")
    SELECT ${id}, ${ownerId}, ${Uint8Array.from(jpeg)}, 'image/jpeg', ${new Date()}
    WHERE ${jpeg.length} + (SELECT COALESCE(SUM(length("data")), 0) FROM "ChatImage") <= ${128 * 1024 * 1024}
      AND ${jpeg.length} + (SELECT COALESCE(SUM(length("data")), 0) FROM "ChatImage" WHERE "ownerId" = ${ownerId}) <= ${16 * 1024 * 1024}
  `
  return rows ? { status: 'saved', id } as const : { status: 'full' } as const
}
