import { PrismaClient } from '@prisma/client'
import { cloudDatabase } from '../server/cloud-db'
import { hashPassword } from '../server/auth'

const password = process.env.PINEVERSE_ADMIN_PASSWORD
if (!password || !password.trim() || password.length < 14 || password.length > 256) {
  throw new Error('请通过 PINEVERSE_ADMIN_PASSWORD 提供 14 至 256 字符的密码')
}
const db = process.env.TURSO_DATABASE_URL ? cloudDatabase() : new PrismaClient()
try {
  const passwordHash = await hashPassword(password)
  await db.$transaction([
    db.admin.upsert({ where: { id: 1 }, create: { id: 1, passwordHash }, update: { passwordHash } }),
    db.session.deleteMany(),
  ])
  console.log('管理员密码已设置，旧会话已清除')
} finally {
  await db.$disconnect()
}
