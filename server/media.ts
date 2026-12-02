import type { FastifyInstance } from 'fastify'
import type { PrismaClient } from '@prisma/client'
import { normalizeImage } from './images.js'

export const publicCharacter = { publishedAt: { not: null }, archived: false } as const
export const mediaLimit = 4 * 1024 * 1024
const visible = { published: true, OR: [{ characterId: null }, { character: publicCharacter }] } as const
const info = { id: true, title: true, characterId: true, published: true } as const
const orderBy = { createdAt: 'desc' } as const
const text = { type: 'string', minLength: 1, maxLength: 120, pattern: '\\S' }
type Id = { id: string }
type Meta = { title: string; published: boolean; characterId: string | null }

export function mediaRoutes(app: FastifyInstance, db: PrismaClient, admin: boolean) {
  const prefix = admin ? '/api/admin/media' : '/api/media'
  const where = admin ? {} : { published: true, OR: [...visible.OR] }
  app.get(prefix, () => db.media.findMany({ where, select: info, orderBy }))
  app.get<{ Params: Id }>(prefix + '/:id', async (req, reply) => {
    const image = await db.media.findFirst({ where: { ...where, id: req.params.id }, select: { data: true } })
    return image ? reply.type('image/jpeg').send(Buffer.from(image.data)) : reply.code(404).send()
  })
  if (!admin) return
  app.post<{ Body: Buffer; Querystring: { title: string; characterId?: string } }>(prefix, {
    bodyLimit: mediaLimit,
    schema: { querystring: { type: 'object', required: ['title'], additionalProperties: false,
      properties: { title: text, characterId: { type: 'string', maxLength: 64 } } } },
  }, async (req, reply) => {
    const { title, characterId } = req.query
    const data = await normalizeImage(req.body, 'jpeg', mediaLimit)
    if (!data) {
      return reply.code(400).send({ message: '图片格式无效' })
    }
    if (characterId && !await db.character.findUnique({ where: { id: characterId } })) {
      return reply.code(404).send({ message: '找不到角色' })
    }
    return reply.code(201).send(await db.media.create({
      data: { title: title.trim(), characterId, data: Uint8Array.from(data) }, select: info,
    }))
  })
  app.put<{ Params: Id; Body: Meta }>(prefix + '/:id', {
    schema: { body: { type: 'object', additionalProperties: false, required: ['title', 'characterId', 'published'],
      properties: { title: text, characterId: { type: ['string', 'null'] }, published: { type: 'boolean' } } } },
  }, async (req, reply) => {
    if (req.body.characterId && !await db.character.findUnique({ where: { id: req.body.characterId } })) {
      return reply.code(404).send({ message: '找不到角色' })
    }
    const result = await db.media.updateMany({ where: { id: req.params.id }, data: req.body })
    return result.count ? reply.code(204).send() : reply.code(404).send({ message: '找不到图片' })
  })
  app.delete<{ Params: Id }>(prefix + '/:id', async (req, reply) => {
    await db.media.deleteMany({ where: { id: req.params.id } })
    return reply.code(204).send()
  })
}
