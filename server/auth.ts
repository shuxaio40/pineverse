import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
export const digest = (value: string) => createHash('sha256').update(value).digest('hex')

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const key = await derive(password, salt, 64) as Buffer
  return salt + ':' + key.toString('hex')
}

export async function verifyPassword(password: string, stored?: string) {
  const [salt, hash] = (stored ?? '00000000000000000000000000000000:' + '00'.repeat(64)).split(':')
  const key = await derive(password, salt, 64) as Buffer
  return timingSafeEqual(key, Buffer.from(hash, 'hex')) && Boolean(stored)
}
