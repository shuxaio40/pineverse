import type { FastifyInstance } from 'fastify'
import type { PrismaClient } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { visitor } from './visitors.js'
import { settings } from './site.js'
import { grantOnce, levelTag, reward } from './economy.js'

export const kinds = ['story', 'storyOuter', 'storyInner', 'storyExtra', 'timeline', 'wiki', 'campus', 'birthday', 'gallery', 'announcement', 'release'] as const
const fields = {
  type: 'object', additionalProperties: false, required: ['kind', 'title', 'body', 'published', 'characterId'],
  properties: {
    kind: { type: 'string', enum: kinds },
    title: { type: 'string', minLength: 1, maxLength: 120, pattern: '\\S' },
    body: { type: 'string', maxLength: 20000 },
    published: { type: 'boolean' },
    characterId: { anyOf: [{ type: 'string' }, { type: 'null' }] },
  },
}
type Content = { kind: string; title: string; body: string; published: boolean; characterId: string | null }
type Id = { id: string }

/* 只有「已发布」且关联角色可公开的条目才允许被前台互动；访客 OC 故事只挂在角色页上 */
const visibleEntry = (id: string) => ({
  id, published: true, kind: { not: 'oc-story' },
  OR: [{ characterId: null }, { character: { publishedAt: { not: null }, archived: false } }],
})
const publicComment = { id: true, body: true, createdAt: true, visitor: { select: { name: true, exp: true } } } as const

export function publicContent(app: FastifyInstance, db: PrismaClient) {
  app.get('/api/world', async req => {
    const entries = await db.entry.findMany({
      where: { published: true, kind: { not: 'oc-story' }, OR: [{ characterId: null }, { character: { publishedAt: { not: null }, archived: false } }] },
      select: { id: true, kind: true, title: true, body: true, characterId: true, createdAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    })
    const ids = entries.map(entry => entry.id)
    const [likes, favorites, ratings, notes, account] = await Promise.all([
      db.entryReaction.groupBy({ by: ['entryId'], where: { entryId: { in: ids }, liked: true }, _count: { entryId: true } }),
      db.entryReaction.groupBy({ by: ['entryId'], where: { entryId: { in: ids }, favorite: true }, _count: { entryId: true } }),
      db.entryReaction.groupBy({ by: ['entryId'], where: { entryId: { in: ids }, rating: { not: null } },
        _avg: { rating: true }, _count: { rating: true } }),
      db.entryComment.groupBy({ by: ['entryId'], where: { entryId: { in: ids }, status: 'approved' }, _count: { id: true } }),
      visitor(db, req),
    ])
    const own = account ? await db.entryReaction.findMany({
      where: { visitorId: account.id, entryId: { in: ids } },
      select: { entryId: true, liked: true, favorite: true, rating: true },
    }) : []
    const likeMap = new Map(likes.map(row => [row.entryId, row._count.entryId]))
    const favoriteMap = new Map(favorites.map(row => [row.entryId, row._count.entryId]))
    const noteMap = new Map(notes.map(row => [row.entryId, row._count.id]))
    const ratingMap = new Map(ratings.map(row => [row.entryId, row]))
    const ownMap = new Map(own.map(row => [row.entryId, row]))
    return entries.map(entry => {
      const rating = ratingMap.get(entry.id)
      const mine = ownMap.get(entry.id)
      return {
        ...entry,
        likes: likeMap.get(entry.id) ?? 0,
        favorites: favoriteMap.get(entry.id) ?? 0,
        comments: noteMap.get(entry.id) ?? 0,
        rating: rating?._avg.rating ?? null,
        ratings: rating?._count.rating ?? 0,
        own: mine ? { liked: mine.liked, favorite: mine.favorite, rating: mine.rating } : null,
      }
    })
  })
  app.get<{ Params: Id }>('/api/world/:id/interaction', async (req, reply) => {
    const entry = await db.entry.findFirst({ where: visibleEntry(req.params.id), select: { id: true } })
    if (!entry) return reply.code(404).send({ message: '找不到内容' })
    const account = await visitor(db, req)
    const [likes, favorites, rating, comments, own, pending] = await Promise.all([
      db.entryReaction.count({ where: { entryId: entry.id, liked: true } }),
      db.entryReaction.count({ where: { entryId: entry.id, favorite: true } }),
      db.entryReaction.aggregate({ where: { entryId: entry.id }, _avg: { rating: true }, _count: { rating: true } }),
      db.entryComment.findMany({ where: { entryId: entry.id, status: 'approved' }, select: publicComment,
        orderBy: { createdAt: 'desc' }, take: 50 }),
      account ? db.entryReaction.findUnique({ where: { visitorId_entryId: { visitorId: account.id, entryId: entry.id } },
        select: { liked: true, favorite: true, rating: true } }) : null,
      account ? db.entryComment.count({ where: { entryId: entry.id, visitorId: account.id, status: 'pending' } }) : 0,
    ])
    return {
      likes, favorites, rating: rating._avg.rating, ratings: rating._count.rating, own, pending,
      comments: comments.map(row => ({ ...row, authorLevel: levelTag(row.visitor.exp).level })),
    }
  })
  app.put<{ Params: Id; Body: { liked: boolean; favorite: boolean; rating: number | null } }>('/api/world/:id/interaction', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['liked', 'favorite', 'rating'], properties: {
      liked: { type: 'boolean' }, favorite: { type: 'boolean' }, rating: { anyOf: [{ type: 'integer', minimum: 1, maximum: 5 }, { type: 'null' }] },
    } } },
  }, async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send({ message: '请先登录访客账号' })
    if (!(await settings(db)).reactions) return reply.code(403).send({ message: '访客互动已关闭' })
    const entry = await db.entry.findFirst({ where: visibleEntry(req.params.id), select: { id: true } })
    if (!entry) return reply.code(404).send({ message: '找不到内容' })
    const previous = await db.entryReaction.findUnique({
      where: { visitorId_entryId: { visitorId: account.id, entryId: entry.id } }, select: { liked: true, favorite: true },
    })
    await db.entryReaction.upsert({
      where: { visitorId_entryId: { visitorId: account.id, entryId: entry.id } },
      create: { ...req.body, visitorId: account.id, entryId: entry.id }, update: req.body,
    })
    /* 故事是站方内容，没有个人作者，所以只给动手的人结算经验 */
    if (req.body.liked && !previous?.liked) await grantOnce(db, 'entry-like:' + entry.id + ':' + account.id, account.id, reward.likeGiven, '点赞故事')
    if (req.body.favorite && !previous?.favorite) await grantOnce(db, 'entry-fav:' + entry.id + ':' + account.id, account.id, reward.favoriteGiven, '收藏故事')
    return reply.code(204).send()
  })
  app.post<{ Params: Id; Body: { body: string } }>('/api/world/:id/comments', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['body'], properties: {
      body: { type: 'string', minLength: 1, maxLength: 1000, pattern: '\\S' },
    } } },
  }, async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send({ message: '请先登录访客账号' })
    if (!account.examPassedAt) return reply.code(403).send({ message: '先通过入站答题（10 题答对 7 题）才能留言', code: 'exam' })
    if (!(await settings(db)).comments) return reply.code(403).send({ message: '留言已关闭' })
    const entry = await db.entry.findFirst({ where: visibleEntry(req.params.id), select: { id: true } })
    if (!entry) return reply.code(404).send({ message: '找不到内容' })
    const saved = await db.$executeRaw`
      INSERT INTO "EntryComment" ("id", "entryId", "visitorId", "body", "createdAt")
      SELECT ${randomUUID()}, ${entry.id}, ${account.id}, ${req.body.body.trim()}, ${Date.now()}
      WHERE (SELECT COUNT(*) FROM "EntryComment" WHERE "visitorId" = ${account.id} AND "status" = 'pending') < 10
    `
    if (!saved) return reply.code(429).send({ message: '待审核留言过多' })
    return reply.code(201).send({ message: '留言已提交，审核通过后公开' })
  })
}

