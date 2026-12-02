import type { PrismaClient } from '@prisma/client'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { normalizeImage } from './images.js'

const folder = fileURLToPath(new URL('../prisma/avatars/', import.meta.url))
const validId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
export const avatarLimit = 512 * 1024

export async function readAvatar(db: PrismaClient, id: string) {
  if (!validId.test(id)) return null
  if (process.env.TURSO_DATABASE_URL) {
    const row = await db.characterAvatar.findUnique({ where: { characterId: id } })
    return row ? Buffer.from(row.data) : null
  }
  try { return await readFile(join(folder, id + '.png')) }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export async function removeAvatar(db: PrismaClient, id: string) {
  if (!validId.test(id)) return
  if (process.env.TURSO_DATABASE_URL) return
  await rm(join(folder, id + '.png'), { force: true })
}

export async function saveAvatar(db: PrismaClient, id: string, image: Buffer) {
  if (!validId.test(id)) return false
  const normalized = await normalizeImage(image, 'png', avatarLimit)
  if (!normalized) return false
  if (process.env.TURSO_DATABASE_URL) {
    const data = Uint8Array.from(normalized)
    await db.characterAvatar.upsert({ where: { characterId: id }, create: { characterId: id, data }, update: { data } })
    return true
  }
  await mkdir(folder, { recursive: true })
  const temporary = join(folder, randomUUID() + '.tmp')
  try {
    await writeFile(temporary, normalized, { flag: 'wx' })
    await rename(temporary, join(folder, id + '.png'))
  } finally {
    await rm(temporary, { force: true })
  }
  return true
}
