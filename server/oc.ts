import type { FastifyInstance } from 'fastify'
import type { PrismaClient } from '@prisma/client'
import { avatarLimit, removeAvatar, saveAvatar } from './avatars.js'
import { visitor } from './visitors.js'

/* 每个访客最多创建几个 OC、每个 OC 最多几篇角色故事 */
export const ocLimit = 6
export const storyLimit = 12

const text = (max: number) => ({ type: 'string', maxLength: max })
const fields = {
  type: 'object', additionalProperties: false, required: ['name'],
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 120, pattern: '\\S' },
    otherSchool: { type: 'boolean' }, summary: text(500), biography: text(20000), category: text(80), tags: text(250),
    alias: text(120), gender: text(40), age: text(40), species: text(120), occupation: text(120),
    artist: text(120),
    personality: text(4000), appearance: text(4000), likes: text(1000),
    birthday: text(10), height: text(20), weight: text(20),
  },
}
const storyFields = {
  type: 'object', additionalProperties: false, required: ['title', 'body'],
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 120, pattern: '\\S' },
    body: { type: 'string', minLength: 1, maxLength: 20000, pattern: '\\S' },
  },
}
type Field = 'summary' | 'biography' | 'category' | 'tags' | 'alias' | 'gender' | 'age' | 'species'
  | 'occupation' | 'artist' | 'personality' | 'appearance' | 'likes' | 'birthday' | 'height' | 'weight'
type Body = { name: string } & Partial<Record<Field, string>>
type Params = { id: string }
type StoryParams = { id: string; storyId: string }
type Story = { title: string; body: string }

const profileKeys: Field[] = ['summary', 'biography', 'category', 'tags', 'alias', 'gender', 'age',
  'species', 'occupation', 'artist', 'personality', 'appearance', 'likes', 'birthday', 'height', 'weight']

function profileOf(body: Body) {
  const data: Partial<Record<Field, string>> = {}
  for (const key of profileKeys) {
    const value = body[key]
    if (typeof value === 'string') data[key] = value.trim()
  }
  return data
}

const listFields = {
  id: true, name: true, otherSchool: true, summary: true, category: true, tags: true, alias: true, gender: true, age: true,
  species: true, occupation: true, artist: true, personality: true, appearance: true, likes: true, birthday: true,
  height: true, weight: true, biography: true, publishedAt: true, archived: true, createdAt: true,
} as const

