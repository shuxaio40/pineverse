import type { FastifyInstance, FastifyRequest } from 'fastify'
import { Prisma, type PrismaClient } from '@prisma/client'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { digest, hashPassword, verifyPassword } from './auth.js'
import { mediaLimit, publicCharacter } from './media.js'
import { settings } from './site.js'
import { visiblePosts } from './forum.js'
import { normalizeImage } from './images.js'
import { grantOnce, levelTag, reward } from './economy.js'

const identity = { body: { type: 'object', additionalProperties: false, required: ['name', 'password'], properties: {
  name: { type: 'string', minLength: 2, maxLength: 24, pattern: '^[\\p{L}\\p{N}_-]+$' },
  password: { type: 'string', minLength: 12, maxLength: 128 },
} } }
type Credentials = { name: string; password: string }
type Registration = {
  name: string; password: string; channel: 'qq' | 'wechat'
  email?: string; emailCode?: string; wechatTicket?: string
  phone: string; phoneCode: string
}
type Id = { id: string }
const ttl = 8 * 60 * 60
const defaultImageBudget = 128 * 1024 * 1024
const cookie = (token: string, age: number) => `pine_visitor=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${age}`
const tokenOf = (request: FastifyRequest) => request.headers.cookie?.match(/(?:^|;\s*)pine_visitor=([a-f0-9]{64})(?:;|$)/)?.[1]
/* 在线状态：同一账号 1 分钟内只写一次，避免每次请求都更新数据库 */
const activeWrites = new Map<string, number>()
export async function visitor(db: PrismaClient, request: FastifyRequest) {
  const token = tokenOf(request)
  if (!token) return null
  const row = await db.visitorSession.findUnique({
    where: { tokenHash: digest(token) },
    include: { visitor: { select: { id: true, name: true, exp: true, pinecones: true, examPassedAt: true, examScore: true, publicHistory: true, publicLikes: true, strangerLikes: true, lastActive: true } } },
  })
  if (!row || row.expiresAt <= new Date()) return null
  const now = Date.now()
  if (now - (activeWrites.get(row.visitorId) ?? 0) >= 60_000) {
    activeWrites.set(row.visitorId, now)
    await db.visitor.updateMany({ where: { id: row.visitorId }, data: { lastActive: new Date(now) } })
  }
  return row.visitor
}
const publicProfile = { name: true, exp: true } as const
async function resolveSharedHistory(db: PrismaClient, raw: string) {
  const rows = JSON.parse(raw) as { kind: string; id: string }[]
  const [characters, posts] = await Promise.all([
    db.character.findMany({ where: { ...publicCharacter, id: { in: rows.filter(row => row.kind === '角色').map(row => row.id) } }, select: { id: true, name: true } }),
    db.forumPost.findMany({ where: { visibility: 'public', id: { in: rows.filter(row => row.kind === '帖子').map(row => row.id) } }, select: { id: true, title: true } }),
  ])
  return rows.flatMap(row => {
    const character = row.kind === '角色' && characters.find(item => item.id === row.id)
    const post = row.kind === '帖子' && posts.find(item => item.id === row.id)
    return character ? [{ kind: '角色', characterId: character.id, title: character.name, href: '/characters/' + character.id }]
      : post ? [{ kind: '帖子', title: post.title, href: '/forum?post=' + post.id }] : []
  })
}
const commentFields = { id: true, body: true, createdAt: true, visitor: { select: publicProfile } } as const

