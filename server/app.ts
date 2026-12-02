import { friendAccess } from './friend-access.js'
import { adminForumRoutes, forumRoutes } from './forum.js'
import { messageRoutes } from './messages.js'
import { notificationRoutes } from './notifications.js'
import { mediaLimit, mediaRoutes } from './media.js'
import { ocRoutes } from './oc.js'
import { economyRoutes } from './economy.js'
import { quizRoutes } from './quiz.js'
import { communityRoutes, adminReports } from './community.js'
import { rankingRoutes } from './ranking.js'
import { siteRoutes } from './site.js'
import { visitor, visitorRoutes } from './visitors.js'
import { adminContent, publicContent } from './content.js'
import Fastify from 'fastify'
import type { PrismaClient } from '@prisma/client'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { digest, verifyPassword } from './auth.js'
import { editRelations, relations } from './relations.js'
import { avatarLimit, readAvatar, removeAvatar, saveAvatar } from './avatars.js'

const lifetime = 8 * 60 * 60
const publicFields = { id: true, name: true, summary: true, category: true, tags: true, biography: true, publishedAt: true, alias: true, gender: true, age: true, species: true, occupation: true, artist: true, personality: true, appearance: true, likes: true, birthday: true, height: true, weight: true } as const
const item = {
  type: 'object', required: ['name', 'summary', 'biography', 'published'], additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 120, pattern: '\\S' },
    summary: { type: 'string', maxLength: 500 },
    biography: { type: 'string', maxLength: 20000 },
    published: { type: 'boolean' },
    category: { type: 'string', maxLength: 80 },
    tags: { type: 'string', maxLength: 250 },
    archived: { type: 'boolean' },
    alias: { type: 'string', maxLength: 120 },
    gender: { type: 'string', maxLength: 40 },
    age: { type: 'string', maxLength: 40 },
    species: { type: 'string', maxLength: 120 },
    occupation: { type: 'string', maxLength: 120 },
    artist: { type: 'string', maxLength: 120 },
    personality: { type: 'string', maxLength: 4000 },
    appearance: { type: 'string', maxLength: 4000 },
    likes: { type: 'string', maxLength: 1000 },
    birthday: { type: 'string', maxLength: 10 },
    height: { type: 'string', maxLength: 20 },
    weight: { type: 'string', maxLength: 20 },
  },
}
type Item = { name: string; summary: string; biography: string; published: boolean; category?: string; tags?: string; archived?: boolean
  alias?: string; gender?: string; age?: string; species?: string; occupation?: string; artist?: string; personality?: string; appearance?: string; likes?: string
  birthday?: string; height?: string; weight?: string }
type Params = { id: string }
/* 人物资料字段：编辑时按需覆盖，未提供则保持原值 */
const profileKeys = ['alias', 'gender', 'age', 'species', 'occupation', 'artist', 'personality', 'appearance', 'likes', 'birthday', 'height', 'weight'] as const
function profileOf(body: Item) {
  const data: Record<string, string> = {}
  for (const key of profileKeys) if (typeof body[key] === 'string') data[key] = body[key]!.trim()
  return data
}
const cookieValue = (header?: string) => header?.match(/(?:^|;\s*)pine_session=([a-f0-9]{64})(?:;|$)/)?.[1]
const sessionCookie = (value: string, maxAge: number, secure = false) => `pine_session=${value}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`