export function adminContent(app: FastifyInstance, db: PrismaClient) {
  app.get('/api/admin/world', () => db.entry.findMany({ orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }] }))
  app.post<{ Body: Content }>('/api/admin/world', { schema: { body: fields } }, async (request, reply) => {
    if (request.body.characterId && !await db.character.findUnique({ where: { id: request.body.characterId } })) {
      return reply.code(400).send({ message: '找不到关联角色' })
    }
    return reply.code(201).send(await db.entry.create({ data: request.body }))
  })
  app.put<{ Params: { id: string }; Body: Content }>('/api/admin/world/:id', { schema: { body: fields } }, async (request, reply) => {
    const saved = await db.$transaction(async tx => {
      const entry = await tx.entry.findUnique({ where: { id: request.params.id } })
      if (!entry) return null
      if (request.body.characterId && !await tx.character.findUnique({ where: { id: request.body.characterId } })) return null
      const { kind, title, body, published, characterId } = entry
      await tx.entryRevision.create({ data: { entryId: entry.id, snapshot: JSON.stringify({ kind, title, body, published, characterId }) } })
      return tx.entry.update({ where: { id: entry.id }, data: request.body })
    })
    return saved ?? reply.code(404).send({ message: '找不到内容或关联角色' })
  })
  /* 删除条目：连带历史版本、点赞与评论一起清掉 */
  app.delete<{ Params: { id: string } }>('/api/admin/world/:id', async (request, reply) => {
    const removed = await db.entry.deleteMany({ where: { id: request.params.id } })
    return removed.count ? reply.code(204).send() : reply.code(404).send({ message: '找不到内容' })
  })
  app.get<{ Params: { id: string } }>('/api/admin/world/:id/history', async request => {
    const history = await db.entryRevision.findMany({ where: { entryId: request.params.id }, orderBy: { createdAt: 'desc' } })
    return history.map(({ id, snapshot, createdAt }) => ({ id, content: JSON.parse(snapshot) as Content, createdAt }))
  })
}
