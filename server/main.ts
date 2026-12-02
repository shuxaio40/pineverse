import { PrismaClient } from '@prisma/client'
import serveStatic from '@fastify/static'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'

const db = new PrismaClient()
const adminAccessCode = process.env.PINE_ACCESS_CODE || ''
if (adminAccessCode.length < 16 || adminAccessCode.length > 64) throw new Error('PINE_ACCESS_CODE must contain 16 to 64 characters')
const port = Number(process.env.PINE_PORT || '4173')
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PINE_PORT')
const app = createApp(db, adminAccessCode, port, undefined, process.env.PINE_PUBLIC_ORIGIN, true, process.env.PINE_ADMIN_VISITOR_ID, process.env.PINE_FRIEND_GATE_PASSWORD)
app.register(serveStatic, { root: fileURLToPath(new URL('../dist/', import.meta.url)) })
app.addHook('onClose', () => db.$disconnect())
app.setNotFoundHandler((req, reply) => {
  if (process.env.PINE_PUBLIC_ORIGIN && req.headers.host === new URL(process.env.PINE_PUBLIC_ORIGIN).host && /^\/admin(?:[/?]|$)/i.test(req.url)) {
    return reply.code(404).send()
  }
  if (req.method === 'GET' && /^\/(?:admin|me|privacy|appearance|oc|quiz|forum|messages|calendar|about|characters(?:\/[a-f0-9-]{36})?)\/?$/.test(req.url.split('?')[0])) {
    return reply.sendFile('index.html')
  }
  return reply.code(404).send({ message: '找不到页面' })
})
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void app.close() })
try {
  await db.$connect()
  await app.listen({ host: '127.0.0.1', port })
  console.log('松界 PineVerse · http://127.0.0.1:' + port)
} catch (error) {
  console.error(error)
  await app.close()
  process.exitCode = 1
}


