import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { PrismaClient } from '@prisma/client'
import { visitor } from './visitors.js'

type Notify = {
  visitorId: string
  actorId?: string | null
  actorName?: string
  kind: string
  title: string
  body?: string
  link?: string
}

/* 写一条站内通知；自己给自己触发的动作不记 */
export async function notify(db: PrismaClient, data: Notify) {
  if (!data.visitorId || (data.actorId && data.actorId === data.visitorId)) return
  await db.notification.create({
    data: {
      visitorId: data.visitorId,
      actorId: data.actorId ?? null,
      actorName: data.actorName ?? '',
      kind: data.kind,
      title: data.title,
      body: data.body ?? '',
      link: data.link ?? '',
    },
  })
  /* 每个用户只保留最近的 200 条 */
  const extra = await db.notification.findMany({
    where: { visitorId: data.visitorId },
    select: { id: true },
    orderBy: { createdAt: 'desc' },
    skip: 200,
  })
  if (extra.length) await db.notification.deleteMany({ where: { id: { in: extra.map(row => row.id) } } })
}

const shape = (row: { id: string; kind: string; title: string; body: string; link: string; read: boolean; actorName: string; createdAt: Date }) => ({
  id: row.id, kind: row.kind, title: row.title, body: row.body, link: row.link,
  read: row.read, actor: row.actorName, createdAt: row.createdAt,
})

export function notificationRoutes(app: FastifyInstance, db: PrismaClient) {
  app.get('/api/notifications', async (req: FastifyRequest, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const [rows, unread] = await Promise.all([
      db.notification.findMany({
        where: { visitorId: me.id }, orderBy: { createdAt: 'desc' }, take: 60,
      }),
      db.notification.count({ where: { visitorId: me.id, read: false } }),
    ])
    return { unread, items: rows.map(shape) }
  })

  /* 顶栏红点只取未读数，轮询用 */
  app.get('/api/notifications/unread', async (req: FastifyRequest, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const [unread, messages] = await Promise.all([
      db.notification.count({ where: { visitorId: me.id, read: false } }),
      db.message.count({ where: { toId: me.id, read: false } }),
    ])
    return { unread, messages, total: unread + messages }
  })

  app.post<{ Body: { ids?: string[] } | undefined }>('/api/notifications/read', {
    schema: { body: { type: 'object', additionalProperties: false, properties: {
      ids: { type: 'array', maxItems: 200, items: { type: 'string' } },
    } } },
  }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const ids = req.body?.ids
    await db.notification.updateMany({
      where: { visitorId: me.id, read: false, ...(ids?.length ? { id: { in: ids } } : {}) },
      data: { read: true },
    })
    return reply.code(204).send()
  })

  app.delete('/api/notifications', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    await db.notification.deleteMany({ where: { visitorId: me.id, read: true } })
    return reply.code(204).send()
  })
}
