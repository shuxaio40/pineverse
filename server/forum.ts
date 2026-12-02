import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { Prisma, PrismaClient } from '@prisma/client'
import { digest } from './auth.js'
import { mediaLimit, publicCharacter } from './media.js'
import { feedTarget, isBlocked, isMutual } from './community.js'
import { saveCommunityImage } from './images.js'
import { notify } from './notifications.js'
import { grantOnce, levelTag, reward } from './economy.js'

/* 帖子配图：存 ChatImage，帖子只保存 id 列表 */
function imageIdsOf(raw: string) {
  try {
    const list = JSON.parse(raw) as unknown
    return Array.isArray(list) ? list.filter(item => typeof item === 'string') : []
  } catch { return [] }
}

const tokenOf = (request: FastifyRequest) =>
  request.headers.cookie?.match(/(?:^|;\s*)pine_visitor=([a-f0-9]{64})(?:;|$)/)?.[1]

async function currentVisitor(db: PrismaClient, request: FastifyRequest) {
  const token = tokenOf(request)
  if (!token) return null
  const session = await db.visitorSession.findUnique({
    where: { tokenHash: digest(token) },
    select: { expiresAt: true, visitor: { select: { id: true, name: true, examPassedAt: true } } },
  })
  return session && session.expiresAt > new Date() ? session.visitor : null
}

type Id = { id: string }
type PostBody = { title: string; body: string; board: string; visibility?: string; audience?: string; imageIds?: string[] }
type PinBody = { pinned: boolean }
type LikeBody = { like: boolean }

export function visiblePosts(viewerId: string): Prisma.ForumPostWhereInput {
  return { OR: [
    { authorId: viewerId },
    { visibility: 'public' },
    { visibility: 'only', audienceId: viewerId },
    { visibility: 'except', audienceId: { not: viewerId } },
  ] }
}

const audienceFields = {
  visibility: { enum: ['public', 'private', 'only', 'except'] },
  audience: { type: 'string', minLength: 2, maxLength: 24 },
}
async function postAudience(db: PrismaClient, authorId: string, body: Pick<PostBody, 'visibility' | 'audience'>) {
  const visibility = body.visibility ?? 'public'
  if (visibility === 'public' || visibility === 'private') return { visibility }
  if (!body.audience) return null
  const name = body.audience.normalize('NFKC').trim().toLowerCase()
  const target = await db.visitor.findFirst({
    where: { name, followers: { some: { fromId: authorId } }, following: { some: { toId: authorId } } },
    select: { id: true },
  })
  return target ? { visibility, audienceId: target.id } : null
}

async function sharedCards(db: PrismaClient, posts: { sharedCharacterId: string | null }[]) {
  const ids = posts.flatMap(post => post.sharedCharacterId ? [post.sharedCharacterId] : [])
  const cards = ids.length ? await db.character.findMany({
    where: { ...publicCharacter, id: { in: ids } },
    select: { id: true, name: true, summary: true, category: true, species: true, occupation: true },
  }) : []
  return new Map(cards.map(card => [card.id, card]))
}

