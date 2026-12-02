import type { FastifyInstance } from 'fastify'
import type { PrismaClient } from '@prisma/client'
import { visitor } from './visitors.js'

/* 等级体系：模仿 B 站 Lv1–Lv6 的经验阈值 */
export const levels = [
  { level: 1, need: 0, title: '松果新手' },
  { level: 2, need: 200, title: '森林常客' },
  { level: 3, need: 1500, title: '故事收集者' },
  { level: 4, need: 4500, title: '里世界向导' },
  { level: 5, need: 10800, title: '松界名人' },
  { level: 6, need: 28800, title: '传说居民' },
] as const

export const levelOf = (exp: number) => {
  let index = 0
  for (let i = 0; i < levels.length; i++) if (exp >= levels[i].need) index = i
  const current = levels[index]
  const next = levels[index + 1] ?? null
  return {
    level: current.level, title: current.title, exp,
    need: current.need, next: next?.need ?? null,
    progress: next ? Math.round((exp - current.need) / (next.need - current.need) * 100) : 100,
    toNext: next ? next.need - exp : 0,
  }
}

/* 互动经验：主动点赞/投果给操作者，被点赞/被收藏给内容作者 */
export const reward = {
  likeGiven: 2, likeReceived: 5,
  favoriteGiven: 3, favoriteReceived: 10,
  tipGiven: 2, tipReceived: 6,
}

/* 每日经验上限：一天内所有途径（互动、被互动、签到、投果）加起来最多这么多。
 * 默认 100，想调就在环境变量里设 PINE_DAILY_EXP_CAP。 */
export const dailyExpCap = (() => {
  const raw = Number(process.env.PINE_DAILY_EXP_CAP)
  return Number.isInteger(raw) && raw > 0 ? raw : 100
})()

const startOfToday = () => {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  return date
}

/* 今天已经拿到多少经验：只统计经验流水，和实际发放口径一致 */
export async function expToday(db: PrismaClient, visitorId: string) {
  const sum = await db.expRecord.aggregate({
    where: { visitorId, createdAt: { gte: startOfToday() } },
    _sum: { amount: true },
  })
  return sum._sum.amount ?? 0
}

/* 等级徽章数据：和别人一起显示时只需要等级和称号 */
export const levelTag = (exp: number) => {
  const info = levelOf(exp)
  return { level: info.level, title: info.title }
}

/*
 * 一次性经验：同一个 key 只结算一次，重复点赞/收藏不会刷经验。
 * 先写流水抢唯一键，写成功才加经验，避免并发下重复计分。
 * 每日上限在这里兜底：超出上限时流水仍写（占住 key），但只发放剩下的额度。
 */
export async function grantOnce(db: PrismaClient, key: string, visitorId: string | null | undefined, amount: number, reason = '') {
  if (!visitorId || amount <= 0) return null
  const used = await expToday(db, visitorId)
  const real = Math.min(amount, Math.max(0, dailyExpCap - used))
  try {
    await db.expRecord.create({ data: { key, visitorId, amount: real, reason } })
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') return null
    throw error
  }
  return award(db, visitorId, real)
}

/* 松果价格表 */
export const price = {
  signBase: 10, signStreakStep: 2, signStreakCap: 7,
  signExp: 5,
  makeup: 30, makeupMonthly: 5,
  rename: 100,
  tip: 1, tipDailyPerCharacter: 2, tipDailyTotal: 10, tipExp: 2,
  chargeMin: 5, chargeMax: 200,
  welcome: 20,
}

export const isoDay = (date = new Date()) => {
  const pad = (value: number) => String(value).padStart(2, '0')
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
}
const shiftDay = (day: string, delta: number) => {
  const date = new Date(day + 'T00:00:00')
  date.setDate(date.getDate() + delta)
  return isoDay(date)
}
export function streakOf(days: string[]) {
  const set = new Set(days)
  const today = isoDay()
  let cursor = set.has(today) ? today : shiftDay(today, -1)
  let count = 0
  while (set.has(cursor)) { count++; cursor = shiftDay(cursor, -1) }
  return count
}

export async function signState(db: PrismaClient, visitorId: string) {
  const rows = await db.signRecord.findMany({ where: { visitorId }, select: { day: true }, orderBy: { day: 'asc' } })
  const days = rows.map(row => row.day)
  return { days, streak: streakOf(days), total: days.length, today: isoDay(), signedToday: days.includes(isoDay()) }
}

