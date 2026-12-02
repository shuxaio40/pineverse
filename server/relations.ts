import type { FastifyInstance } from 'fastify'
import type { PrismaClient } from '@prisma/client'
import { publicCharacter } from './media.js'

const person = { select: { id: true, name: true } } as const
const select = { id: true, from: person, to: person, label: true, directed: true } as const
type Edge = { fromId: string; toId: string; label: string; directed: boolean }
type Id = { id: string }
const schema = { body: { type: 'object', required: ['fromId', 'toId', 'label', 'directed'], additionalProperties: false,
  properties: { fromId: { type: 'string' }, toId: { type: 'string' }, label: { type: 'string', minLength: 1, maxLength: 50, pattern: '\\S' }, directed: { type: 'boolean' } } } }

export function relations(db: PrismaClient, includeDrafts: boolean) {
  return db.link.findMany({
    where: includeDrafts ? {} : { from: publicCharacter, to: publicCharacter },
    select, orderBy: { id: 'asc' },
  })
}

export function editRelations(app: FastifyInstance, db: PrismaClient) {
  const base = '/api/admin/relations'
  for (const edit of [false, true]) {
    app.route<{ Body: Edge; Params: Id }>({ method: edit ? 'PUT' : 'POST', url: edit ? base + '/:id' : base, schema,
      handler: async (req, reply) => {
        const { fromId, toId, directed } = req.body
        const label = req.body.label.trim()
        if (fromId === toId || await db.character.count({ where: { id: { in: [fromId, toId] } } }) !== 2) {
          return reply.code(400).send({ message: '请选择两位不同的角色' })
        }
        const data = { fromId, toId, label, directed }
        if (!edit) return reply.code(201).send(await db.link.create({ data, select }))
        const affected = await db.link.updateMany({ where: { id: req.params.id }, data })
        return affected.count ? reply.code(204).send() : reply.code(404).send({ message: '找不到关系' })
      },
    })
  }
  app.delete<{ Params: Id }>(base + '/:id', async (req, reply) => {
    await db.link.deleteMany({ where: { id: req.params.id } })
    return reply.code(204).send()
  })
}