export function forumRoutes(app: FastifyInstance, db: PrismaClient) {
  /* 论坛只对登录访客开放：未登录既看不到列表也打不开帖子 */
  app.get('/api/forum', async (req, reply) => {
    const me = await currentVisitor(db, req)
    if (!me) return reply.code(401).send({ message: '登录访客账号后才能查看论坛' })
    const posts = await db.forumPost.findMany({
      where: visiblePosts(me.id),
      select: {
        id: true, title: true, body: true, board: true, pinned: true, createdAt: true, sharedCharacterId: true, visibility: true, imageIds: true,
        author: { select: { name: true, exp: true } },
        _count: { select: { replies: true, likes: true } },
        likes: { where: { visitorId: me?.id ?? '' }, select: { visitorId: true } },
      },
      orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }], take: 200,
    })
    const cards = await sharedCards(db, posts)
    return posts.map(post => ({
      character: cards.get(post.sharedCharacterId ?? '') ?? null, visibility: post.visibility,
      id: post.id, title: post.title, body: post.body, board: post.board, pinned: post.pinned,
      createdAt: post.createdAt, author: post.author.name, authorLevel: levelTag(post.author.exp).level, replies: post._count.replies,
      likes: post._count.likes, liked: post.likes.length > 0, images: imageIdsOf(post.imageIds),
    }))
  })

  app.get<{ Params: Id }>('/api/forum/:id', async (req, reply) => {
    const me = await currentVisitor(db, req)
    if (!me) return reply.code(401).send({ message: '登录访客账号后才能查看帖子' })
    const hidden = await db.communityAction.findMany({ where: { actor: me.id, kind: { in: ['hide','block'] } }, select: { target: true } })
    const post = await db.forumPost.findFirst({
      where: { id: req.params.id, ...visiblePosts(me.id) },
      select: {
        id: true, title: true, body: true, board: true, pinned: true, createdAt: true, sharedCharacterId: true, visibility: true, imageIds: true,
        author: { select: { name: true, exp: true } },
        _count: { select: { likes: true } },
        likes: { where: { visitorId: me?.id ?? '' }, select: { visitorId: true } },
        replies: {
          where: { authorId: { notIn: hidden.map(row => row.target) } },
          select: { id: true, body: true, createdAt: true, replyToId: true, imageIds: true, authorId: true, author: { select: { name: true, exp: true } } },
          orderBy: { createdAt: 'asc' }, take: 200,
        },
      },
    })
    if (!post) return reply.code(404).send({ message: '找不到帖子' })
    const cards = await sharedCards(db, [post])
    /* 回帖引用了谁：一次查出来 */
    const replyToIds = [...new Set(post.replies.map(item => item.replyToId).filter(Boolean))]
    const replyTargets = replyToIds.length
      ? await db.visitor.findMany({ where: { id: { in: replyToIds } }, select: { id: true, name: true } })
      : []
    const replyNames = new Map(replyTargets.map(row => [row.id, row.name]))
    return {
      character: cards.get(post.sharedCharacterId ?? '') ?? null, visibility: post.visibility,
      id: post.id, title: post.title, body: post.body, board: post.board, pinned: post.pinned,
      createdAt: post.createdAt, author: post.author.name, authorLevel: levelTag(post.author.exp).level,
      likes: post._count.likes, liked: post.likes.length > 0, images: imageIdsOf(post.imageIds),
      replies: post.replies.map(item => ({
        id: item.id, body: item.body, createdAt: item.createdAt, author: item.author.name, authorLevel: levelTag(item.author.exp).level,
        mine: item.authorId === me.id, replyTo: replyNames.get(item.replyToId) ?? '',
        imageIds: imageIdsOf(item.imageIds),
      })),
    }
  })

  /* 点赞 / 取消点赞；被赞时给楼主发通知 */
  app.post<{ Params: Id; Body: LikeBody }>('/api/forum/:id/like', {
    schema: { body: { type: 'object', required: ['like'], additionalProperties: false,
      properties: { like: { type: 'boolean' } } } },
  }, async (req, reply) => {
    const visitor = await currentVisitor(db, req)
    if (!visitor) return reply.code(401).send({ message: '请先登录访客账号' })
    const post = await db.forumPost.findFirst({
      where: { id: req.params.id, ...visiblePosts(visitor.id) }, select: { id: true, title: true, authorId: true },
    })
    if (!post) return reply.code(404).send({ message: '找不到帖子' })
    const key = { postId_visitorId: { postId: post.id, visitorId: visitor.id } }
    if (req.body.like) {
      const existing = await db.forumLike.findUnique({ where: key, select: { postId: true } })
      if (!existing) {
        await db.forumLike.create({ data: { postId: post.id, visitorId: visitor.id } })
        /* 点赞方与楼主各拿一份经验，同一个人对同一帖只算一次 */
        await grantOnce(db, 'forum-like:' + post.id + ':' + visitor.id, visitor.id, reward.likeGiven, '点赞帖子')
        if (post.authorId !== visitor.id) await grantOnce(db, 'forum-liked:' + post.id + ':' + visitor.id, post.authorId, reward.likeReceived, '帖子被点赞')
        await notify(db, {
          visitorId: post.authorId, actorId: visitor.id, actorName: visitor.name, kind: 'post-like',
          title: visitor.name + ' 赞了你的帖子', body: post.title,
          link: '/forum?post=' + post.id,
        })
      }
    } else {
      await db.forumLike.deleteMany({ where: { postId: post.id, visitorId: visitor.id } })
    }
    const likes = await db.forumLike.count({ where: { postId: post.id } })
    return { likes, liked: req.body.like }
  })

  app.post<{ Body: PostBody }>('/api/forum', {
    schema: { body: { type: 'object', required: ['title', 'body'], additionalProperties: false, properties: {
      ...audienceFields,
      title: { type: 'string', minLength: 2, maxLength: 120, pattern: '\\S' },
      body: { type: 'string', minLength: 1, maxLength: 5000 },
      board: { type: 'string', enum: ['hot', 'essence', 'penalty', 'notice', 'lost', 'photo', 'memory', 'confession'] },
      imageIds: { type: 'array', maxItems: 6, items: { type: 'string', minLength: 8, maxLength: 64 } },
    } } },
  }, async (req, reply) => {
    const visitor = await currentVisitor(db, req)
    if (!visitor) return reply.code(401).send({ message: '请先登录访客账号' })
    if (!visitor.examPassedAt) return reply.code(403).send({ message: '先通过入站答题（10 题答对 7 题）才能发帖', code: 'exam' })
    const audience = await postAudience(db, visitor.id, req.body)
    if (!audience) return reply.code(400).send({ message: '请选择一位互相关注的好友' })
    const imageIds = [...new Set(req.body.imageIds ?? [])]
    if (imageIds.length) {
      const owned = await db.chatImage.count({ where: { id: { in: imageIds }, ownerId: visitor.id } })
      if (owned !== imageIds.length) return reply.code(400).send({ message: '图片不存在，请重新上传' })
    }
    const created = await db.forumPost.create({
      data: {
        ...audience, title: req.body.title.trim(), body: req.body.body.trim(),
        board: req.body.board || 'hot', authorId: visitor.id, imageIds: JSON.stringify(imageIds),
      },
      select: { id: true },
    })
    return reply.code(201).send(created)
  })

  /* 帖子配图上传：JPG/PNG/WebP，登录后可用，发布时再和帖子绑定 */
  app.post<{ Body: Buffer }>('/api/forum/image', {
    config: { rawBody: true },
  }, async (req, reply) => {
    const visitor = await currentVisitor(db, req)
    if (!visitor) return reply.code(401).send({ message: '请先登录访客账号' })
    const contentType = (req.headers['content-type'] || '').split(';')[0].trim()
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(contentType)) {
      return reply.code(415).send({ message: '仅支持 JPG、PNG、WebP 图片' })
    }
    if (!Buffer.isBuffer(req.body) || !req.body.length || req.body.length > mediaLimit) {
      return reply.code(413).send({ message: '图片过大' })
    }
    const saved = await saveCommunityImage(db, visitor.id, req.body, mediaLimit)
    if (saved.status === 'invalid') return reply.code(400).send({ message: '图片格式无效' })
    if (saved.status === 'full') return reply.code(413).send({ message: '配图存储空间不足' })
    return reply.code(201).send({ id: saved.id })
  })

  app.get<{ Params: { id: string } }>('/api/forum/image/:id', async (req, reply) => {
    const me = await currentVisitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const matches = { contains: JSON.stringify(req.params.id) }
    const [post, replyImage, notes, replies, comments] = await Promise.all([
      db.forumPost.findFirst({ where: { ...visiblePosts(me.id), imageIds: matches }, select: { id: true } }),
      db.forumReply.findFirst({ where: { post: visiblePosts(me.id), imageIds: matches }, select: { id: true } }),
      db.spaceNote.findMany({ where: { imageIds: matches }, select: { authorId: true, audience: true } }),
      db.spaceReply.findMany({ where: { imageIds: matches }, select: { note: { select: { authorId: true, audience: true } } } }),
      db.feedComment.findMany({ where: { imageIds: matches }, select: { source: true, targetId: true } }),
    ])
    const spaceAccess = await Promise.all([...notes, ...replies.map(row => row.note)].map(async note =>
      note.authorId === me.id || (!await isBlocked(db, me.id, note.authorId) &&
      (note.audience === 'public' || (note.audience === 'friends' && await isMutual(db, me.id, note.authorId))))))
    const feedAccess = await Promise.all(comments.map(row => feedTarget(db, me.id, row.source, row.targetId)))
    const used = post || replyImage || spaceAccess.some(Boolean) || feedAccess.some(Boolean)
    const image = await db.chatImage.findFirst({
      where: { id: req.params.id, ...(used ? {} : { ownerId: me.id }) }, select: { data: true, mime: true },
    })
    if (!image) return reply.code(404).send({ message: '找不到图片' })
    return reply.type(image.mime).send(image.data)
  })

  /* 把角色（自己的 OC 或站内角色）分享成一条论坛帖子 */
  app.post<{ Body: { characterId: string } & Pick<PostBody, 'visibility' | 'audience'> }>('/api/forum/share', {
    schema: { body: { type: 'object', required: ['characterId'], additionalProperties: false,
      properties: { ...audienceFields, characterId: { type: 'string', minLength: 1, maxLength: 64 } } } },
  }, async (req, reply) => {
    const visitor = await currentVisitor(db, req)
    if (!visitor) return reply.code(401).send({ message: '请先登录访客账号' })
    const character = await db.character.findFirst({
      where: {
        id: req.body.characterId, archived: false,
        OR: [{ publishedAt: { not: null } }, { ownerId: visitor.id }],
      },
      select: {
        id: true, name: true, summary: true, category: true, species: true, occupation: true, ownerId: true,
        owner: { select: { name: true } },
      },
    })
    if (!character) return reply.code(404).send({ message: '找不到可以分享的角色' })
    const audience = await postAudience(db, visitor.id, req.body)
    if (!audience) return reply.code(400).send({ message: '请选择一位互相关注的好友' })
    const facts = [character.category, character.species, character.occupation].filter(Boolean).join(' · ')
    const lines = [
      '「' + character.name + '」' + (facts ? '｜' + facts : ''),
      '',
      character.summary || '这个角色还没有填写简介。',
      '',
      character.ownerId ? '—— ' + (character.owner?.name ?? '一位访客') + ' 创作的 OC ——' : '—— 松界角色档案 ——',
    ]
    const created = await db.forumPost.create({
      data: {
        ...audience, sharedCharacterId: character.id,
        title: ('【角色分享】' + character.name).slice(0, 120),
        body: lines.join('\n').slice(0, 4900),
        board: 'hot', authorId: visitor.id,
      },
      select: { id: true },
    })
    return reply.code(201).send(created)
  })

  /* 置顶只允许管理员：访客接口直接拒绝，管理员用 /api/admin/forum/:id/pin */
  app.put<{ Params: Id; Body: PinBody }>('/api/forum/:id/pin', {
    schema: { body: { type: 'object', required: ['pinned'], additionalProperties: false,
      properties: { pinned: { type: 'boolean' } } } },
  }, async (_req, reply) => reply.code(403).send({ message: '只有管理员可以置顶帖子' }))

  app.post<{ Params: Id; Body: { body: string; replyTo?: string; imageIds?: string[] } }>('/api/forum/:id/replies', {
    schema: { body: { type: 'object', required: ['body'], additionalProperties: false, properties: {
      body: { type: 'string', minLength: 1, maxLength: 2000 },
      replyTo: { type: 'string', minLength: 1, maxLength: 64 },
      imageIds: { type: 'array', maxItems: 3, items: { type: 'string', minLength: 8, maxLength: 64 } },
    } } },
  }, async (req, reply) => {
    const visitor = await currentVisitor(db, req)
    if (!visitor) return reply.code(401).send({ message: '请先登录访客账号' })
    if (!visitor.examPassedAt) return reply.code(403).send({ message: '先通过入站答题（10 题答对 7 题）才能回帖', code: 'exam' })
    const post = await db.forumPost.findFirst({
      where: { id: req.params.id, ...visiblePosts(visitor.id) }, select: { id: true, title: true, authorId: true },
    })
    if (!post) return reply.code(404).send({ message: '找不到帖子' })
    const imageIds = [...new Set(req.body.imageIds ?? [])].slice(0, 3)
    if (imageIds.length) {
      const owned = await db.chatImage.count({ where: { id: { in: imageIds }, ownerId: visitor.id } })
      if (owned !== imageIds.length) return reply.code(400).send({ message: '图片不存在，请重新上传' })
    }
    /* 楼中楼：记下回复的是哪一楼的谁 */
    const target = req.body.replyTo
      ? await db.visitor.findUnique({ where: { name: req.body.replyTo }, select: { id: true, name: true } })
      : null
    const created = await db.forumReply.create({
      data: {
        postId: post.id, body: req.body.body.trim(), authorId: visitor.id,
        replyToId: target?.id ?? '', imageIds: JSON.stringify(imageIds),
      },
      select: { id: true },
    })
    await notify(db, {
      visitorId: post.authorId, actorId: visitor.id, actorName: visitor.name, kind: 'post-reply',
      title: visitor.name + ' 回复了你的帖子',
      body: req.body.body.trim().slice(0, 80),
      link: '/forum?post=' + post.id,
    })
    if (target && target.id !== post.authorId && target.id !== visitor.id) {
      await notify(db, {
        visitorId: target.id, actorId: visitor.id, actorName: visitor.name, kind: 'post-reply',
        title: visitor.name + ' 回复了你在帖子里的回帖',
        body: req.body.body.trim().slice(0, 80),
        link: '/forum?post=' + post.id,
      })
    }
    return reply.code(201).send({ id: created.id, replyTo: target?.name ?? '', imageIds })
  })

  app.delete<{ Params: Id }>('/api/forum/:id', async (req, reply) => {
    const visitor = await currentVisitor(db, req)
    if (!visitor) return reply.code(401).send({ message: '请先登录访客账号' })
    const removed = await db.forumPost.deleteMany({ where: { id: req.params.id, authorId: visitor.id } })
    return removed.count ? reply.code(204).send() : reply.code(404).send({ message: '找不到帖子或无权删除' })
  })

  app.delete<{ Params: { id: string; replyId: string } }>('/api/forum/:id/replies/:replyId', async (req, reply) => {
    const visitor = await currentVisitor(db, req)
    if (!visitor) return reply.code(401).send({ message: '请先登录访客账号' })
    const removed = await db.forumReply.deleteMany({
      where: { id: req.params.replyId, postId: req.params.id, authorId: visitor.id, post: visiblePosts(visitor.id) },
    })
    return removed.count ? reply.code(204).send() : reply.code(404).send({ message: '找不到回复或无权删除' })
  })
}