export function visitorRoutes(app: FastifyInstance, db: PrismaClient, admin: boolean, imageBudget = defaultImageBudget, secureHost?: string, friendsOnly = false) {
  if (admin) {
    app.get('/api/admin/comments', async () => {
      const [characterNotes, entryNotes] = await Promise.all([
        db.comment.findMany({
          select: { ...commentFields, status: true, character: { select: { name: true } } },
          orderBy: { createdAt: 'desc' }, take: 200,
        }),
        db.entryComment.findMany({
          select: { ...commentFields, status: true, entry: { select: { id: true, title: true } } },
          orderBy: { createdAt: 'desc' }, take: 200,
        }),
      ])
      return [...characterNotes, ...entryNotes]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 200)
    })
    app.put<{ Params: Id; Body: { status: string } }>('/api/admin/comments/:id', {
      schema: { body: { type: 'object', required: ['status'], additionalProperties: false,
        properties: { status: { enum: ['approved', 'rejected'] } } } },
    }, async (req, reply) => {
      const character = await db.comment.updateMany({ where: { id: req.params.id }, data: { status: req.body.status } })
      const entry = character.count ? { count: 1 } : await db.entryComment.updateMany({ where: { id: req.params.id }, data: { status: req.body.status } })
      return entry.count ? reply.code(204).send() : reply.code(404).send({ message: '找不到留言' })
    })
    return
  }
  let registrations = 0
  let registrationReset = 0
  let loginChecks = 0
  let loginReset = 0
  const loginAttempts = new Map<string, number>()
  const phonePattern = /^1[3-9]\d{9}$/
  const qqPattern = /^\d{5,11}@(?:qq|foxmail)\.com$/i
  const codeCooldown = new Map<string, number>()
  let codeSends = 0
  let codeSendReset = 0
  const freshCode = () => randomInt(100000, 1000000).toString()

  /* 本地模拟发码：验证码直接返回给前端展示；接真实邮件/短信时把 devCode 改为发送并移除该字段 */
  app.post<{ Body: { channel: 'email' | 'phone'; target: string } }>('/api/visitor/verify/send', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['channel', 'target'], properties: {
      channel: { enum: ['email', 'phone'] }, target: { type: 'string', minLength: 5, maxLength: 120 },
    } } },
  }, async (req, reply) => {
    if (friendsOnly) return reply.code(403).send()
    const target = req.body.target.trim().toLowerCase()
    if (req.body.channel === 'email' && !qqPattern.test(target)) return reply.code(400).send({ message: '请填写有效的 QQ 邮箱（qq.com 或 foxmail.com）' })
    if (req.body.channel === 'phone' && !phonePattern.test(target)) return reply.code(400).send({ message: '请填写有效的 11 位手机号' })
    const taken = req.body.channel === 'email'
      ? await db.visitor.findUnique({ where: { qqEmail: target }, select: { id: true } })
      : await db.visitor.findUnique({ where: { phone: target }, select: { id: true } })
    if (taken) return reply.code(409).send({ message: req.body.channel === 'email' ? '这个 QQ 邮箱已经注册过' : '这个手机号已经注册过' })
    const now = Date.now()
    if (now >= codeSendReset) { codeSends = 0; codeSendReset = now + 60_000 }
    if (codeSends >= 20) return reply.code(429).send({ message: '发码太频繁，稍后再试' })
    const key = req.body.channel + ':' + target
    if (now - (codeCooldown.get(key) ?? 0) < 60_000) return reply.code(429).send({ message: '请 60 秒后再获取验证码' })
    codeSends++
    codeCooldown.set(key, now)
    const code = freshCode()
    await db.verifyCode.create({ data: { target, channel: req.body.channel, code, purpose: 'register', expiresAt: new Date(now + 5 * 60_000) } })
    return { devCode: code, expiresIn: 300 }
  })

  /* 微信扫码本地模拟：生成一次性二维码票据，扫码确认后才能用于注册 */
  app.post('/api/visitor/wechat/ticket', async (_req, reply) => {
    if (friendsOnly) return reply.code(403).send()
    const ticket = randomBytes(16).toString('hex')
    await db.verifyCode.create({ data: { target: ticket, channel: 'wechat', code: 'scan', purpose: 'wechat', expiresAt: new Date(Date.now() + 5 * 60_000) } })
    return { ticket }
  })
  app.post<{ Body: { ticket: string } }>('/api/visitor/wechat/confirm', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['ticket'], properties: {
      ticket: { type: 'string', minLength: 16, maxLength: 64 },
    } } },
  }, async (req, reply) => {
    if (friendsOnly) return reply.code(403).send()
    const row = await db.verifyCode.findFirst({ where: { target: req.body.ticket, channel: 'wechat', purpose: 'wechat' }, orderBy: { createdAt: 'desc' } })
    if (!row || row.expiresAt <= new Date()) return reply.code(410).send({ message: '二维码已过期，请重新获取' })
    if (!row.usedAt) await db.verifyCode.update({ where: { id: row.id }, data: { usedAt: new Date() } })
    return { authorized: true }
  })

  const registrationSchema = { body: { type: 'object', additionalProperties: false,
    required: ['name', 'password', 'channel', 'phone', 'phoneCode'],
    properties: {
      name: { type: 'string', minLength: 2, maxLength: 24, pattern: '^[\\p{L}\\p{N}_-]+$' },
      password: { type: 'string', minLength: 12, maxLength: 128 },
      channel: { enum: ['qq', 'wechat'] },
      email: { type: 'string', minLength: 5, maxLength: 120 },
      emailCode: { type: 'string', minLength: 6, maxLength: 6 },
      wechatTicket: { type: 'string', minLength: 16, maxLength: 64 },
      phone: { type: 'string', minLength: 11, maxLength: 11 },
      phoneCode: { type: 'string', minLength: 6, maxLength: 6 },
    } } }
  app.post<{ Body: Registration }>('/api/visitor/register', { schema: registrationSchema }, async (req, reply) => {
    if (friendsOnly || !(await settings(db)).registration) return reply.code(403).send({ message: '访客注册已关闭' })
    const now = Date.now()
    if (now >= registrationReset) { registrations = 0; registrationReset = now + 60_000 }
    if (registrations >= 12) return reply.code(429).send({ message: '注册尝试过多，请稍后再试' })
    registrations++
    const name = req.body.name.normalize('NFKC').toLowerCase()
    if (!/^[\p{L}\p{N}_-]{2,24}$/u.test(name)) return reply.code(400).send({ message: '昵称格式无效' })
    const phone = req.body.phone.trim()
    if (!phonePattern.test(phone)) return reply.code(400).send({ message: '请填写有效的 11 位手机号' })
    const email = req.body.channel === 'qq' ? req.body.email?.trim().toLowerCase() ?? '' : ''
    const ticket = req.body.channel === 'wechat' ? req.body.wechatTicket?.trim() ?? '' : ''
    if (req.body.channel === 'qq') {
      if (!qqPattern.test(email)) return reply.code(400).send({ message: '请填写有效的 QQ 邮箱' })
      if (!/^\d{6}$/.test(req.body.emailCode ?? '')) return reply.code(400).send({ message: '请填写 6 位邮箱验证码' })
      if (await db.visitor.findUnique({ where: { qqEmail: email }, select: { id: true } })) return reply.code(409).send({ message: '这个 QQ 邮箱已经注册过' })
    } else if (!ticket) {
      return reply.code(400).send({ message: '请先用微信扫码授权' })
    }
    if (await db.visitor.findUnique({ where: { name }, select: { id: true } })) return reply.code(409).send({ message: '昵称已使用' })
    if (await db.visitor.findUnique({ where: { phone }, select: { id: true } })) return reply.code(409).send({ message: '这个手机号已经注册过' })

    const fresh = { expiresAt: { gt: new Date() }, usedAt: null }
    const phoneRow = await db.verifyCode.findFirst({ where: { target: phone, channel: 'phone', purpose: 'register', ...fresh }, orderBy: { createdAt: 'desc' } })
    if (!phoneRow || phoneRow.code !== req.body.phoneCode) return reply.code(400).send({ message: '手机号验证码不正确或已过期' })
    let emailRow: { id: string; code: string } | null = null
    let wechatRow: { id: string } | null = null
    if (req.body.channel === 'qq') {
      emailRow = await db.verifyCode.findFirst({ where: { target: email, channel: 'email', purpose: 'register', ...fresh }, orderBy: { createdAt: 'desc' } })
      if (!emailRow || emailRow.code !== req.body.emailCode) return reply.code(400).send({ message: '邮箱验证码不正确或已过期' })
    } else {
      wechatRow = await db.verifyCode.findFirst({ where: { target: ticket, channel: 'wechat', purpose: 'wechat', usedAt: { not: null }, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } })
      if (!wechatRow) return reply.code(400).send({ message: '微信扫码尚未完成，请先扫码授权' })
    }
    const passwordHash = await hashPassword(req.body.password)
    let account
    try {
      account = await db.$transaction(async tx => {
        const spend = async (id: string) => {
          const result = await tx.verifyCode.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } })
          if (!result.count) throw new Error('验证码已被使用')
        }
        await spend(phoneRow.id)
        if (emailRow) await spend(emailRow.id)
        return tx.visitor.create({ data: {
          name, passwordHash, pinecones: 20, phone,
           publicFollowing: true, publicFollowers: true, publicHistory: true,
          qqEmail: req.body.channel === 'qq' ? email : null,
          wechatOpenId: req.body.channel === 'wechat' ? ticket : null,
          bindMethod: req.body.channel,
        } })
      })
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') return reply.code(409).send({ message: '昵称、邮箱或手机号已被使用' })
      if ((error as Error).message === '验证码已被使用') return reply.code(400).send({ message: '验证码已被使用，请重新获取' })
      throw error
    }
    const token = randomBytes(32).toString('hex')
    const previous = tokenOf(req)
    await db.$transaction([
      db.visitorSession.deleteMany({ where: { OR: [{ expiresAt: { lte: new Date() } }, ...(previous ? [{ tokenHash: digest(previous) }] : [])] } }),
      db.visitorSession.create({ data: { tokenHash: digest(token), visitorId: account.id, expiresAt: new Date(Date.now() + ttl * 1000) } }),
    ])
    return reply.header('Set-Cookie', cookie(token, ttl) + (secureHost && req.headers.host === secureHost ? '; Secure' : '')).send({ name: account.name })
  })

  /* 登录人机验证：九宫格点出所有松果，票据一次性且 5 分钟有效 */
  const captchaSvg = (pines: number[]) => {
    const cells: string[] = []
    for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
      const index = row * 3 + col
      const x = col * 80
      const y = row * 80
      cells.push(`<rect x="${x + 1}" y="${y + 1}" width="78" height="78" rx="8" fill="#fffef7" stroke="#d3dac8"/>`)
      if (pines.includes(index)) {
        cells.push(`<path d="M${x + 40} ${y + 20}c12 0 20 10 20 23s-9 25-20 25-20-12-20-25 8-23 20-23Z" fill="#8b5a2b"/>`)
        cells.push(`<path d="M${x + 29} ${y + 36}l22 8M${x + 29} ${y + 48}l22 8M${x + 33} ${y + 27}l14 6" stroke="#5c3a1a" stroke-width="2" stroke-linecap="round"/>`)
      } else {
        cells.push(`<path d="M${x + 40} ${y + 64}V${y + 22}M${x + 40} ${y + 34}l-12-10M${x + 40} ${y + 42}l13-11M${x + 40} ${y + 50}l-11-9" stroke="#27543b" stroke-width="3" stroke-linecap="round"/>`)
        cells.push(`<path d="M${x + 28} ${y + 24}l8 3-3 8ZM${x + 53} ${y + 31}l-8 2 3 8Z" fill="#27543b"/>`)
      }
    }
    return `<svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg">${cells.join('')}</svg>`
  }
  let captchaWindow = 0
  let captchaCount = 0
  app.post('/api/visitor/captcha', async (_req, reply) => {
    const now = Date.now()
    if (now >= captchaWindow) {
      captchaWindow = now + 60_000
      captchaCount = 0
      if (friendsOnly) await db.verifyCode.deleteMany({ where: { expiresAt: { lte: new Date(now) } } })
    }
    if (captchaCount >= 60) return reply.code(429).send()
    captchaCount++
    const id = randomBytes(12).toString('hex')
    const pool = Array.from({ length: 9 }, (_, index) => index)
    for (let index = pool.length - 1; index > 0; index--) {
      const other = randomInt(0, index + 1)
      ;[pool[index], pool[other]] = [pool[other], pool[index]]
    }
    const pines = pool.slice(0, randomInt(3, 5)).sort((a, b) => a - b)
    await db.verifyCode.create({ data: { target: id, channel: 'captcha', code: pines.join(','), purpose: 'captcha',
      expiresAt: new Date(Date.now() + 5 * 60_000) } })
    return { id, svg: captchaSvg(pines) }
  })
  const loginSchema = { body: { type: 'object', additionalProperties: false, required: ['name', 'password', 'captchaId', 'captcha'], properties: {
    name: { type: 'string', minLength: 2, maxLength: 24, pattern: '^[\\p{L}\\p{N}_-]+$' },
    password: { type: 'string', minLength: 12, maxLength: 128 },
    captchaId: { type: 'string', minLength: 24, maxLength: 24 },
    captcha: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 8 }, minItems: 3, maxItems: 4, uniqueItems: true },
  } } }
  app.post<{ Body: Credentials & { captchaId: string; captcha: number[] } }>('/api/visitor/signup', { schema: loginSchema }, async (req, reply) => {
    if (!friendsOnly || !(await settings(db)).registration) return reply.code(403).send({ message: '注册已关闭' })
    const name = req.body.name.normalize('NFKC').toLowerCase()
    if (!/^[\p{L}\p{N}_-]{2,24}$/u.test(name)) return reply.code(400).send({ message: '昵称格式无效' })
    const challenge = await db.verifyCode.findFirst({ where: { target: req.body.captchaId, channel: 'captcha',
      purpose: 'captcha', usedAt: null, expiresAt: { gt: new Date() } } })
    if (!challenge) return reply.code(400).send({ message: '人机验证已过期，请刷新验证码' })
    const consumed = await db.verifyCode.updateMany({ where: { id: challenge.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } })
    if (!consumed.count) return reply.code(400).send()
    if ([...req.body.captcha].sort((a, b) => a - b).join(',') !== challenge.code) {
      return reply.code(400).send({ message: '人机验证未通过，请重新点选松果' })
    }
    const now = Date.now()
    if (now >= registrationReset) { registrations = 0; registrationReset = now + 60_000 }
    if (registrations >= 12 || loginChecks >= 4) return reply.code(429).send({ message: '注册繁忙，请稍后再试' })
    registrations++
    loginChecks++
    const token = randomBytes(32).toString('hex')
    try {
      await db.visitor.create({ data: {
        name, passwordHash: await hashPassword(req.body.password), pinecones: 20,
        sessions: { create: { tokenHash: digest(token), expiresAt: new Date(now + ttl * 1000) } },
      } })
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') return reply.code(409).send({ message: '昵称已使用' })
      throw error
    } finally { loginChecks-- }
    return reply.header('Set-Cookie', cookie(token, ttl) + (secureHost && req.headers.host === secureHost ? '; Secure' : '')).code(201).send({ name })
  })
  app.post<{ Body: Credentials & { captchaId: string; captcha: number[] } }>('/api/visitor/login', { schema: loginSchema }, async (req, reply) => {
    const name = req.body.name.normalize('NFKC').toLowerCase()
    if (!/^[\p{L}\p{N}_-]{2,24}$/u.test(name)) return reply.code(400).send({ message: '昵称格式无效' })
    const challenge = await db.verifyCode.findFirst({ where: { target: req.body.captchaId, channel: 'captcha',
      purpose: 'captcha', usedAt: null, expiresAt: { gt: new Date() } } })
    if (!challenge) return reply.code(400).send({ message: '人机验证已过期，请刷新验证码' })
    const consumed = await db.verifyCode.updateMany({ where: { id: challenge.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } })
    if (!consumed.count) return reply.code(400).send()
    if ([...req.body.captcha].sort((a, b) => a - b).join(',') !== challenge.code) {
      return reply.code(400).send({ message: '人机验证未通过，请重新点选松果' })
    }
    if (loginChecks >= 4) return reply.code(429).send({ message: '登录繁忙，请稍后再试' })
    loginChecks++
    let account
    try {
      account = await db.visitor.findUnique({ where: { name } })
      const now = Date.now()
      if (now >= loginReset) { loginAttempts.clear(); loginReset = now + 60_000 }
      const attemptKey = account ? name : ''
      const attempts = loginAttempts.get(attemptKey) ?? 0
      if (attempts >= 6) return reply.code(429).send({ message: '登录尝试过多，请稍后再试' })
      loginAttempts.set(attemptKey, attempts + 1)
      if (!await verifyPassword(req.body.password, account?.passwordHash) || !account) {
        return reply.code(401).send({ message: '昵称或密码不正确' })
      }
      loginAttempts.delete(attemptKey)
    } finally { loginChecks-- }
    const token = randomBytes(32).toString('hex')
    const previous = tokenOf(req)
    await db.$transaction([
      db.visitorSession.deleteMany({ where: { OR: [{ expiresAt: { lte: new Date() } }, ...(previous ? [{ tokenHash: digest(previous) }] : [])] } }),
      db.visitorSession.create({ data: { tokenHash: digest(token), visitorId: account.id, expiresAt: new Date(Date.now() + ttl * 1000) } }),
    ])
    return reply.header('Set-Cookie', cookie(token, ttl) + (secureHost && req.headers.host === secureHost ? '; Secure' : '')).send({ name: account.name })
  })
  app.get('/api/visitor/profile', async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send({ message: '请先登录访客账号' })
    const [own, following, followers, comments, storyComments, liked, storyFavorites] = await Promise.all([
      db.visitor.findUniqueOrThrow({ where: { id: account.id },
        select: { publicActivity: true, publicFollowing: true, publicFollowers: true, publicHistory: true, publicLikes: true, strangerLikes: true, friendAlias: true, gender: true, region: true, name: true, bio: true, discoverable: true, qqEmail: true, phone: true, bindMethod: true } }),
      db.follow.findMany({ where: { fromId: account.id }, select: { to: { select: publicProfile } } }),
      db.follow.findMany({ where: { toId: account.id }, select: { from: { select: publicProfile } } }),
      db.comment.findMany({ where: { visitorId: account.id, character: publicCharacter },
        select: { id: true, body: true, status: true, character: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' }, take: 100 }),
      db.entryComment.findMany({ where: { visitorId: account.id, entry: { published: true } },
        select: { id: true, body: true, status: true, entry: { select: { id: true, title: true, characterId: true } } },
        orderBy: { createdAt: 'desc' }, take: 100 }),
      db.reaction.findMany({ where: { visitorId: account.id, liked: true, character: publicCharacter },
        select: { character: { select: { id: true, name: true, summary: true, category: true } } } }),
      db.entryReaction.findMany({ where: { visitorId: account.id, favorite: true, entry: { published: true } },
        select: { entry: { select: { id: true, title: true, characterId: true } } } }),
    ])
    const maskPhone = (value: string | null) => value ? value.slice(0, 3) + '****' + value.slice(-4) : ''
    const maskEmail = (value: string | null) => value ? value.replace(/^(\d{3})\d+@/, '$1***@') : ''
    return { friendId: own.friendAlias ?? account.id, customFriendId: own.friendAlias ?? '', publicActivity: own.publicActivity, publicFollowing: own.publicFollowing, publicFollowers: own.publicFollowers, publicHistory: own.publicHistory, publicLikes: own.publicLikes, strangerLikes: own.strangerLikes, gender: own.gender, region: own.region, name: own.name, bio: own.bio, discoverable: own.discoverable,
      binding: { method: own.bindMethod, qqEmail: maskEmail(own.qqEmail), phone: maskPhone(own.phone) },
      following: following.map(row => row.to.name), followers: followers.map(row => row.from.name),
      levels: Object.fromEntries([
        ...following.map(row => [row.to.name, levelTag(row.to.exp).level]),
        ...followers.map(row => [row.from.name, levelTag(row.from.exp).level]),
      ]),
      comments, storyComments, liked: liked.map(row => row.character), storyFavorites: storyFavorites.map(row => row.entry) }
  })
  app.put<{ Body: { name: string; bio: string; discoverable: boolean; friendId?: string; gender?: string; region?: string; publicActivity?: boolean; publicFollowing?: boolean; publicFollowers?: boolean; publicHistory?: boolean; publicLikes?: boolean; strangerLikes?: boolean } }>('/api/visitor/profile', {
    schema: { body: { type: 'object', required: ['name', 'bio', 'discoverable'], additionalProperties: false,
      properties: {
        name: { type: 'string', minLength: 2, maxLength: 24, pattern: '^[\\p{L}\\p{N}_-]+$' },
        bio: { type: 'string', maxLength: 200 },
        friendId: { type: 'string', maxLength: 24 },
        gender: { enum: ['', '女', '男', '其他'] },
        region: { type: 'string', maxLength: 24 },
        publicActivity: { type: 'boolean' },
        publicFollowing: { type: 'boolean' }, publicFollowers: { type: 'boolean' }, publicHistory: { type: 'boolean' },
        publicLikes: { type: 'boolean' }, strangerLikes: { type: 'boolean' },
        discoverable: { type: 'boolean' },
      } } },
  }, async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send({ message: '请先登录访客账号' })
    const name = req.body.name.normalize('NFKC').toLowerCase()
    if (!/^[\p{L}\p{N}_-]{2,24}$/u.test(name)) return reply.code(400).send({ message: '昵称只能使用文字、数字、下划线和短横线，2–24 个字符' })
    if (name !== account.name) return reply.code(409).send({ message: '请在成长面板修改昵称' })
    const friendAlias = req.body.friendId?.trim().normalize('NFKC').toLowerCase()
    if (friendAlias && !/^[a-z0-9_-]{4,24}$/.test(friendAlias)) {
      return reply.code(400).send({ message: '好友 ID 请输入 4–24 位字母、数字、下划线或短横线' })
    }
    const region = req.body.region?.trim()
    if (region && !/^[\p{L} .·-]{1,24}$/u.test(region)) {
      return reply.code(400).send({ message: '地区只填省份或城市名' })
    }
    try {
      await db.visitor.update({ where: { id: account.id }, data: {
        bio: req.body.bio, discoverable: req.body.discoverable,
        friendAlias: friendAlias === undefined ? undefined : friendAlias || null,
        gender: req.body.gender, region, publicActivity: req.body.publicActivity, publicFollowing: req.body.publicFollowing,
        publicFollowers: req.body.publicFollowers, publicHistory: req.body.publicHistory,
        publicLikes: req.body.publicLikes, strangerLikes: req.body.strangerLikes,
        ...(req.body.publicHistory === false ? { sharedHistory: '[]' } : {}),
      } })
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') return reply.code(409).send({ message: '昵称或好友 ID 已被使用' })
      throw error
    }
    return { name }
  })
  const findProfile = async (request: FastifyRequest, name: string) => {
    const account = await visitor(db, request)
    if (!account) return null
    const target = await db.visitor.findUnique({
      where: { name }, select: { id: true, name: true, bio: true, exp: true, discoverable: true, publicActivity: true, publicFollowing: true, publicFollowers: true, publicHistory: true, publicLikes: true, sharedHistory: true, lastActive: true },
    })
    if (!target || target.id === account.id || target.discoverable) return target
    const connected = await db.follow.findFirst({
      where: { OR: [{ fromId: account.id, toId: target.id }, { toId: account.id, fromId: target.id }] },
      select: { fromId: true },
    })
    if (connected) return target
    if (await db.message.findFirst({
      where: { OR: [{ fromId: account.id, toId: target.id }, { toId: account.id, fromId: target.id }] }, select: { id: true },
    })) return target
    const forumAuthor = await db.forumPost.findFirst({ where: { authorId: target.id, ...visiblePosts(account.id) }, select: { id: true } })
    if (forumAuthor || await db.character.findFirst({ where: { ownerId: target.id, otherSchool: true, ...publicCharacter }, select: { id: true } })) return target
    const forumReply = await db.forumReply.findFirst({
      where: { authorId: target.id, post: visiblePosts(account.id) }, select: { id: true },
    })
    return forumReply ? target : null
  }

  app.put<{ Body: { items: { kind: string; id: string }[] } }>('/api/visitor/shared-history', {
    schema: { body: { type: 'object', required: ['items'], properties: {
      items: { type: 'array', maxItems: 30, items: { type: 'object', required: ['kind', 'id'], additionalProperties: false,
        properties: { kind: { enum: ['角色', '帖子'] }, id: { type: 'string', minLength: 1, maxLength: 40 } } } },
    } } },
  }, async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send()
    await db.visitor.updateMany({ where: { id: account.id, publicHistory: true }, data: { sharedHistory: JSON.stringify(req.body.items) } })
    return reply.code(204).send()
  })

  app.get<{ Querystring: { q: string } }>('/api/visitor/search', {
    schema: { querystring: { type: 'object', required: ['q'], properties: { q: { type: 'string', minLength: 1, maxLength: 64 } } } },
  }, async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send({ message: '请先登录松界账号' })
    const query = req.query.q.trim().normalize('NFKC').toLowerCase()
    if (!query) return { users: [], posts: [] }
    const [users, posts, characters] = await Promise.all([
      db.visitor.findMany({
        where: { discoverable: true, OR: [{ name: { contains: query } }, { friendAlias: query }, { id: query, friendAlias: null }] },
        select: { name: true, exp: true }, orderBy: { name: 'asc' }, take: 12,
      }),
      db.forumPost.findMany({
        where: { AND: [visiblePosts(account.id), { OR: [{ title: { contains: query } }, { body: { contains: query } }] }] },
        select: { id: true, title: true, author: { select: { name: true, exp: true } } }, orderBy: { createdAt: 'desc' }, take: 15,
      }),
      db.character.findMany({
        where: { publishedAt: { not: null }, archived: false, ...(account ? {} : { otherSchool: false }),
          OR: [{ name: { contains: query } }, { summary: { contains: query } }, { tags: { contains: query } }] },
        select: { id: true, name: true, summary: true, tags: true }, orderBy: { name: 'asc' }, take: 15,
      }),
    ])
    return {
      users: users.map(user => ({ ...user, level: levelTag(user.exp).level })),
      posts: posts.map(post => ({ id: post.id, title: post.title, author: { name: post.author.name, level: levelTag(post.author.exp).level } })),
      characters,
    }
  })
  /* 当前用户对所有好友的备注：用于在各处同时显示「备注（原名）」 */
  app.get('/api/visitor/remarks', async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send()
    const rows = await db.follow.findMany({ where: { fromId: account.id, remark: { not: '' } },
      select: { to: { select: { name: true } }, remark: true } })
    return rows.map(row => ({ name: row.to.name, remark: row.remark }))
  })
  /* 关系列表里每个用户的关注 / 粉丝 / 获赞数量 */
  app.get<{ Querystring: { names?: string } }>('/api/visitor/social-stats', {
    schema: { querystring: { type: 'object', properties: { names: { type: 'string', maxLength: 2000 } } } },
  }, async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send()
    const names = (req.query.names ?? '').split(',').map(value => value.trim()).filter(Boolean).slice(0, 100)
    if (!names.length) return {}
    const targets = await db.visitor.findMany({ where: { name: { in: names } },
      select: { id: true, name: true, publicFollowing: true, publicFollowers: true, publicActivity: true, publicLikes: true } })
    const ids = targets.map(row => row.id)
    const [following, followers, likes, posts] = await Promise.all([
      db.follow.groupBy({ by: ['fromId'], where: { fromId: { in: ids } }, _count: { fromId: true } }),
      db.follow.groupBy({ by: ['toId'], where: { toId: { in: ids } }, _count: { toId: true } }),
      db.communityAction.groupBy({ by: ['target'], where: { target: { in: ids }, kind: 'like' }, _sum: { value: true } }),
      db.forumPost.groupBy({ by: ['authorId'], where: { authorId: { in: ids }, visibility: 'public' }, _count: { authorId: true } }),
    ])
    /* groupBy 的 key 名固定，按 id 逐项取值；未公开的关系与点赞不对外统计 */
    return Object.fromEntries(targets.map(target => {
      const mine = target.id === account.id
      return [target.name, {
        following: mine || target.publicFollowing ? following.find(row => row.fromId === target.id)?._count.fromId ?? 0 : 0,
        followers: mine || target.publicFollowers ? followers.find(row => row.toId === target.id)?._count.toId ?? 0 : 0,
        likes: mine || target.publicActivity && target.publicLikes ? likes.find(row => row.target === target.id)?._sum.value ?? 0 : 0,
        posts: mine || target.publicActivity ? posts.find(row => row.authorId === target.id)?._count.authorId ?? 0 : 0,
      }]
    }))
  })
  app.get<{ Params: { name: string } }>('/api/visitor/user/:name', async (req, reply) => {
    const target = await findProfile(req, req.params.name)
    if (!target) return reply.code(404).send({ message: '无法查看这个主页' })
    const [following, followers, reactions, likedStories, posts, comments, storyComments] = await Promise.all([
      target.publicFollowing ? db.follow.findMany({ where: { fromId: target.id }, select: { to: { select: publicProfile } }, take: 100 }) : [],
      target.publicFollowers ? db.follow.findMany({ where: { toId: target.id }, select: { from: { select: publicProfile } }, take: 100 }) : [],
      target.publicActivity ? db.reaction.findMany({ where: { visitorId: target.id, liked: true, character: publicCharacter }, select: { character: { select: { id: true, name: true } } }, take: 100 }) : [],
      target.publicActivity ? db.entryReaction.findMany({ where: { visitorId: target.id, liked: true, entry: { published: true } }, select: { entry: { select: { id: true, title: true, characterId: true } } }, take: 100 }) : [],
      target.publicActivity ? db.forumPost.findMany({ where: { authorId: target.id, visibility: 'public' }, select: { id: true, title: true }, orderBy: { createdAt: 'desc' }, take: 100 }) : [],
      target.publicActivity ? db.comment.findMany({ where: { visitorId: target.id, status: 'approved', character: publicCharacter }, select: { id: true, body: true, character: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' }, take: 100 }) : [],
      target.publicActivity ? db.entryComment.findMany({ where: { visitorId: target.id, status: 'approved', entry: { published: true } }, select: { id: true, body: true, entry: { select: { id: true, title: true, characterId: true } } }, orderBy: { createdAt: 'desc' }, take: 100 }) : [],
    ])
    const viewer = await visitor(db, req)
    const followed = viewer && await db.follow.findUnique({ where: { fromId_toId: { fromId: viewer.id, toId: target.id } }, select: { remark: true } })
    const followsViewer = viewer && await db.follow.findUnique({ where: { fromId_toId: { fromId: target.id, toId: viewer.id } }, select: { fromId: true } })
    const isFriend = Boolean(followed && followsViewer)
    /* 对方是否把我拉进了「不看我的足迹」名单 */
    const historyHidden = viewer ? Boolean(await db.communityAction.findUnique({
      where: { actor_target_kind: { actor: target.id, target: viewer.id, kind: 'hide-history' } }, select: { actor: true },
    })) : false
    /* 我是否把 TA 拉进了「不看我的足迹」名单 */
    const viewerHidHistory = viewer ? Boolean(await db.communityAction.findUnique({
      where: { actor_target_kind: { actor: viewer.id, target: target.id, kind: 'hide-history' } }, select: { actor: true },
    })) : false
    const userLike = viewer ? await db.communityAction.findUnique({
      where: { actor_target_kind: { actor: viewer.id, target: target.id, kind: 'like' } }, select: { value: true },
    }) : null
    const history = target.publicHistory && !historyHidden ? await resolveSharedHistory(db, target.sharedHistory) : []
    /* 名字旁展示的获赞总数：角色被赞 + 帖子被赞 + 用户收到的点赞 */
    const [characterLikes, postLikes, userLikes] = await Promise.all([
      db.reaction.count({ where: { liked: true, character: { ownerId: target.id, publishedAt: { not: null }, archived: false } } }),
      db.forumLike.count({ where: { post: { authorId: target.id } } }),
      db.communityAction.aggregate({ where: { target: target.id, kind: 'like' }, _sum: { value: true } }),
    ])
    return {
      name: target.name, bio: target.bio, level: levelTag(target.exp).level, followed: Boolean(followed), followsViewer: Boolean(followsViewer), isFriend, remark: isFriend && followed ? followed.remark : '', activityVisible: target.publicActivity, followingVisible: target.publicFollowing, followersVisible: target.publicFollowers, historyVisible: target.publicHistory, historyHidden, viewerHidHistory, likesVisible: target.publicLikes, likedUser: Boolean(userLike?.value), lastActive: target.lastActive.toISOString(), history,
      likesReceived: characterLikes + postLikes + (userLikes._sum.value ?? 0),
      myLikes: userLike?.value ?? 0,
      following: following.map(row => row.to.name), followers: followers.map(row => row.from.name),
      levels: Object.fromEntries([
        ...following.map(row => [row.to.name, levelTag(row.to.exp).level]),
        ...followers.map(row => [row.from.name, levelTag(row.from.exp).level]),
      ]),
      liked: reactions.map(row => row.character), likedStories: likedStories.map(row => row.entry),
      posts, comments, storyComments,
    }
  })
  /* 名字旁的点赞：像 QQ 资料卡那样只能加、不能取消 */
  app.post<{ Params: { name: string }; Body: { like?: boolean } }>('/api/visitor/user/:name/like', {
    schema: { body: { type: 'object', additionalProperties: false,
      properties: { like: { type: 'boolean' } } } },
  }, async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send({ message: '请先登录访客账号' })
    const target = await db.visitor.findUnique({ where: { name: req.params.name },
      select: { id: true, strangerLikes: true, publicLikes: true } })
    if (!target || target.id === account.id) return reply.code(404).send({ message: '找不到这位访客' })
    if (req.body.like === false) return reply.code(409).send({ message: '资料卡点赞不能取消' })
    const blocked = await db.communityAction.findFirst({
      where: { kind: 'block', OR: [{ actor: account.id, target: target.id }, { actor: target.id, target: account.id }] }, select: { actor: true },
    })
    if (blocked) return reply.code(403).send({ message: '你们之间存在屏蔽关系' })
    const mutual = 2 === await db.follow.count({ where: { OR: [{ fromId: account.id, toId: target.id }, { fromId: target.id, toId: account.id }] } })
    if (!target.strangerLikes && !mutual) return reply.code(403).send({ message: '这位用户只允许好友点赞' })
    /* 同一个人最多攒 10 个赞，和创作榜的点赞上限一致 */
    const added = await db.$executeRaw`
      INSERT INTO "CommunityAction" ("actor","target","kind","value") VALUES (${account.id},${target.id},'like',1)
      ON CONFLICT ("actor","target","kind") DO UPDATE SET "value"="value"+1 WHERE "value"<10
    `
    if (!added) return reply.code(409).send({ message: '已经赞满了，留点给别人吧' })
    /* 给资料卡点赞：点赞的人与被赞的人都拿经验，第几次点赞作为去重键，最多结算 10 次 */
    const seq = await db.communityAction.findUnique({
      where: { actor_target_kind: { actor: account.id, target: target.id, kind: 'like' } }, select: { value: true },
    })
    const slot = seq?.value ?? 1
    await grantOnce(db, 'user-like:' + target.id + ':' + account.id + ':' + slot, account.id, reward.likeGiven, '给对方点赞')
    await grantOnce(db, 'user-liked:' + target.id + ':' + account.id + ':' + slot, target.id, reward.likeReceived, '收到资料卡点赞')
    /* 名字旁显示的是获赞总数：角色被赞 + 帖子被赞 + 资料卡收到的赞，和主页接口保持一致 */
    const [userLikes, mine, characterLikes, postLikes] = await Promise.all([
      db.communityAction.aggregate({ where: { target: target.id, kind: 'like' }, _sum: { value: true } }),
      db.communityAction.findUnique({ where: { actor_target_kind: { actor: account.id, target: target.id, kind: 'like' } }, select: { value: true } }),
      db.reaction.count({ where: { liked: true, character: { ownerId: target.id, publishedAt: { not: null }, archived: false } } }),
      db.forumLike.count({ where: { post: { authorId: target.id } } }),
    ])
    return {
      liked: true,
      likes: characterLikes + postLikes + (userLikes._sum.value ?? 0),
      mine: mine?.value ?? 0,
    }
  })
  app.put<{ Params: { name: string }; Body: { remark: string } }>('/api/visitor/user/:name/remark', {
    schema: { body: { type: 'object', required: ['remark'], additionalProperties: false, properties: { remark: { type: 'string', maxLength: 32 } } } },
  }, async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send()
    const target = await db.visitor.findUnique({ where: { name: req.params.name }, select: { id: true } })
    if (!target) return reply.code(404).send({ message: '找不到这位访客' })
    const remark = req.body.remark.trim()
    const saved = await db.$transaction(async tx => {
      const reverse = await tx.follow.findUnique({ where: { fromId_toId: { fromId: target.id, toId: account.id } } })
      if (!reverse) return false
      const result = await tx.follow.updateMany({ where: { fromId: account.id, toId: target.id }, data: { remark } })
      return result.count === 1
    })
    return saved ? { remark } : reply.code(403).send({ message: '只能给互相关注的好友设置备注' })
  })

  app.get<{ Params: { name: string; field: string } }>('/api/visitor/user/:name/:field', async (req, reply) => {
    const field = req.params.field
    if (field !== 'avatar' && field !== 'background') return reply.code(404).send()
    const target = await findProfile(req, req.params.name)
    if (!target) return reply.code(404).send()
    const record = await db.visitor.findUnique({ where: { id: target.id }, select: { avatar: true, background: true } })
    const image = record?.[field]
    return image ? reply.type('image/jpeg').send(Buffer.from(image)) : reply.code(404).send()
  })

  for (const field of ['avatar', 'background'] as const) {
    const path = '/api/visitor/profile/' + field
    app.get(path, async (req, reply) => {
      const account = await visitor(db, req)
      if (!account) return reply.code(401).send()
      const record = await db.visitor.findUnique({ where: { id: account.id }, select: { avatar: true, background: true } })
      const image = record?.[field]
      return image ? reply.type('image/jpeg').send(Buffer.from(image)) : reply.code(404).send()
    })
    app.put<{ Body: Buffer }>(path, { bodyLimit: mediaLimit }, async (req, reply) => {
      const account = await visitor(db, req)
      if (!account) return reply.code(401).send({ message: '请先登录访客账号' })
      const data = await normalizeImage(req.body, 'jpeg', mediaLimit)
      if (!data) {
        return reply.code(400).send({ message: '图片格式无效' })
      }
      const column = field === 'avatar' ? Prisma.sql`"avatar"` : Prisma.sql`"background"`
      const saved = await db.$executeRaw`
        UPDATE "Visitor" SET ${column} = ${data}
        WHERE "id" = ${account.id}
          AND (SELECT COALESCE(SUM(COALESCE(length("avatar"), 0) + COALESCE(length("background"), 0)), 0)
               FROM "Visitor") - COALESCE(length(${column}), 0) + ${data.length} <= ${imageBudget}
      `
      if (!saved) return reply.code(413).send({ message: '站点图片存储空间不足' })
      return reply.code(204).send()
    })
  }
  app.get<{ Params: Id }>('/api/visitor/friend/:id', async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send({ message: '请先登录访客账号' })
    const id = req.params.id.toLowerCase()
    const target = await db.visitor.findFirst({ where: {
      id: { not: account.id }, discoverable: true,
      OR: [{ friendAlias: id }, { id, friendAlias: null }],
    }, select: { id: true, name: true } })
    return target ?? reply.code(404).send({ message: '找不到该 ID，或对方未开启查找' })
  })
  app.put<{ Body: { name?: string; id?: string; follow: boolean } }>('/api/visitor/follow', {
    schema: { body: { type: 'object', required: ['follow'], additionalProperties: false,
      oneOf: [{ required: ['name'] }, { required: ['id'] }],
      properties: { name: { type: 'string', minLength: 2, maxLength: 24 }, id: { type: 'string', pattern: '^[a-f0-9-]{36}$' }, follow: { type: 'boolean' } } } },
  }, async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send({ message: '请先登录访客账号' })
    const target = await db.visitor.findUnique({ where: req.body.id ? { id: req.body.id } : { name: req.body.name!.trim().normalize('NFKC').toLowerCase() },
      select: { id: true, discoverable: true } })
    if (!target || target.id === account.id || (req.body.follow && !target.discoverable && !await db.follow.findUnique({ where: { fromId_toId: { fromId: target.id, toId: account.id } } }))) {
      return reply.code(404).send({ message: '找不到允许关注的访客' })
    }
    const data = { fromId: account.id, toId: target.id }
    if (req.body.follow) await db.follow.upsert({ where: { fromId_toId: data }, create: data, update: {} })
    else await db.follow.deleteMany({ where: data })
    return reply.code(204).send()
  })
  app.get('/api/visitor/me', async req => {
    const account = await visitor(db, req)
    const favorites = account ? await db.character.findMany({
      where: { ...publicCharacter, reactions: { some: { visitorId: account.id, favorite: true } } },
      select: { id: true, name: true, summary: true, category: true }, orderBy: { sortOrder: 'asc' },
    }) : []
    const stories = account ? await db.entryReaction.findMany({
      where: { visitorId: account.id, favorite: true, entry: { published: true } },
      select: { entry: { select: { id: true, title: true, characterId: true } } },
    }) : []
    return { name: account?.name ?? null, publicHistory: account?.publicHistory ?? false, favorites, storyFavorites: stories.map(row => row.entry) }
  })
  app.post('/api/visitor/logout', async (req, reply) => {
    const token = tokenOf(req)
    if (token) await db.visitorSession.deleteMany({ where: { tokenHash: digest(token) } })
    return reply.header('Set-Cookie', cookie('', 0) + (secureHost && req.headers.host === secureHost ? '; Secure' : '')).code(204).send()
  })
  const path = '/api/characters/:id/interaction'
  app.get<{ Params: Id }>(path, async (req, reply) => {
    const characterId = req.params.id
    if (!await db.character.findFirst({ where: { id: characterId, ...publicCharacter }, select: { id: true } })) {
      return reply.code(404).send({ message: '找不到角色' })
    }
    const account = await visitor(db, req)
    const [likes, rating, comments, own] = await Promise.all([
      db.reaction.count({ where: { characterId, liked: true } }),
      db.reaction.aggregate({ where: { characterId }, _avg: { rating: true }, _count: { rating: true } }),
      /* 未登录访客看不到角色留言 */
      account ? db.comment.findMany({ where: { characterId, status: 'approved' }, select: commentFields, orderBy: { createdAt: 'desc' }, take: 50 }) : [],
      account ? db.reaction.findUnique({ where: { visitorId_characterId: { visitorId: account.id, characterId } },
        select: { favorite: true, liked: true, rating: true } }) : null,
    ])
    return {
      likes, rating: rating._avg.rating, ratings: rating._count.rating, own, signedIn: Boolean(account),
      comments: comments.map(row => ({ ...row, authorLevel: levelTag(row.visitor.exp).level })),
    }
  })
  app.put<{ Params: Id; Body: { favorite: boolean; liked: boolean; rating: number | null } }>(path, {
    schema: { body: { type: 'object', additionalProperties: false, required: ['favorite', 'liked', 'rating'], properties: {
      favorite: { type: 'boolean' }, liked: { type: 'boolean' }, rating: { anyOf: [{ type: 'integer', minimum: 1, maximum: 5 }, { type: 'null' }] },
    } } },
  }, async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send({ message: '请先登录访客账号' })
    if (!(await settings(db)).reactions) return reply.code(403).send({ message: '访客互动已关闭' })
    const characterId = req.params.id
    const character = await db.character.findFirst({ where: { id: characterId, ...publicCharacter }, select: { id: true, ownerId: true } })
    if (!character) return reply.code(404).send({ message: '找不到角色' })
    const previous = await db.reaction.findUnique({
      where: { visitorId_characterId: { visitorId: account.id, characterId } }, select: { liked: true, favorite: true },
    })
    await db.reaction.upsert({
      where: { visitorId_characterId: { visitorId: account.id, characterId } },
      create: { ...req.body, visitorId: account.id, characterId }, update: req.body,
    })
    /* 点赞 / 收藏结算经验：动手的人拿小头，被赞被收藏的人拿大头，同一个人对同一个角色只算一次 */
    if (req.body.liked && !previous?.liked) {
      await grantOnce(db, 'like:' + characterId + ':' + account.id, account.id, reward.likeGiven, '点赞角色')
      if (character.ownerId !== account.id) await grantOnce(db, 'liked:' + characterId + ':' + account.id, character.ownerId, reward.likeReceived, '角色被点赞')
    }
    if (req.body.favorite && !previous?.favorite) {
      await grantOnce(db, 'fav:' + characterId + ':' + account.id, account.id, reward.favoriteGiven, '收藏角色')
      if (character.ownerId !== account.id) await grantOnce(db, 'faved:' + characterId + ':' + account.id, character.ownerId, reward.favoriteReceived, '角色被收藏')
    }
    return reply.code(204).send()
  })
  /* 排行榜/列表用：只切换点赞，不动收藏与评分 */
  app.post<{ Params: Id; Body: { like: boolean } }>('/api/characters/:id/like', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['like'], properties: { like: { type: 'boolean' } } } },
  }, async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send({ message: '请先登录访客账号' })
    if (!(await settings(db)).reactions) return reply.code(403).send({ message: '访客互动已关闭' })
    const characterId = req.params.id
    const character = await db.character.findFirst({ where: { id: characterId, ...publicCharacter }, select: { id: true, ownerId: true } })
    if (!character) return reply.code(404).send({ message: '找不到角色' })
    if (req.body.like) {
      const previous = await db.reaction.findUnique({
        where: { visitorId_characterId: { visitorId: account.id, characterId } }, select: { liked: true },
      })
      await db.reaction.upsert({
        where: { visitorId_characterId: { visitorId: account.id, characterId } },
        create: { visitorId: account.id, characterId, liked: true }, update: { liked: true },
      })
      /* 从「没赞」变成「赞了」才结算，取消再点赞不会重复拿经验 */
      if (!previous?.liked) {
        await grantOnce(db, 'like:' + characterId + ':' + account.id, account.id, reward.likeGiven, '点赞角色')
        if (character.ownerId !== account.id) await grantOnce(db, 'liked:' + characterId + ':' + account.id, character.ownerId, reward.likeReceived, '角色被点赞')
      }
    } else {
      await db.reaction.updateMany({ where: { visitorId: account.id, characterId }, data: { liked: false } })
    }
    const likes = await db.reaction.count({ where: { characterId, liked: true } })
    return { likes, liked: req.body.like }
  })
  app.post<{ Params: Id; Body: { body: string } }>(path + '/comments', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['body'], properties: {
      body: { type: 'string', minLength: 1, maxLength: 1000, pattern: '\\S' },
    } } },
  }, async (req, reply) => {
    const account = await visitor(db, req)
    if (!account) return reply.code(401).send({ message: '请先登录访客账号' })
    if (!account.examPassedAt) return reply.code(403).send({ message: '先通过入站答题（10 题答对 7 题）才能留言', code: 'exam' })
    if (!(await settings(db)).comments) return reply.code(403).send({ message: '留言已关闭' })
    const characterId = req.params.id
    if (!await db.character.findFirst({ where: { id: characterId, ...publicCharacter }, select: { id: true } })) return reply.code(404).send({ message: '找不到角色' })
    const saved = await db.$executeRaw`
      INSERT INTO "Comment" ("id", "characterId", "visitorId", "body", "createdAt")
      SELECT ${randomUUID()}, ${characterId}, ${account.id}, ${req.body.body.trim()}, ${Date.now()}
      WHERE (SELECT COUNT(*) FROM "Comment" WHERE "visitorId" = ${account.id} AND "status" = 'pending') < 10
    `
    if (!saved) {
      return reply.code(429).send({ message: '待审核留言过多' })
    }
    return reply.code(201).send({ message: '留言已提交，审核通过后公开' })
  })
}
