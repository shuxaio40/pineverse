import type { Prisma, PrismaClient } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { visitor } from './visitors.js'
import { visiblePosts } from './forum.js'
import { notify } from './notifications.js'
import { grantOnce, levelTag, reward } from './economy.js'

type Db = Prisma.TransactionClient

/* 图片 id 列表存在字符串里，读出来兜底成数组 */
function imageIdsOf(raw: string) {
  try {
    const list = JSON.parse(raw) as unknown
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : []
  } catch { return [] }
}
export async function isMutual(db: Db, actor: string, target: string) {
  return 2 === await db.follow.count({ where: { OR: [{ fromId: actor, toId: target }, { fromId: target, toId: actor }] } })
}
export async function isBlocked(db: Db, actor: string, target: string) {
  return Boolean(await db.communityAction.findFirst({
    where: { kind: 'block', OR: [{ actor, target }, { actor: target, target: actor }] },
  }))
}
/* 发现流的一条动态到底属于谁：评论时用它判断权限、发通知、拼回链 */
export async function feedTarget(db: Db, meId: string, source: string, targetId: string) {
  if (source === 'oc') {
    const row = await db.character.findFirst({
      where: { id: targetId, archived: false, OR: [{ publishedAt: { not: null } }, { ownerId: meId }] },
      select: { id: true, name: true, ownerId: true, owner: { select: { name: true } } },
    })
    return row ? { authorId: row.ownerId ?? '', authorName: row.owner?.name ?? '', link: '/characters/' + row.id } : null
  }
  if (source === 'post') {
    const row = await db.forumPost.findFirst({ where: { id: targetId, ...visiblePosts(meId) },
      select: { id: true, authorId: true, author: { select: { name: true } } } })
    return row ? { authorId: row.authorId, authorName: row.author.name, link: '/forum?post=' + row.id } : null
  }
  if (source === 'reply') {
    const row = await db.forumReply.findFirst({
      where: { id: targetId, post: visiblePosts(meId) },
      select: { id: true, postId: true, authorId: true, author: { select: { name: true } } },
    })
    return row ? { authorId: row.authorId, authorName: row.author.name, link: '/forum?post=' + row.postId } : null
  }
  if (source === 'comment' || source === 'story') {
    if (source === 'comment') {
      const row = await db.comment.findFirst({ where: { id: targetId, status: 'approved' },
        select: { visitorId: true, visitor: { select: { name: true } }, character: { select: { id: true, name: true } } } })
      return row ? { authorId: row.visitorId, authorName: row.visitor.name, link: '/characters/' + row.character.id } : null
    }
    const row = await db.entryComment.findFirst({ where: { id: targetId, status: 'approved', entry: { published: true } },
      select: { visitorId: true, visitor: { select: { name: true } }, entry: { select: { id: true, title: true, characterId: true } } } })
    return row ? {
      authorId: row.visitorId, authorName: row.visitor.name,
      link: row.entry.characterId ? '/characters/' + row.entry.characterId + '#story-' + row.entry.id : '/characters?entry=' + row.entry.id + '#world',
    } : null
  }
  if (source === 'note') {
    const row = await db.spaceNote.findFirst({ where: { id: targetId, submitted: true },
      select: { id: true, authorId: true, audience: true } })
    if (!row) return null
    if (row.audience !== 'public' && row.authorId !== meId) return null
    const author = await db.visitor.findUnique({ where: { id: row.authorId }, select: { name: true } })
    return { authorId: row.authorId, authorName: author?.name ?? '',
      link: '/me?visitor=' + encodeURIComponent(author?.name ?? '') + '#space-' + row.id }
  }
  return null
}