export function createApp(db: PrismaClient, adminAccessCode: string, port = 4173, visitorImageBudget?: number, publicOrigin?: string, friendsOnly = false, adminVisitorId?: string, friendPassword?: string, cloudAdmin = false) {
  const accessCodeHash = Buffer.from(digest(adminAccessCode), 'hex')
  const app = Fastify({ bodyLimit: 128 * 1024, ajv: { customOptions: { coerceTypes: false, removeAdditional: false } } })
  app.addContentTypeParser('image/png', { parseAs: 'buffer', bodyLimit: avatarLimit }, (_request, body, done) => done(null, body))
  app.addContentTypeParser('image/jpeg', { parseAs: 'buffer', bodyLimit: mediaLimit }, (_request, body, done) => done(null, body))
  app.addContentTypeParser('image/webp', { parseAs: 'buffer', bodyLimit: mediaLimit }, (_request, body, done) => done(null, body))
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`])
  const publicUrl = publicOrigin ? new URL(publicOrigin) : undefined
  if (publicUrl && (publicUrl.protocol !== 'https:' || publicUrl.origin !== publicOrigin)) {
    throw new Error('PINE_PUBLIC_ORIGIN must be a canonical HTTPS origin')
  }
  let attempts = 0
  let resetAt = 0
  app.addHook('onRequest', async (req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff').header('Referrer-Policy', 'no-referrer')
      .header('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    const host = req.headers.host
    const isPublic = Boolean(publicUrl && host === publicUrl.host)
    if (!host || (!hosts.has(host) && !isPublic)) return reply.code(403).send({ message: '仅支持本机访问' })
    if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store')
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers.origin !== (isPublic ? publicUrl!.origin : 'http://' + host)) {
      return reply.code(403).send({ message: '请求来源无效' })
    }
  })
  if (publicUrl && friendPassword) friendAccess(app, publicUrl, friendPassword)
  app.setErrorHandler((error, req, reply) => {
    const status = error instanceof Error && 'statusCode' in error && typeof error.statusCode === 'number'
      ? error.statusCode : 500
    if (status >= 500) req.log.error(error)
    return reply.code(status).send({ message: status >= 500 ? '服务器处理失败' : '请求格式无效' })
  })
  app.get<{ Params: Params }>('/api/characters/:id/avatar', async (req, reply) => {
    const character = await db.character.findFirst({
      where: { id: req.params.id, publishedAt: { not: null }, archived: false }, select: { id: true },
    })
    const image = character && await readAvatar(db, character.id)
    return image ? reply.type('image/png').send(image) : reply.code(404).send()
  })
  publicContent(app, db)
  mediaRoutes(app, db, false)
  siteRoutes(app, db, false, friendsOnly)
  visitorRoutes(app, db, false, visitorImageBudget, publicUrl?.host, friendsOnly)
  ocRoutes(app, db)
  economyRoutes(app, db)
  quizRoutes(app, db)
  rankingRoutes(app, db)
  communityRoutes(app, db)
  forumRoutes(app, db)
  messageRoutes(app, db)
  notificationRoutes(app, db)
  /* 关系网同样只包含看得见的角色：别人的 OC 连出来的线一并隐去 */
  app.get('/api/relations', async req => {
    const me = await visitor(db, req)
    const [edges, hidden] = await Promise.all([
      relations(db, false),
      db.character.findMany({
        where: { ownerId: { not: null }, NOT: { ownerId: me?.id ?? '' } },
        select: { id: true },
      }),
    ])
    if (!hidden.length) return edges
    const blocked = new Set(hidden.map(row => row.id))
    return edges.filter(edge => !blocked.has(edge.from.id) && !blocked.has(edge.to.id))
  })
  /* 公开名录包含官方角色、自己的 OC，以及管理员保存为公开的 OC。 */
  app.get('/api/characters', async req => {
    const me = await visitor(db, req)
    const characters = await db.character.findMany({
      where: {
        publishedAt: { not: null }, archived: false, otherSchool: false,
        OR: [{ ownerId: null }, { revisions: { some: {} } }, ...(me ? [{ ownerId: me.id }] : [])],
      },
      select: { id: true, name: true, summary: true, category: true, tags: true, pinned: true, birthday: true, ownerId: true, revisions: { select: { id: true }, take: 1 } },
      orderBy: [{ pinned: 'desc' }, { sortOrder: 'asc' }, { publishedAt: 'desc' }, { id: 'asc' }],
    })
    return characters.map(({ ownerId, revisions, ...row }) => ({ ...row, mine: Boolean(me && ownerId === me.id), featuredOc: Boolean(ownerId && revisions.length) }))
  })
  app.get<{ Params: Params }>('/api/characters/:id', async (req, reply) => {
    const character = await db.character.findFirst({
      where: { id: req.params.id, publishedAt: { not: null }, archived: false },
      select: { ...publicFields, owner: { select: { name: true } } },
    })
    if (!character) return reply.code(404).send({ message: '找不到角色' })
    const { owner, ...rest } = character
    return { ...rest, ownerName: owner?.name ?? null }
  })
  app.post<{ Body: { password: string; accessCode: string } }>('/api/admin/login', {
    schema: { body: { type: 'object', required: ['password', 'accessCode'], additionalProperties: false,
      properties: { password: { type: 'string', minLength: 1, maxLength: 256 },
        accessCode: { type: 'string', minLength: 1, maxLength: 64 } } } },
  }, async (req, reply) => {
    if (!cloudAdmin && publicUrl && req.headers.host === publicUrl.host) return reply.code(404).send()
    if (!timingSafeEqual(Buffer.from(digest(req.body.accessCode), 'hex'), accessCodeHash)) {
      return reply.code(401).send({ message: '管理员密码或访问码无效' })
    }
    const now = Date.now()
    if (now >= resetAt) { attempts = 0; resetAt = now + 60_000 }
    if (attempts >= 6) return reply.header('Retry-After', Math.ceil((resetAt - now) / 1000)).code(429).send({ message: '尝试次数过多，请稍后再试' })
    attempts++
    const admin = await db.admin.findUnique({ where: { id: 1 } })
    const matchedAdminPassword = await verifyPassword(req.body.password, admin?.passwordHash)
    const linkedVisitor = !matchedAdminPassword && adminVisitorId
      ? await db.visitor.findUnique({ where: { id: adminVisitorId }, select: { id: true, passwordHash: true } })
      : null
    const matchedVisitorPassword = linkedVisitor && await verifyPassword(req.body.password, linkedVisitor.passwordHash)
    if (!admin || (!matchedAdminPassword && !matchedVisitorPassword)) {
      return reply.code(401).send({ message: '密码错误，或管理员尚未初始化' })
    }
    const token = randomBytes(32).toString('hex')
    const previous = cookieValue(req.headers.cookie)
    const issued = await db.$transaction(async tx => {
      const current = await tx.admin.findUnique({ where: { id: admin.id } })
      if (current?.passwordHash !== admin.passwordHash) return false
      if (linkedVisitor) {
        const visitor = await tx.visitor.findUnique({ where: { id: linkedVisitor.id }, select: { passwordHash: true } })
        if (visitor?.passwordHash !== linkedVisitor.passwordHash) return false
      }
      await tx.session.deleteMany({ where: { OR: [
        { expiresAt: { lte: new Date(now) } }, ...(previous ? [{ tokenHash: digest(previous) }] : []),
      ] } })
      await tx.session.create({ data: { tokenHash: digest(token), adminId: admin.id, expiresAt: new Date(now + lifetime * 1000) } })
      return true
    })
    if (!issued) return reply.code(401).send({ message: '管理员密码已变更，请重新登录' })
    return reply.header('Set-Cookie', sessionCookie(token, lifetime, cloudAdmin)).code(204).send()
  })
  app.register(async secured => {
    secured.addHook('preHandler', async (req, reply) => {
      if (!cloudAdmin && publicUrl && req.headers.host === publicUrl.host) return reply.code(404).send()
      const token = cookieValue(req.headers.cookie)
      const session = token && await db.session.findUnique({ where: { tokenHash: digest(token) } })
      if (!session || session.expiresAt <= new Date()) return reply.code(401).send({ message: '请登录管理员账户' })
    })
    adminContent(secured, db)
    adminForumRoutes(secured, db)
    adminReports(secured, db)
    mediaRoutes(secured, db, true)
    siteRoutes(secured, db, true)
    visitorRoutes(secured, db, true)
    secured.post('/api/admin/logout', async (req, reply) => {
      await db.session.deleteMany({ where: { tokenHash: digest(cookieValue(req.headers.cookie)!) } })
      return reply.header('Set-Cookie', sessionCookie('', 0, cloudAdmin)).code(204).send()
    })
    secured.get<{ Params: Params }>('/api/admin/characters/:id/avatar', async (req, reply) => {
      const character = await db.character.findUnique({ where: { id: req.params.id }, select: { id: true } })
      const image = character && await readAvatar(db, character.id)
      return image ? reply.type('image/png').send(image) : reply.code(404).send()
    })
    secured.put<{ Params: Params; Body: Buffer }>('/api/admin/characters/:id/avatar', { bodyLimit: avatarLimit }, async (req, reply) => {
      const character = await db.character.findUnique({ where: { id: req.params.id }, select: { id: true } })
      if (!character) return reply.code(404).send({ message: '找不到角色' })
      if (!Buffer.isBuffer(req.body) || !await saveAvatar(db, character.id, req.body)) {
        return reply.code(400).send({ message: '头像图片格式无效' })
      }
      return reply.code(204).send()
    })
    editRelations(secured, db)
    secured.get('/api/admin/relations', () => relations(db, true))
    secured.get('/api/admin/characters', () => db.character.findMany({ orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }, { id: 'asc' }] }))
    secured.put<{ Params: Params; Body: { pinned: boolean } }>('/api/admin/characters/:id/pin', {
      schema: { body: { type: 'object', required: ['pinned'], additionalProperties: false, properties: { pinned: { type: 'boolean' } } } },
    }, async (req, reply) => {
      const outcome = await db.character.updateMany({ where: { id: req.params.id }, data: req.body })
      return outcome.count ? reply.code(204).send() : reply.code(404).send({ message: '找不到角色' })
    })
    secured.put<{ Body: { ids: string[] } }>('/api/admin/character-order', {
      schema: { body: { type: 'object', required: ['ids'], additionalProperties: false,
        properties: { ids: { type: 'array', uniqueItems: true, maxItems: 10000, items: { type: 'string' } } } } },
    }, async (req, reply) => {
      const { ids } = req.body
      const saved = await db.$transaction(async tx => {
        const current = await tx.character.findMany({ select: { id: true } })
        const existing = new Set(current.map(row => row.id))
        if (ids.length !== current.length || !ids.every(id => existing.has(id))) return false
        for (const [sortOrder, id] of ids.entries()) {
          await tx.character.update({ where: { id }, data: { sortOrder } })
        }
        return true
      })
      return saved ? reply.code(204).send() : reply.code(409).send({ message: '角色名单已变化，请刷新后再排序' })
    })
    secured.post<{ Body: Item }>('/api/admin/characters', { schema: { body: item } }, async (req, reply) => {
      const { name, summary, biography, published, category, tags, archived } = req.body
      const created = await db.character.create({ data: { name: name.trim(), summary, biography, category, tags, archived, publishedAt: published && !archived ? new Date() : null, ...profileOf(req.body) } })
      return reply.code(201).send(created)
    })
    secured.get<{ Params: Params }>('/api/admin/characters/:id/history', async req => {
      const revisions = await db.characterRevision.findMany({
        where: { characterId: req.params.id }, orderBy: { createdAt: 'desc' },
      })
      return revisions.map(({ id, snapshot, createdAt }) => ({ id, content: JSON.parse(snapshot) as Item, createdAt }))
    })
    secured.delete<{ Params: Params }>('/api/admin/characters/:id', async (req, reply) => {
      const { id } = req.params
      const deleted = await db.character.deleteMany({ where: { id, archived: true } })
      if (!deleted.count) {
        const exists = await db.character.count({ where: { id } })
        return exists ? reply.code(409).send({ message: '请先归档角色' }) : reply.code(404).send({ message: '找不到角色' })
      }
      await removeAvatar(db, id)
      return reply.code(204).send()
    })
    secured.put<{ Params: Params; Body: Item }>('/api/admin/characters/:id', { schema: { body: item } }, async (req, reply) => {
      const { name, summary, biography, published, category, tags, archived } = req.body
      const result = await db.$transaction(async tx => {
        const current = await tx.character.findUnique({ where: { id: req.params.id } })
        if (!current) return null
        const snapshot = {
          name: current.name, summary: current.summary, biography: current.biography,
          category: current.category, tags: current.tags, archived: current.archived,
          published: Boolean(current.publishedAt),
          ...Object.fromEntries(profileKeys.map(key => [key, current[key]])),
        }
        await tx.characterRevision.create({ data: { characterId: current.id, snapshot: JSON.stringify(snapshot) } })
        return tx.character.update({ where: { id: current.id }, data: {
          name: name.trim(), summary, biography, category, tags, archived, publishedAt: published && !(archived ?? current.archived) ? current.publishedAt ?? new Date() : null,
          ...profileOf(req.body),
        } })
      })
      return result ?? reply.code(404).send({ message: '找不到角色' })
    })
  })
  return app
}