/* 加经验与松果：统一入口，避免各处算出不同的数值 */
export async function award(db: PrismaClient, visitorId: string, exp: number, pinecones = 0) {
  if (!exp && !pinecones) return null
  return db.visitor.update({
    where: { id: visitorId },
    data: { exp: { increment: exp }, pinecones: { increment: pinecones } },
    select: { exp: true, pinecones: true },
  })
}

export async function economyState(db: PrismaClient, visitorId: string) {
  const [account, state, todayExp] = await Promise.all([
    db.visitor.findUniqueOrThrow({ where: { id: visitorId }, select: { name: true, exp: true, pinecones: true, examPassedAt: true, examScore: true } }),
    signState(db, visitorId),
    expToday(db, visitorId),
  ])
  return {
    name: account.name, exp: account.exp, pinecones: account.pinecones,
    level: levelOf(account.exp),
    examPassed: Boolean(account.examPassedAt), examScore: account.examScore,
    daily: { exp: todayExp, cap: dailyExpCap, remaining: Math.max(0, dailyExpCap - todayExp) },
    sign: { days: state.days, streak: state.streak, total: state.total, signedToday: state.signedToday },
    price,
  }
}

export function economyRoutes(app: FastifyInstance, db: PrismaClient) {
  /* 我的成长与资产 */
  app.get('/api/economy/me', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    return economyState(db, me.id)
  })

  /* 签到记录（日历、首页小日历共用） */
  app.get('/api/signin', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    return signState(db, me.id)
  })

  /* 每日签到：领松果，连续天数越多领得越多 */
  app.post('/api/signin', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const day = isoDay()
    const exists = await db.signRecord.findUnique({ where: { visitorId_day: { visitorId: me.id, day } }, select: { day: true } })
    if (exists) return reply.code(409).send({ message: '今天已经签到过了' })
    await db.signRecord.create({ data: { visitorId: me.id, day } })
    const state = await signState(db, me.id)
    const bonus = Math.min(state.streak, price.signStreakCap) * price.signStreakStep
    const pine = price.signBase + bonus
    /* 签到经验也写进流水，才会计入每日上限 */
    await grantOnce(db, 'sign:' + me.id + ':' + day, me.id, price.signExp, '每日签到')
    const saved = await award(db, me.id, 0, pine)
    return {
      reward: pine, streak: state.streak, total: state.total, days: state.days,
      exp: saved?.exp ?? 0, pinecones: saved?.pinecones ?? 0, level: levelOf(saved?.exp ?? 0),
    }
  })

  /* 补签：花松果补回漏掉的日子（最近 31 天内、已过去的天，每月最多 5 次） */
  app.post<{ Body: { day: string } }>('/api/signin/makeup', {
    schema: { body: { type: 'object', required: ['day'], additionalProperties: false,
      properties: { day: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' } } } },
  }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const day = req.body.day
    const today = isoDay()
    if (day >= today) return reply.code(400).send({ message: '只能补签过去的日子' })
    if (day < shiftDay(today, -31)) return reply.code(400).send({ message: '只能补签最近 31 天内的日子' })
    const exists = await db.signRecord.findUnique({ where: { visitorId_day: { visitorId: me.id, day } }, select: { day: true } })
    if (exists) return reply.code(409).send({ message: '这天已经签过了' })
    /* 同一天补签多次会累计，所以按补签当天（createdAt 是今天）来数本月用量 */
    const used = await db.signRecord.count({ where: { visitorId: me.id, createdAt: { gte: new Date(today + 'T00:00:00') }, NOT: { day: today } } })
    if (used >= price.makeupMonthly) return reply.code(429).send({ message: `本月最多补签 ${price.makeupMonthly} 天，下个月再来吧` })
    const consume = price.makeup
    const paid = await db.visitor.updateMany({
      where: { id: me.id, pinecones: { gte: consume } },
      data: { pinecones: { decrement: consume } },
    })
    if (!paid.count) return reply.code(402).send({ message: `补签需要 ${consume} 颗松果，你的松果不够` })
    await db.signRecord.create({ data: { visitorId: me.id, day } })
    const state = await signState(db, me.id)
    return { day, cost: consume, streak: state.streak, total: state.total, days: state.days, used: used + 1, limit: price.makeupMonthly }
  })

  /* 花松果改名 */
  app.post<{ Body: { name: string } }>('/api/economy/rename', {
    schema: { body: { type: 'object', required: ['name'], additionalProperties: false,
      properties: { name: { type: 'string', minLength: 2, maxLength: 24 } } } },
  }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const name = req.body.name.normalize('NFKC').toLowerCase()
    if (!/^[\p{L}\p{N}_-]{2,24}$/u.test(name)) return reply.code(400).send({ message: '昵称只能使用文字、数字、下划线和短横线，2–24 个字符' })
    if (name === me.name) return reply.code(400).send({ message: '和现在的昵称一样' })
    const taken = await db.visitor.findUnique({ where: { name }, select: { id: true } })
    if (taken) return reply.code(409).send({ message: '这个昵称已经有人用了' })
    const cost = price.rename
    const paid = await db.$transaction(async tx => {
      const charged = await tx.visitor.updateMany({ where: { id: me.id, pinecones: { gte: cost } }, data: { pinecones: { decrement: cost } } })
      if (!charged.count) return false
      await tx.visitor.update({ where: { id: me.id }, data: { name } })
      return true
    })
    if (!paid) return reply.code(402).send({ message: `改名需要 ${cost} 颗松果，你的松果不够` })
    const saved = await db.visitor.findUniqueOrThrow({ where: { id: me.id }, select: { pinecones: true } })
    return { name, cost, pinecones: saved.pinecones }
  })

  /* 投果：1 颗松果投一颗果，每个角色每天最多 2 颗 */
  app.post<{ Body: { characterId: string } }>('/api/economy/tip', {
    schema: { body: { type: 'object', required: ['characterId'], additionalProperties: false,
      properties: { characterId: { type: 'string', maxLength: 64 } } } },
  }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const character = await db.character.findFirst({
      where: { id: req.body.characterId, publishedAt: { not: null }, archived: false }, select: { id: true, ownerId: true },
    })
    if (!character) return reply.code(404).send({ message: '找不到角色' })
    const day = isoDay()
    const [own, all] = await Promise.all([
      db.support.count({ where: { visitorId: me.id, characterId: character.id, kind: 'tip', day } }),
      db.support.count({ where: { visitorId: me.id, kind: 'tip', day } }),
    ])
    if (own >= price.tipDailyPerCharacter) return reply.code(429).send({ message: `同一个角色每天最多投 ${price.tipDailyPerCharacter} 颗果` })
    if (all >= price.tipDailyTotal) return reply.code(429).send({ message: `每天最多投 ${price.tipDailyTotal} 颗果，明天再来吧` })
    const paid = await db.visitor.updateMany({ where: { id: me.id, pinecones: { gte: price.tip } }, data: { pinecones: { decrement: price.tip } } })
    if (!paid.count) return reply.code(402).send({ message: '松果不够，先去签到吧' })
    await db.support.create({ data: { visitorId: me.id, characterId: character.id, kind: 'tip', amount: price.tip, day } })
    /* 投果给的经验同样算进每日上限 */
    await grantOnce(db, 'tip-given:' + character.id + ':' + me.id + ':' + day + ':' + (own + 1), me.id, price.tipExp, '投果')
    /* 被投果：角色主人也得经验，去重键带当天序号，避免同一天反复刷同一次 */
    await grantOnce(db, 'tip:' + character.id + ':' + me.id + ':' + day + ':' + (own + 1), character.ownerId, reward.tipReceived, '被投果')
    const saved = await db.visitor.findUniqueOrThrow({ where: { id: me.id }, select: { exp: true, pinecones: true } })
    return { tips: own + 1, pinecones: saved.pinecones, exp: saved.exp, level: levelOf(saved.exp) }
  })

  /* 某个角色的投果与充能统计 + 我今天投了几颗 */
  app.get<{ Params: { id: string } }>('/api/characters/:id/support', async (req, reply) => {
    const character = await db.character.findFirst({
      where: { id: req.params.id, publishedAt: { not: null }, archived: false }, select: { id: true },
    })
    if (!character) return reply.code(404).send({ message: '找不到角色' })
    const me = await visitor(db, req)
    const [tips, energy, mine] = await Promise.all([
      db.support.aggregate({ where: { characterId: character.id, kind: 'tip' }, _sum: { amount: true }, _count: { id: true } }),
      db.support.aggregate({ where: { characterId: character.id, kind: 'energy' }, _sum: { amount: true } }),
      me ? db.support.count({ where: { visitorId: me.id, characterId: character.id, kind: 'tip', day: isoDay() } }) : 0,
    ])
    return {
      tips: tips._sum.amount ?? 0, tipCount: tips._count.id, energy: energy._sum.amount ?? 0,
      today: mine, signIn: Boolean(me),
      price: { tip: price.tip, tipDailyPerCharacter: price.tipDailyPerCharacter, chargeMin: price.chargeMin, chargeMax: price.chargeMax },
    }
  })

}