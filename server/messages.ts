import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { PrismaClient } from '@prisma/client'
import { digest } from './auth.js'
import { mediaLimit } from './media.js'
import { isMutual, isBlocked } from './community.js'
import { saveCommunityImage } from './images.js'
import { notify } from './notifications.js'
import { levelTag } from './economy.js'

const tokenOf = (request: FastifyRequest) =>
  request.headers.cookie?.match(/(?:^|;\s*)pine_visitor=([a-f0-9]{64})(?:;|$)/)?.[1]

async function currentVisitor(db: PrismaClient, request: FastifyRequest) {
  const token = tokenOf(request)
  if (!token) return null
  const session = await db.visitorSession.findUnique({
    where: { tokenHash: digest(token) },
    select: { expiresAt: true, visitor: { select: { id: true, name: true } } },
  })
  return session && session.expiresAt > new Date() ? session.visitor : null
}

type Partner = { Params: { partner: string } }
type SendBody = { body: string; imageId: string | null; replyToId?: string }

export function messageRoutes(app: FastifyInstance, db: PrismaClient) {
  app.get<{ Querystring: { q?: string } }>('/api/messages/users', {
    schema: { querystring: { type: 'object', properties: { q: { type: 'string', maxLength: 24 } } } },
  }, async (req, reply) => {
    const me = await currentVisitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const query = req.query.q?.trim().normalize('NFKC').toLowerCase()
    if (req.query.q !== undefined && !query) return []
    const users = await db.visitor.findMany({
      where: { id: { not: me.id }, ...(query ? { name: { contains: query } } : {}) },
      select: { name: true }, orderBy: { name: 'asc' }, take: query ? 12 : 200,
    })
    return users.map(user => user.name)
  })

  app.get('/api/messages/conversations', async (req, reply) => {
    const me = await currentVisitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const all = await db.message.findMany({
      where: { OR: [{ fromId: me.id }, { toId: me.id }] },
      select: {
        fromId: true, toId: true, body: true, imageId: true, createdAt: true, read: true,
        from: { select: { name: true, lastActive: true, exp: true } }, to: { select: { name: true, lastActive: true, exp: true } },
      },
      orderBy: { createdAt: 'desc' }, take: 500,
    })
    const remarks = await db.follow.findMany({ where: { fromId: me.id, remark: { not: '' } },
      select: { remark: true, to: { select: { name: true } } } })
    const remarkMap = new Map(remarks.map(row => [row.to.name, row.remark]))
    const map = new Map<string, {
      id: string; name: string; remark: string; lastActive: string; level: number
      last: { body: string; imageId: string | null; createdAt: Date; outgoing: boolean }
      unread: boolean
    }>()
    for (const item of all) {
      const partnerId = item.fromId === me.id ? item.toId : item.fromId
      const partnerName = item.fromId === me.id ? item.to.name : item.from.name
      const existing = map.get(partnerId)
      if (existing) {
        if (!item.read && item.toId === me.id) existing.unread = true
        continue
      }
      const partner = item.fromId === me.id ? item.to : item.from
      map.set(partnerId, {
        id: partnerId, name: partnerName, remark: remarkMap.get(partnerName) ?? '',
        lastActive: partner.lastActive.toISOString(), level: levelTag(partner.exp).level,
        last: { body: item.body, imageId: item.imageId, createdAt: item.createdAt, outgoing: item.fromId === me.id },
        unread: !item.read && item.toId === me.id,
      })
    }
    return [...map.values()]
  })

  /* 聊天窗口顶部用的对方信息：备注与在线状态 */
  app.get<Partner>('/api/messages/partner/:partner', async (req, reply) => {
    const me = await currentVisitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const partner = await db.visitor.findUnique({ where: { name: req.params.partner },
      select: { id: true, name: true, lastActive: true, exp: true } })
    if (!partner || partner.id === me.id) return reply.code(404).send()
    const follow = await db.follow.findUnique({ where: { fromId_toId: { fromId: me.id, toId: partner.id } }, select: { remark: true } })
    const reverse = await db.follow.findUnique({ where: { fromId_toId: { fromId: partner.id, toId: me.id } }, select: { fromId: true } })
    return { name: partner.name, remark: follow && reverse ? follow.remark : '',
      level: levelTag(partner.exp).level,
      lastActive: partner.lastActive.toISOString(), isFriend: Boolean(follow && reverse) }
  })

  /* 轻提示用：最近一条未读私信，只返回一条，避免打扰 */
  app.get('/api/messages/latest', async (req, reply) => {
    const me = await currentVisitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    return db.message.findFirst({
      where: { toId: me.id, read: false },
      select: { id: true, body: true, imageId: true, createdAt: true, from: { select: { name: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    })
  })

  app.get<Partner>('/api/messages/:partner', async (req, reply) => {
    const me = await currentVisitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const partner = await db.visitor.findUnique({ where: { name: req.params.partner }, select: { id: true, name: true } })
    if (!partner || partner.id === me.id) return reply.code(404).send({ message: '找不到这位用户' })
    const messages = await db.message.findMany({
      where: { OR: [
        { fromId: me.id, toId: partner.id },
        { fromId: partner.id, toId: me.id },
      ] },
      select: { id: true, body: true, imageId: true, createdAt: true, fromId: true, replyToId: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 300,
    })
    await db.message.updateMany({ where: { id: { in: messages.map(item => item.id) }, fromId: partner.id, toId: me.id, read: false }, data: { read: true } })
    /* 引用回复：被引用的那条可能已经翻出 300 条之外，单独查一次 */
    const quotedIds = [...new Set(messages.map(item => item.replyToId).filter(Boolean))]
    const quoted = quotedIds.length
      ? await db.message.findMany({
        where: { id: { in: quotedIds }, OR: [
          { fromId: me.id, toId: partner.id }, { fromId: partner.id, toId: me.id },
        ] },
        select: { id: true, body: true, imageId: true, fromId: true },
      })
      : []
    const quoteMap = new Map(quoted.map(item => [item.id, item]))
    return messages.reverse().map(item => {
      const source = quoteMap.get(item.replyToId)
      return {
        id: item.id, body: item.body, imageId: item.imageId, createdAt: item.createdAt,
        outgoing: item.fromId === me.id,
        replyTo: source ? {
          id: source.id, body: source.body, imageId: source.imageId,
          outgoing: source.fromId === me.id, author: source.fromId === me.id ? me.name : partner.name,
        } : null,
      }
    })
  })

  app.post<Partner & { Body: SendBody }>('/api/messages/:partner', {
    schema: { body: { type: 'object', required: [], additionalProperties: false, properties: {
      body: { type: 'string', maxLength: 2000 },
      imageId: { type: 'string', nullable: true },
      replyToId: { type: 'string', minLength: 8, maxLength: 64 },
    } } },
  }, async (req, reply) => {
    const me = await currentVisitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const body = (req.body.body || '').trim()
    const imageId = req.body.imageId || null
    if (!body && !imageId) return reply.code(400).send({ message: '消息内容不能为空' })
    if (imageId) {
      const image = await db.chatImage.findFirst({ where: { id: imageId, ownerId: me.id }, select: { id: true } })
      if (!image) return reply.code(400).send({ message: '图片不存在' })
    }
    const partner = await db.visitor.findUnique({ where: { name: req.params.partner }, select: { id: true } })
    if (!partner || partner.id === me.id) return reply.code(404).send({ message: '找不到这位用户' })
    /* 引用回复：只能引用这个会话里的消息 */
    const quote = req.body.replyToId
      ? await db.message.findFirst({
        where: { id: req.body.replyToId, OR: [
          { fromId: me.id, toId: partner.id }, { fromId: partner.id, toId: me.id },
        ] },
        select: { id: true },
      })
      : null
    if (req.body.replyToId && !quote) return reply.code(400).send({ message: '引用不了这条消息' })
    const created = await db.$transaction(async tx => {
      if (await isBlocked(tx, me.id, partner.id)) return null
      const approved = await isMutual(tx, me.id, partner.id) || Boolean(await tx.communityAction.findFirst({
        where: { kind: 'accept', OR: [{ actor: me.id, target: partner.id }, { actor: partner.id, target: me.id }] },
      }))
      if (!approved) {
        if (imageId || await tx.message.findFirst({ where: { fromId: me.id, toId: partner.id }, select: { id: true } })) return null
        const claimed = await tx.communityAction.createMany({ data: [{ actor: me.id, target: partner.id, kind: 'intro' }] }).catch(error => {
          if (error.code === 'P2002') return { count: 0 }
          throw error
        })
        if (!claimed.count) return null
      }
      return tx.message.create({ data: { fromId: me.id, toId: partner.id, body, imageId, read: false,
        replyToId: quote?.id ?? '' }, select: { id: true } })
    })
    if (!created) return reply.code(403).send({ message: '当前不能继续发送。陌生人只能发一条文字，等待对方接受。' })
    await notify(db, {
      visitorId: partner.id, actorId: me.id, actorName: me.name, kind: 'message',
      title: me.name + ' 给你发来私信',
      body: imageId && !body ? '[图片]' : body.slice(0, 80),
      link: '/messages?with=' + encodeURIComponent(me.name),
    })
    return reply.code(201).send(created)
  })

  /* 自己的私信自己删：只在发送者这一侧删除，对方的会话不受影响 */
  app.delete<{ Params: { id: string } }>('/api/messages/message/:id', async (req, reply) => {
    const me = await currentVisitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const removed = await db.message.deleteMany({ where: { id: req.params.id, fromId: me.id } })
    if (!removed.count) return reply.code(404).send({ message: '只能删除自己发出的消息' })
    /* 别人引用了这条消息也无所谓：引用块会退化成「原消息已删除」 */
    await db.message.updateMany({ where: { replyToId: req.params.id }, data: { replyToId: '' } })
    return reply.code(204).send()
  })

  app.post<{ Body: Buffer }>('/api/messages/image', {
    config: { rawBody: true },
  }, async (req, reply) => {
    const me = await currentVisitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const recipient = typeof req.query === 'object' && req.query && 'to' in req.query ? req.query.to : undefined
    const target = typeof recipient === 'string' ? await db.visitor.findUnique({ where: { name: recipient }, select: { id: true } }) : null
    if (!target || target.id === me.id || await isBlocked(db, me.id, target.id) ||
      (!await isMutual(db, me.id, target.id) && !await db.communityAction.findFirst({
        where: { kind: 'accept', OR: [{ actor: me.id, target: target.id }, { actor: target.id, target: me.id }] },
      }))) return reply.code(403).send({ message: '互相关注或对方接受聊天后才可以发送图片' })
    const contentType = (req.headers['content-type'] || '').split(';')[0].trim()
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(contentType)) {
      return reply.code(415).send({ message: '仅支持 JPG、PNG、WebP 图片' })
    }
    if (!Buffer.isBuffer(req.body) || req.body.length > mediaLimit) {
      return reply.code(413).send({ message: '图片过大' })
    }
    const saved = await saveCommunityImage(db, me.id, req.body, mediaLimit)
    if (saved.status === 'invalid') return reply.code(400).send({ message: '图片格式无效' })
    if (saved.status === 'full') return reply.code(413).send({ message: '配图存储空间不足' })
    return reply.code(201).send({ id: saved.id })
  })

  app.get<{ Params: { id: string } }>('/api/messages/image/:id', async (req, reply) => {
    const me = await currentVisitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const allowed = await db.message.findFirst({
      where: { imageId: req.params.id, OR: [{ fromId: me.id }, { toId: me.id }] },
      select: { id: true },
    })
    const image = await db.chatImage.findFirst({ where: { id: req.params.id, ...(allowed ? {} : { ownerId: me.id }) }, select: { data: true, mime: true } })
    if (!image) return reply.code(404).send({ message: '找不到图片' })
    return reply.type(image.mime).send(image.data)
  })
}
