import type { FastifyInstance } from 'fastify'
import type { PrismaClient } from '@prisma/client'
import { visitor } from './visitors.js'

/* 热度权重：点赞 1、收藏 2、留言 3、评分人数 2、投果 3、充能 2 */
const weight = { like: 1, favorite: 2, comment: 3, rating: 2, tip: 3, energy: 2 }

export function rankingRoutes(app: FastifyInstance, db: PrismaClient) {
  app.get<{ Querystring: { sort?: string; limit?: string; scope?: string } }>('/api/ranking', async (req, reply) => {
    const me = await visitor(db, req)
    const sort = req.query.sort === 'rating' ? 'rating' : 'heat'
    const limit = Math.min(Math.max(Number(req.query.limit) || 24, 3), 60)
    const characters = await db.character.findMany({
      where: {
        publishedAt: { not: null }, archived: false,
        ...(req.query.scope === 'mine' ? { ownerId: me?.id ?? '' }
          : req.query.scope === 'school' ? { otherSchool: false }
          : req.query.scope === 'other' ? { otherSchool: true, ...(me ? {} : { ownerId: null }) }
          : me ? {} : { otherSchool: false }),
      },
      select: { id: true, name: true, summary: true, category: true, tags: true, alias: true, ownerId: true },
    })
    if (!characters.length) return { sort, rows: [] }
    const ids = characters.map(row => row.id)
    const [reactions, comments, supports] = await Promise.all([
      db.reaction.groupBy({ by: ['characterId'], where: { characterId: { in: ids } },
        _count: { characterId: true }, _avg: { rating: true } }),
      db.comment.groupBy({ by: ['characterId'], where: { characterId: { in: ids }, status: 'approved' }, _count: { id: true } }),
      db.support.groupBy({ by: ['characterId', 'kind'], where: { characterId: { in: ids } }, _sum: { amount: true } }),
    ])
    /* 评分人数要单独统计，_count 会把只点赞的记录也算进去 */
    const rated = await db.reaction.groupBy({ by: ['characterId'], where: { characterId: { in: ids }, rating: { not: null } }, _count: { rating: true } })
    const likes = await db.reaction.groupBy({ by: ['characterId'], where: { characterId: { in: ids }, liked: true }, _count: { characterId: true } })
    const favorites = await db.reaction.groupBy({ by: ['characterId'], where: { characterId: { in: ids }, favorite: true }, _count: { characterId: true } })
    const mine = me ? await db.reaction.findMany({
      where: { visitorId: me.id, characterId: { in: ids }, liked: true }, select: { characterId: true },
    }) : []
    const likedSet = new Set(mine.map(row => row.characterId))
    const likeMap = new Map(likes.map(row => [row.characterId, row._count.characterId]))
    const favoriteMap = new Map(favorites.map(row => [row.characterId, row._count.characterId]))
    const commentMap = new Map(comments.map(row => [row.characterId, row._count.id]))
    const ratingMap = new Map(rated.map(row => [row.characterId, row._count.rating]))
    const scoreMap = new Map(reactions.map(row => [row.characterId, row._avg.rating]))
    const tipMap = new Map(supports.filter(row => row.kind === 'tip').map(row => [row.characterId, row._sum.amount ?? 0]))
    const energyMap = new Map(supports.filter(row => row.kind === 'energy').map(row => [row.characterId, row._sum.amount ?? 0]))

    const rows = characters.map(character => {
      const like = likeMap.get(character.id) ?? 0
      const favorite = favoriteMap.get(character.id) ?? 0
      const comment = commentMap.get(character.id) ?? 0
      const ratings = ratingMap.get(character.id) ?? 0
      const rating = scoreMap.get(character.id) ?? null
      const tips = tipMap.get(character.id) ?? 0
      const energy = energyMap.get(character.id) ?? 0
      const heat = like * weight.like + favorite * weight.favorite + comment * weight.comment
        + ratings * weight.rating + tips * weight.tip
      return {
        id: character.id, name: character.name, summary: character.summary, category: character.category,
        tags: character.tags, alias: character.alias, mine: Boolean(character.ownerId),
        likes: like, favorites: favorite, comments: comment, liked: likedSet.has(character.id),
        ratings, rating: rating ? Math.round(rating * 10) / 10 : null, tips, energy, heat,
      }
    })

    if (sort === 'rating') {
      rows.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.ratings - a.ratings || b.heat - a.heat)
      /* 评分榜只列已经有评分的角色 */
      return { sort, rows: rows.filter(row => row.ratings > 0).slice(0, limit) }
    }
    rows.sort((a, b) => b.heat - a.heat || b.likes - a.likes || a.name.localeCompare(b.name))
    return { sort, rows: rows.slice(0, limit) }
  })
}