export function communityRoutes(app: FastifyInstance, db: PrismaClient) {  app.get<{ Querystring: { following?: string } }>('/api/community/feed', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const [follows, followers, hidden] = await Promise.all([
      db.follow.findMany({ where: { fromId: me.id }, select: { toId: true } }),
      db.follow.findMany({ where: { toId: me.id }, select: { fromId: true } }),
      db.communityAction.findMany({ where: { OR: [
        { actor: me.id, kind: { in: ['block', 'hide'] } }, { target: me.id, kind: 'block' },
      ] } }),
    ])
    const following = follows.map(item => item.toId)
    const excluded = [me.id, ...hidden.map(item => item.actor === me.id ? item.target : item.actor)]
    const authors = { notIn: excluded, ...(req.query.following === '1' ? { in: following } : {}) }
    /* 投稿到发现的动态自己也要看得见：只在作者过滤里把自己放回来 */
    const noteAuthors = { notIn: excluded.filter(id => id !== me.id), ...(req.query.following === '1' ? { in: [...following, me.id] } : {}) }
    const friends = followers.map(item => item.fromId).filter(id => following.includes(id))
    const [characters, posts, comments, replies, storyComments, notes] = await Promise.all([
      db.character.findMany({ where: { ownerId: authors, archived: false, publishedAt: { not: null } },
        select: { id: true, name: true, summary: true, publishedAt: true, owner: { select: { name: true, exp: true } } }, orderBy: { publishedAt: 'desc' }, take: 40 }),
      db.forumPost.findMany({ where: { authorId: authors, ...visiblePosts(me.id) },
        select: { id: true, title: true, body: true, createdAt: true, author: { select: { name: true, exp: true } } }, orderBy: { createdAt: 'desc' }, take: 40 }),
      db.comment.findMany({ where: { visitorId: authors, status: 'approved', character: { archived: false, publishedAt: { not: null } } },
        select: { id: true, body: true, createdAt: true, visitor: { select: { name: true, exp: true } }, character: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' }, take: 40 }),
      db.forumReply.findMany({ where: { authorId: authors, post: visiblePosts(me.id) },
        select: { id: true, body: true, createdAt: true, author: { select: { name: true, exp: true } }, post: { select: { id: true, title: true } } }, orderBy: { createdAt: 'desc' }, take: 40 }),
      db.entryComment.findMany({ where: { visitorId: authors, status: 'approved', entry: { published: true } },
        select: { id: true, body: true, createdAt: true, visitor: { select: { name: true, exp: true } }, entry: { select: { id: true, title: true, characterId: true } } }, orderBy: { createdAt: 'desc' }, take: 40 }),
      db.spaceNote.findMany({ where: { authorId: noteAuthors, submitted: true, OR: [{ audience: 'public' }, { audience: 'friends', authorId: { in: friends } }, { authorId: me.id }] },
        orderBy: { createdAt: 'desc' }, take: 40 }),
    ])
    const members = await db.visitor.findMany({ where: { id: { in: notes.map(note => note.authorId) } }, select: { id: true, name: true, exp: true } })
    const names = new Map(members.map(member => [member.id, member.name]))
    const memberLevels = new Map(members.map(member => [member.id, levelTag(member.exp).level]))
    const feed = [
      ...characters.filter(row => row.owner).map(row => ({ key: 'oc', id: row.id, source: '访客 OC', title: row.name, body: row.summary, author: row.owner?.name, authorLevel: levelTag(row.owner?.exp ?? 0).level, href: '/characters/' + row.id, characterId: row.id, date: row.publishedAt })),
      ...posts.map(row => ({ key: 'post', id: row.id, source: '论坛帖子', title: row.title, body: row.body, author: row.author.name, authorLevel: levelTag(row.author.exp).level, href: '/forum?post=' + row.id, date: row.createdAt })),
      ...comments.map(row => ({ key: 'comment', id: row.id, source: '角色留言', title: row.character.name, body: row.body, author: row.visitor.name, authorLevel: levelTag(row.visitor.exp).level, href: '/characters/' + row.character.id, date: row.createdAt })),
      ...replies.map(row => ({ key: 'reply', id: row.id, source: '论坛回复', title: row.post.title, body: row.body, author: row.author.name, authorLevel: levelTag(row.author.exp).level, href: '/forum?post=' + row.post.id, date: row.createdAt })),
      ...storyComments.map(row => ({ key: 'story', id: row.id, source: '故事留言', title: row.entry.title, body: row.body, author: row.visitor.name, authorLevel: levelTag(row.visitor.exp).level,
        href: row.entry.characterId ? '/characters/' + row.entry.characterId + '#story-' + row.entry.id : '/characters?entry=' + row.entry.id + '#world', date: row.createdAt })),
      ...notes.filter(row => names.has(row.authorId)).map(row => ({ key: 'note', id: row.id, source: '空间日常', title: '空间日常', body: row.body, author: names.get(row.authorId), authorLevel: memberLevels.get(row.authorId) ?? 1, href: '/me?visitor=' + encodeURIComponent(names.get(row.authorId) ?? '') + '#space-' + row.id, date: row.createdAt })),
    ].sort((a,b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0)).slice(0, 60)
    /* 每条动态下面有几条评论：一次分组查出来，不让前端逐条发请求 */
    const counts = feed.length
      ? await db.feedComment.groupBy({ by: ['source', 'targetId'], where: { targetId: { in: feed.map(row => row.id) } }, _count: { _all: true } })
      : []
    const countOf = new Map(counts.map(row => [row.source + ':' + row.targetId, row._count._all]))
    return feed.map(row => ({ ...row, commentCount: countOf.get(row.key + ':' + row.id) ?? 0 }))
  })
  app.get('/api/community/discover', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const rows = await db.character.findMany({ where: { otherSchool: true, archived: false, publishedAt: { not: null }, ownerId: { not: me.id } },
      select: { id: true, name: true, summary: true, owner: { select: { name: true, exp: true } } }, take: 100, orderBy: { publishedAt: 'desc' } })
    return rows.map(row => ({ ...row, owner: row.owner ? { name: row.owner.name, level: levelTag(row.owner.exp).level } : null }))
  })
  app.get('/api/community/blocks', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const blocks = await db.communityAction.findMany({ where: { actor: me.id, kind: { in: ['block', 'hide', 'hide-history'] } } })
    const names = await db.visitor.findMany({ where: { id: { in: blocks.map(row => row.target) } }, select: { id: true, name: true, exp: true } })
    return blocks.flatMap(block => {
      const user = names.find(row => row.id === block.target)
      return user ? [{ name: user.name, level: levelTag(user.exp).level, kind: block.kind }] : []
    })
  })
  /* 创作榜头像旁的点赞名单；对方关闭公开点赞时只对自己可见 */
  app.get<{ Querystring: { name?: string } }>('/api/community/likers', {
    schema: { querystring: { type: 'object', properties: { name: { type: 'string', minLength: 2, maxLength: 24 } } } },
  }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const name = req.query.name?.trim().normalize('NFKC').toLowerCase()
    if (!name) return reply.code(400).send()
    const target = await db.visitor.findUnique({ where: { name },
      select: { id: true, name: true, publicLikes: true } })
    if (!target) return reply.code(404).send()
    /* 点赞名单只给被点赞的人自己看 */
    if (target.id !== me.id) return reply.code(403).send({ message: '只有被点赞的人可以查看点赞名单' })
    if (!target.publicLikes) return []
    const rows = await db.communityAction.findMany({ where: { kind: 'like', target: target.id, value: { gt: 0 } },
      select: { actor: true }, orderBy: { actor: 'asc' } })
    const ids = rows.map(row => row.actor)
    const likers = await db.visitor.findMany({ where: { id: { in: ids } }, select: { name: true }, orderBy: { name: 'asc' } })
    return likers.map(row => row.name)
  })
  app.get('/api/community/creators', async (req, reply) => {
    if (!await visitor(db, req)) return reply.code(401).send()
    const scores = await db.communityAction.groupBy({ by: ['target'], where: { kind: 'like' }, _sum: { value: true } })
    const creators = await db.visitor.findMany({ where: { OR: [
      { id: { in: scores.map(row => row.target) } }, { ownedCharacters: { some: { publishedAt: { not: null }, archived: false } } },
      { forumPosts: { some: { visibility: 'public' } } },
    ] }, select: { id: true, name: true, exp: true, publicLikes: true, _count: { select: { ownedCharacters: { where: { publishedAt: { not: null }, archived: false } }, forumPosts: { where: { visibility: 'public' } } } } } })
    const me = await visitor(db, req)
    return creators.map(row => {
      const visible = row.publicLikes || row.id === me?.id
      const likes = visible ? scores.find(score => score.target === row.id)?._sum.value ?? 0 : 0
      return { name: row.name, level: levelTag(row.exp).level, likes, heat: likes + row._count.ownedCharacters * 3 + row._count.forumPosts }
    }).sort((a, b) => b.heat - a.heat || a.name.localeCompare(b.name)).slice(0, 100)
  })
  app.put<{ Body: { kind: string; target: string; note?: string } }>('/api/community/action', {
    schema: { body: { type: 'object', required: ['kind', 'target'], additionalProperties: false, properties: {
      kind: { enum: ['block', 'unblock', 'accept', 'like', 'hide', 'unhide', 'report-user', 'report-character', 'report-post', 'report-reply', 'unfollow-me', 'hide-history', 'unhide-history'] },
      target: { type: 'string', minLength: 1, maxLength: 64 }, note: { type: 'string', maxLength: 500 },
    } } },
  }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const { kind, target, note } = req.body
    let targetId = target
    if (['block','unblock','accept','like','hide','unhide','report-user','unfollow-me','hide-history','unhide-history'].includes(kind)) {
      const user = await db.visitor.findUnique({ where: { name: target }, select: { id: true } })
      if (!user || user.id === me.id) return reply.code(404).send({ message: '找不到这位用户' })
      targetId = user.id
    } else {
      const visible = kind === 'report-character'
        ? await db.character.findFirst({ where: { id: target, archived: false, publishedAt: { not: null } }, select: { id: true } })
        : kind === 'report-post'
          ? await db.forumPost.findFirst({ where: { id: target, ...visiblePosts(me.id) }, select: { id: true } })
          : await db.forumReply.findFirst({ where: { id: target, post: visiblePosts(me.id) }, select: { id: true } })
      if (!visible) return reply.code(404).send({ message: '内容不存在' })
    }
    const data = { actor: me.id, target: targetId, kind }
    if (kind === 'unblock' || kind === 'unhide' || kind === 'unhide-history') {
      const removeKind = kind === 'unblock' ? 'block' : kind === 'unhide' ? 'hide' : 'hide-history'
      await db.communityAction.deleteMany({ where: { ...data, kind: removeKind } })
    } else if (kind === 'unfollow-me') {
      /* 让 TA 取消对我的关注：直接删掉对方指向我的一条关注关系 */
      await db.follow.deleteMany({ where: { fromId: targetId, toId: me.id } })
    } else if (kind === 'hide-history') {
      await db.communityAction.upsert({ where: { actor_target_kind: data }, create: data, update: {} })
    } else if (kind === 'like') {
      if (await isBlocked(db, me.id, targetId)) return reply.code(403).send()
      const owner = await db.visitor.findUnique({ where: { id: targetId }, select: { strangerLikes: true } })
      if (owner && !owner.strangerLikes && !await isMutual(db, me.id, targetId)) {
        return reply.code(403).send({ message: '这位用户只允许好友点赞' })
      }
      const count = await db.$executeRaw`
        INSERT INTO "CommunityAction" ("actor","target","kind","value") VALUES (${me.id},${targetId},'like',1)
        ON CONFLICT ("actor","target","kind") DO UPDATE SET "value"="value"+1 WHERE "value"<10
      `
      if (!count) return reply.code(409).send({ message: '对同一用户最多点赞 10 次' })
    } else if (kind === 'accept' || kind === 'block') {
      const saved = await db.$transaction(async tx => {
        if (kind === 'accept' && (await isBlocked(tx, me.id, targetId) || !await tx.message.findFirst({ where: { fromId: targetId, toId: me.id }, select: { id: true } }))) return false
        await tx.communityAction.upsert({ where: { actor_target_kind: data }, create: data, update: {} })
        if (kind === 'block') await tx.communityAction.deleteMany({ where: { kind: 'accept', OR: [{ actor: me.id, target: targetId }, { actor: targetId, target: me.id }] } })
        return true
      })
      if (!saved) return reply.code(403).send({ message: '当前没有可接受的会话' })
    } else {
      await db.communityAction.upsert({ where: { actor_target_kind: data }, create: { ...data, note: note?.trim() ?? '' }, update: {} })
    }
    return reply.code(204).send()
  })
  app.get<{ Params: { name: string } }>('/api/community/space/:name', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const target = await db.visitor.findUnique({ where: { name: req.params.name }, select: { id: true, exp: true } })
    if (!target || await isBlocked(db, me.id, target.id)) return reply.code(404).send()
    const own = target.id === me.id
    const audience = await isMutual(db, me.id, target.id) ? ['public','friends'] : ['public']
    const notes = await db.spaceNote.findMany({
      where: { authorId: target.id, ...(own ? {} : { audience: { in: audience } }) },
      take: 60, orderBy: { createdAt: 'desc' },
      include: {
        likes: { select: { visitorId: true } },
        replies: { orderBy: { createdAt: 'asc' }, take: 60, include: { visitor: { select: { name: true, exp: true } } } },
      },
    })
    /* 回复楼层引用了谁：一次查出来，避免每条回复单独查 */
    const replyToIds = [...new Set(notes.flatMap(note => note.replies.map(row => row.replyToId)).filter(Boolean))]
    const replyTargets = replyToIds.length
      ? await db.visitor.findMany({ where: { id: { in: replyToIds } }, select: { id: true, name: true } })
      : []
    const replyNames = new Map(replyTargets.map(row => [row.id, row.name]))
    return notes.map(note => ({
      id: note.id, body: note.body, audience: note.audience, createdAt: note.createdAt,
      authorLevel: levelTag(target.exp).level,
      imageIds: imageIdsOf(note.imageIds),
      likes: note.likes.length, liked: note.likes.some(row => row.visitorId === me.id),
      replies: note.replies.map(row => ({
        id: row.id, body: row.body, createdAt: row.createdAt, author: row.visitor.name,
        authorLevel: levelTag(row.visitor.exp).level,
        mine: row.visitorId === me.id, replyTo: replyNames.get(row.replyToId) ?? '',
        imageIds: imageIdsOf(row.imageIds),
      })),
    }))
  })
  app.post<{ Body: { body: string; audience: string; submitted?: boolean; toDiscover?: boolean; imageIds?: string[]; toForum?: boolean } }>('/api/community/space', {
    schema: { body: { type: 'object', required: ['body','audience'], properties: {
      body: { type: 'string', minLength: 1, maxLength: 2000 }, audience: { enum: ['public','friends','private'] },
      submitted: { type: 'boolean' }, toForum: { type: 'boolean' }, toDiscover: { type: 'boolean' },
      imageIds: { type: 'array', maxItems: 6, items: { type: 'string', minLength: 8, maxLength: 64 } },
    } } },
  }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const body = req.body.body.trim()
    if (!body) return reply.code(400).send()
    const images = [...new Set(req.body.imageIds ?? [])]
    if (images.length && await db.chatImage.count({ where: { id: { in: images }, ownerId: me.id } }) !== images.length) return reply.code(400).send({ message: '图片不存在，请重新上传' })
    const toForum = req.body.toForum === true && req.body.audience !== 'private'
    /* 投稿到发现是独立的开关：只有勾了才会进发现流 */
    const toDiscover = req.body.toDiscover === true && req.body.audience !== 'private'
    const note = await db.spaceNote.create({
      data: {
        body, audience: req.body.audience,
        submitted: toDiscover || (req.body.submitted === true && req.body.audience !== 'private'),
        imageIds: JSON.stringify(images), authorId: me.id,
      },
    })
    /* 投稿到论坛：顺手建一条带作者名的帖子 */
    let post: { id: string } | null = null
    if (toForum) {
      post = await db.forumPost.create({
        data: {
          title: ('【空间日常】' + body.split('\n')[0]).slice(0, 100),
          body: [body, '', '—— ' + me.name + ' 的空间动态 ——'].join('\n').slice(0, 4900),
          board: 'hot', visibility: 'public', imageIds: JSON.stringify(images), authorId: me.id,
        },
        select: { id: true },
      })
    }
    return reply.code(201).send({ ...note, postId: post?.id ?? null })
  })
  app.post<{ Params: { id: string }; Body: { like: boolean } }>('/api/community/space/:id/like', {
    schema: { body: { type: 'object', required: ['like'], additionalProperties: false, properties: { like: { type: 'boolean' } } } },
  }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const note = await db.spaceNote.findUnique({ where: { id: req.params.id }, select: { id: true, authorId: true, audience: true } })
    if (!note) return reply.code(404).send()
    if (note.authorId !== me.id) {
      if (note.audience === 'private') return reply.code(403).send({ message: '这条动态不公开' })
      if (await isBlocked(db, me.id, note.authorId)) return reply.code(403).send({ message: '无法与对方互动' })
    }
    if (req.body.like) {
      await db.spaceLike.upsert({
        where: { noteId_visitorId: { noteId: note.id, visitorId: me.id } },
        create: { noteId: note.id, visitorId: me.id }, update: {},
      })
    } else {
      await db.spaceLike.deleteMany({ where: { noteId: note.id, visitorId: me.id } })
    }
    if (note.authorId !== me.id && req.body.like) {
      /* 点赞方与被赞方各结算一次经验，取消再赞不会重复 */
      await grantOnce(db, 'note-like:' + note.id + ':' + me.id, me.id, reward.likeGiven, '点赞空间动态')
      await grantOnce(db, 'note-liked:' + note.id + ':' + me.id, note.authorId, reward.likeReceived, '空间动态被点赞')
      await notify(db, { visitorId: note.authorId, kind: 'like', title: me.name + ' 赞了你的空间动态', body: '', link: '/me?visitor=' + encodeURIComponent(me.name) + '#space-' + note.id })
    }
    const likes = await db.spaceLike.count({ where: { noteId: note.id } })
    return { likes, liked: req.body.like }
  })
  app.post<{ Params: { id: string }; Body: { body: string; replyTo?: string; imageIds?: string[] } }>('/api/community/space/:id/replies', {
    schema: { body: { type: 'object', required: ['body'], additionalProperties: false, properties: {
      body: { type: 'string', minLength: 1, maxLength: 1000 },
      replyTo: { type: 'string', minLength: 1, maxLength: 64 },
      imageIds: { type: 'array', maxItems: 3, items: { type: 'string', minLength: 8, maxLength: 64 } },
    } } },
  }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const note = await db.spaceNote.findUnique({ where: { id: req.params.id }, select: { id: true, authorId: true, audience: true } })
    if (!note) return reply.code(404).send()
    if (note.audience === 'private' && note.authorId !== me.id) return reply.code(403).send({ message: '这条动态不公开' })
    if (await isBlocked(db, me.id, note.authorId)) return reply.code(403).send({ message: '无法与对方互动' })
    /* 回复某一楼：把被回复的人记下来，显示成「回复 @某某」 */
    const replyTarget = req.body.replyTo
      ? await db.visitor.findUnique({ where: { name: req.body.replyTo }, select: { id: true, name: true } })
      : null
    const images = [...new Set(req.body.imageIds ?? [])]
    if (images.length && await db.chatImage.count({ where: { id: { in: images }, ownerId: me.id } }) !== images.length) return reply.code(400).send({ message: '图片不存在，请重新上传' })
    const saved = await db.spaceReply.create({
      data: { noteId: note.id, visitorId: me.id, replyToId: replyTarget?.id ?? '', body: req.body.body.trim().slice(0, 1000),
        imageIds: JSON.stringify(images) },
      include: { visitor: { select: { name: true } } },
    })
    if (note.authorId !== me.id) {
      await notify(db, { visitorId: note.authorId, kind: 'comment', title: me.name + ' 评论了你的空间动态', body: saved.body, link: '/me?visitor=' + encodeURIComponent(me.name) + '#space-' + note.id })
    }
    if (replyTarget && replyTarget.id !== note.authorId && replyTarget.id !== me.id) {
      const owner = await db.visitor.findUnique({ where: { id: note.authorId }, select: { name: true } })
      await notify(db, { visitorId: replyTarget.id, kind: 'comment', title: me.name + ' 回复了你的评论', body: saved.body, link: '/me?visitor=' + encodeURIComponent(owner?.name ?? '') + '#space-' + note.id })
    }
    return reply.code(201).send({
      id: saved.id, body: saved.body, createdAt: saved.createdAt, author: saved.visitor.name, mine: true,
      replyTo: replyTarget?.name ?? '', imageIds: imageIdsOf(saved.imageIds),
    })
  })
  /* 转发：把这条空间动态发成一条论坛帖子 */
  app.post<{ Params: { id: string } }>('/api/community/space/:id/share', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const note = await db.spaceNote.findUnique({ where: { id: req.params.id }, select: { id: true, authorId: true, audience: true, body: true, imageIds: true } })
    if (!note) return reply.code(404).send()
    if (note.audience === 'private' && note.authorId !== me.id) return reply.code(403).send({ message: '这条动态不公开' })
    const author = await db.visitor.findUnique({ where: { id: note.authorId }, select: { name: true } })
    const from = author?.name ?? '一位访客'
    /* 正文只留一份：帖子详情里已经有标题和转发说明，不再把同名内容重复一遍 */
    const text = note.body.replace(/\n*——\s*(转发自|来自).*?空间.*$/s, '').trim()
    const post = await db.forumPost.create({
      data: {
        title: ('【空间转发】' + text.split('\n')[0]).slice(0, 100),
        body: [text, '', '—— 转发自 ' + from + ' 的空间 ——'].join('\n').slice(0, 4900),
        board: 'hot', visibility: 'public', imageIds: note.imageIds, authorId: me.id,
      },
      select: { id: true },
    })
    return reply.code(201).send(post)
  })
  app.delete<{ Params: { id: string } }>('/api/community/space/:id', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    await db.spaceNote.deleteMany({ where: { id: req.params.id, authorId: me.id } })
    return reply.code(204).send()
  })
  /* 自己的评论自己删 */
  app.delete<{ Params: { id: string; replyId: string } }>('/api/community/space/:id/replies/:replyId', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const removed = await db.spaceReply.deleteMany({ where: { id: req.params.replyId, noteId: req.params.id, visitorId: me.id } })
    if (!removed.count) return reply.code(404).send({ message: '找不到这条评论，或者不是你自己发的' })
    const note = await db.spaceNote.findUnique({ where: { id: req.params.id }, select: { authorId: true, body: true } })
    const count = await db.spaceReply.count({ where: { noteId: req.params.id } })
    return { count, noteAuthorId: note?.authorId ?? '' }
  })
  /* ---------- 发现流评论：能评论、能楼中楼、能带图 / 表情 ---------- */
  app.get<{ Querystring: { source?: string; target?: string } }>('/api/community/feed/comments', {
    schema: { querystring: { type: 'object', properties: {
      source: { type: 'string', minLength: 2, maxLength: 16 }, target: { type: 'string', minLength: 8, maxLength: 64 },
    } } },
  }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const source = req.query.source ?? ''
    const target = req.query.target ?? ''
    if (!await feedTarget(db, me.id, source, target)) return reply.code(404).send({ message: '这条动态已经不在了' })
    const rows = await db.feedComment.findMany({
      where: { source, targetId: target }, orderBy: { createdAt: 'asc' }, take: 200,
      include: { author: { select: { name: true, exp: true } } },
    })
    return rows.map(row => ({
      id: row.id, body: row.body, createdAt: row.createdAt, author: row.author.name, authorLevel: levelTag(row.author.exp).level,
      mine: row.authorId === me.id, replyTo: row.replyToName,
      replyToId: row.replyToId, imageIds: imageIdsOf(row.imageIds),
    }))
  })
  app.post<{ Body: { source: string; target: string; body: string; replyToId?: string; imageIds?: string[] } }>('/api/community/feed/comments', {
    schema: { body: { type: 'object', required: ['source', 'target', 'body'], additionalProperties: false, properties: {
      source: { enum: ['oc', 'post', 'reply', 'comment', 'story', 'note'] },
      target: { type: 'string', minLength: 8, maxLength: 64 },
      body: { type: 'string', minLength: 1, maxLength: 1000 },
      replyToId: { type: 'string', minLength: 8, maxLength: 64 },
      imageIds: { type: 'array', maxItems: 3, items: { type: 'string', minLength: 8, maxLength: 64 } },
    } } },
  }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const { source, target } = req.body
    const owner = await feedTarget(db, me.id, source, target)
    if (!owner) return reply.code(404).send({ message: '这条动态已经不在了' })
    /* 楼中楼：只能引用同一条动态下面的评论 */
    const parent = req.body.replyToId
      ? await db.feedComment.findFirst({ where: { id: req.body.replyToId, source, targetId: target },
        select: { id: true, authorId: true, author: { select: { name: true } } } })
      : null
    const images = [...new Set(req.body.imageIds ?? [])]
    if (images.length && await db.chatImage.count({ where: { id: { in: images }, ownerId: me.id } }) !== images.length) return reply.code(400).send({ message: '图片不存在，请重新上传' })
    const saved = await db.feedComment.create({
      data: {
        source, targetId: target, authorId: me.id, body: req.body.body.trim().slice(0, 1000),
        replyToId: parent?.id ?? '', replyToName: parent?.author.name ?? '',
        imageIds: JSON.stringify(images),
      },
      include: { author: { select: { name: true, exp: true } } },
    })
    if (owner.authorId && owner.authorId !== me.id) {
      await notify(db, { visitorId: owner.authorId, actorId: me.id, actorName: me.name, kind: 'comment',
        title: me.name + ' 评论了你的动态', body: saved.body, link: owner.link })
    }
    if (parent && parent.authorId !== me.id && parent.authorId !== owner.authorId) {
      await notify(db, { visitorId: parent.authorId, actorId: me.id, actorName: me.name, kind: 'comment',
        title: me.name + ' 回复了你的评论', body: saved.body, link: owner.link })
    }
    return reply.code(201).send({
      id: saved.id, body: saved.body, createdAt: saved.createdAt, author: saved.author.name, authorLevel: levelTag(saved.author.exp).level,
      mine: true, replyTo: saved.replyToName, replyToId: saved.replyToId, imageIds: imageIdsOf(saved.imageIds),
    })
  })
  app.delete<{ Params: { id: string } }>('/api/community/feed/comments/:id', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send()
    const row = await db.feedComment.findUnique({ where: { id: req.params.id }, select: { id: true, authorId: true, source: true, targetId: true } })
    if (!row || row.authorId !== me.id) return reply.code(404).send({ message: '找不到这条评论，或者不是你自己发的' })
    await db.feedComment.deleteMany({ where: { id: row.id, authorId: me.id } })
    await db.feedComment.deleteMany({ where: { replyToId: row.id } })
    const count = await db.feedComment.count({ where: { source: row.source, targetId: row.targetId } })
    return { count }
  })
}
export function adminReports(app: FastifyInstance, db: PrismaClient) {
  app.get('/api/admin/reports', () => db.communityAction.findMany({ where: { kind: { startsWith: 'report-' }, value: 0 }, take: 100 }))
  app.post<{ Body: { actor: string; target: string; kind: string } }>('/api/admin/reports/resolve', async (req, reply) => {
    const { actor, target, kind } = req.body
    if (![actor,target,kind].every(value => typeof value === 'string') || !kind.startsWith('report-')) return reply.code(400).send()
    await db.communityAction.updateMany({ where: { actor, target, kind }, data: { value: 1 } })
    return reply.code(204).send()
  })
}