export function ocRoutes(app: FastifyInstance, db: PrismaClient) {
  /* 公开：某个角色（官方或访客创作）公开的角色故事 */
  app.get<{ Params: Params }>('/api/characters/:id/stories', async (req, reply) => {
    const character = await db.character.findFirst({
      where: { id: req.params.id, publishedAt: { not: null }, archived: false }, select: { id: true },
    })
    if (!character) return reply.code(404).send({ message: '找不到角色' })
    return db.entry.findMany({
      where: { characterId: character.id, kind: 'oc-story', published: true },
      select: { id: true, title: true, body: true, updatedAt: true },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], take: 50,
    })
  })

  /* 我的 OC：登录后才能访问 */
  app.get('/api/oc', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const characters = await db.character.findMany({
      where: { ownerId: me.id },
      select: {
        ...listFields,
        entries: {
          where: { kind: 'oc-story' },
          select: { id: true, title: true, body: true, updatedAt: true },
          orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], take: 50,
        },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })
    return { name: me.name, limit: ocLimit, storyLimit, characters }
  })

  app.post<{ Body: Body }>('/api/oc', { schema: { body: fields } }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const used = await db.character.count({ where: { ownerId: me.id } })
    if (used >= ocLimit) return reply.code(429).send({ message: '最多创建 ' + ocLimit + ' 个角色，先删掉一个再新建吧' })
    const profile = profileOf(req.body)
    const created = await db.character.create({
      data: {
        name: req.body.name.trim(), ...profile, otherSchool: (req.body as Body & { otherSchool?: boolean }).otherSchool,
        category: profile.category || '访客创作',
        tags: profile.tags || '访客 OC',
        ownerId: me.id, publishedAt: new Date(),
      },
      select: listFields,
    })
    return reply.code(201).send(created)
  })

  app.put<{ Params: Params; Body: Body }>('/api/oc/:id', { schema: { body: fields } }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const character = await db.character.findFirst({ where: { id: req.params.id, ownerId: me.id }, select: { id: true } })
    if (!character) return reply.code(404).send({ message: '找不到你的这个角色' })
    const profile = profileOf(req.body)
    const saved = await db.character.update({
      where: { id: character.id },
      data: { name: req.body.name.trim(), ...profile, otherSchool: (req.body as Body & { otherSchool?: boolean }).otherSchool, ...(profile.category === undefined ? {} : { category: profile.category || '访客创作' }) },
      select: listFields,
    })
    return saved
  })

  app.delete<{ Params: Params }>('/api/oc/:id', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const removed = await db.character.deleteMany({ where: { id: req.params.id, ownerId: me.id } })
    if (!removed.count) return reply.code(404).send({ message: '找不到你的这个角色' })
    await removeAvatar(db, req.params.id)
    return reply.code(204).send()
  })

  app.put<{ Params: Params; Body: Buffer }>('/api/oc/:id/avatar', { bodyLimit: avatarLimit }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const character = await db.character.findFirst({ where: { id: req.params.id, ownerId: me.id }, select: { id: true } })
    if (!character) return reply.code(404).send({ message: '找不到你的这个角色' })
    if (!Buffer.isBuffer(req.body) || !await saveAvatar(db, character.id, req.body)) {
      return reply.code(400).send({ message: '头像需要是 256×256 的 PNG 图片' })
    }
    return reply.code(204).send()
  })

  app.post<{ Params: Params; Body: Story }>('/api/oc/:id/stories', { schema: { body: storyFields } }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const character = await db.character.findFirst({ where: { id: req.params.id, ownerId: me.id }, select: { id: true } })
    if (!character) return reply.code(404).send({ message: '只能给自己的角色写故事' })
    const count = await db.entry.count({ where: { characterId: character.id, kind: 'oc-story' } })
    if (count >= storyLimit) return reply.code(429).send({ message: '每个角色最多 ' + storyLimit + ' 篇故事' })
    const created = await db.entry.create({
      data: {
        kind: 'oc-story', title: req.body.title.trim(), body: req.body.body.trim(),
        published: true, characterId: character.id,
      },
      select: { id: true, title: true, body: true, updatedAt: true },
    })
    return reply.code(201).send(created)
  })

  app.put<{ Params: StoryParams; Body: Story }>('/api/oc/:id/stories/:storyId', { schema: { body: storyFields } }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const character = await db.character.findFirst({ where: { id: req.params.id, ownerId: me.id }, select: { id: true } })
    if (!character) return reply.code(404).send({ message: '只能改自己角色的故事' })
    const saved = await db.entry.updateMany({
      where: { id: req.params.storyId, characterId: character.id, kind: 'oc-story' },
      data: { title: req.body.title.trim(), body: req.body.body.trim() },
    })
    return saved.count ? reply.code(204).send() : reply.code(404).send({ message: '找不到这篇故事' })
  })

  app.delete<{ Params: StoryParams }>('/api/oc/:id/stories/:storyId', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const character = await db.character.findFirst({ where: { id: req.params.id, ownerId: me.id }, select: { id: true } })
    if (!character) return reply.code(404).send({ message: '只能删自己角色的故事' })
    const removed = await db.entry.deleteMany({
      where: { id: req.params.storyId, characterId: character.id, kind: 'oc-story' },
    })
    return removed.count ? reply.code(204).send() : reply.code(404).send({ message: '找不到这篇故事' })
  })
}
