import { readFile } from 'node:fs/promises'
import { PrismaClient } from '@prisma/client'
import { importDrafts } from '../server/import-drafts'

const path = process.argv[2]
if (!path) throw new Error('用法 npm run import:ocs -- 文件.json')
const db = new PrismaClient()
try {
  const data = JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''))
  console.log(`新增 ${await importDrafts(db, data)} 条草稿`)
} finally {
  await db.$disconnect()
}
