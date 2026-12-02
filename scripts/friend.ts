import { PrismaClient } from '@prisma/client'
import { cloudDatabase } from '../server/cloud-db'
import { hashPassword } from '../server/auth'

const name = (process.argv[2] ?? '').normalize('NFKC').toLowerCase()
const password = process.env.PINE_FRIEND_PASSWORD ?? ''
if (!/^[\p{L}\p{N}_-]{2,24}$/u.test(name) || password.length < 12 || password.length > 128) {
  throw new Error('Set PINE_FRIEND_PASSWORD and supply a valid 2–24 character username.')
}
const db = process.env.TURSO_DATABASE_URL ? cloudDatabase() : new PrismaClient()
try {
  await db.visitor.create({ data: { name, passwordHash: await hashPassword(password), publicFollowing: true, publicFollowers: true, publicHistory: true } })
  console.log('Created visitor account: ' + name)
} catch (error) {
  if ((error as { code?: string }).code === 'P2002') throw new Error('Visitor username is already in use.')
  throw error
} finally {
  await db.$disconnect()
}
