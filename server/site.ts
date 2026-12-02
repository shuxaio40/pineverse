import type { FastifyInstance } from 'fastify'
import type { PrismaClient } from '@prisma/client'

const defaults = { title: '松界 PineVerse', theme: 'system', registration: true, reactions: true, comments: true, map: '[]' }
export type Settings = typeof defaults
export async function settings(db: PrismaClient) {
  const row = await db.site.findUnique({ where: { id: 1 } })
  return row ?? defaults
}
function validMap(raw: string) {
  try {
    const items: unknown = JSON.parse(raw)
    return Array.isArray(items) && items.length <= 50 && items.every(item =>
      item && typeof item.name === 'string' && item.name.trim() && item.name.length <= 80 &&
      typeof item.note === 'string' && item.note.length <= 500 &&
      typeof item.x === 'number' && item.x >= 0 && item.x <= 100 &&
      typeof item.y === 'number' && item.y >= 0 && item.y <= 100)
  } catch { return false }
}
export function siteRoutes(app: FastifyInstance, db: PrismaClient, admin: boolean, friendsOnly = false) {
  if (!admin) {
    app.get('/api/site', async () => {
      const { title, theme, registration, reactions, comments, map } = await settings(db)
      return { title, theme, registration: registration, reactions, comments, map, simpleRegistration: friendsOnly }
    })
    return
  }
  app.put<{ Body: Settings }>('/api/admin/site', {
    schema: { body: { type: 'object', required: Object.keys(defaults), additionalProperties: false, properties: {
      title: { type: 'string', minLength: 1, maxLength: 80, pattern: '\\S' },
      theme: { enum: ['system', 'light', 'dark'] },
      registration: { type: 'boolean' }, reactions: { type: 'boolean' }, comments: { type: 'boolean' },
      map: { type: 'string', maxLength: 32000 },
    } } },
  }, async (req, reply) => {
    if (!validMap(req.body.map)) return reply.code(400).send({ message: '地图地点或坐标无效' })
    await db.site.upsert({ where: { id: 1 }, create: { id: 1, ...req.body }, update: req.body })
    return reply.code(204).send()
  })
}