export function adminForumRoutes(app: FastifyInstance, db: PrismaClient) {
  const fields = {
    id: true, title: true, body: true, pinned: true,
    author: { select: { name: true, exp: true } },
  } as const
  const withAuthorLevel = <T extends { author: { name: string; exp: number } }>(row: T) =>
    ({ ...row, author: { name: row.author.name, level: levelTag(row.author.exp).level } })
  app.get('/api/admin/forum', async () => {
    const rows = await db.forumPost.findMany({
      select: fields, orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }], take: 200,
    })
    return rows.map(withAuthorLevel)
  })
  app.get<{ Params: Id }>('/api/admin/forum/:id', async (req, reply) => {
    const post = await db.forumPost.findUnique({
      where: { id: req.params.id },
      select: { ...fields, replies: {
        select: { id: true, body: true, author: { select: { name: true, exp: true } } },
        orderBy: { createdAt: 'desc' }, take: 200,
      } },
    })
    if (!post) return reply.code(404).send({ message: '找不到帖子' })
    return { ...withAuthorLevel(post), replies: post.replies.map(withAuthorLevel) }
  })
  app.put<{ Params: Id; Body: { pinned: boolean } }>('/api/admin/forum/:id/pin', {
    schema: { body: { type: 'object', required: ['pinned'], additionalProperties: false,
      properties: { pinned: { type: 'boolean' } } } },
  }, async (req, reply) => {
    const result = await db.forumPost.updateMany({ where: { id: req.params.id }, data: { pinned: req.body.pinned } })
    return result.count ? reply.code(204).send() : reply.code(404).send({ message: '找不到帖子' })
  })
  app.delete<{ Params: Id }>('/api/admin/forum/:id', async (req, reply) => {
    const result = await db.forumPost.deleteMany({ where: { id: req.params.id } })
    return result.count ? reply.code(204).send() : reply.code(404).send({ message: '找不到帖子' })
  })
  app.delete<{ Params: { id: string; replyId: string } }>('/api/admin/forum/:id/replies/:replyId', async (req, reply) => {
    const result = await db.forumReply.deleteMany({ where: { id: req.params.replyId, postId: req.params.id } })
    return result.count ? reply.code(204).send() : reply.code(404).send({ message: '找不到回复' })
  })
}
