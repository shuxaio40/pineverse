import type { FastifyInstance } from 'fastify'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createApp } from '../server/app.js'
import { cloudDatabase } from '../server/cloud-db.js'

let ready: Promise<FastifyInstance> | undefined

async function start() {
  const origin = process.env.PINE_PUBLIC_ORIGIN
  const code = process.env.PINE_ACCESS_CODE ?? ''
  const password = process.env.PINE_FRIEND_GATE_PASSWORD ?? ''
  if (!origin || code.length < 16 || code.length > 64 || password.length < 16 || password.length > 128) {
    throw new Error('Configure the HTTPS origin and both access secrets')
  }
  const app = createApp(cloudDatabase(), code, 4173, undefined, origin, true, undefined, password, true)
  await app.ready()
  return app
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await (ready ??= start())
  if (req.url?.split('?')[0] === '/api/friend-access') req.url = '/friend-access'
  await new Promise<void>(resolve => {
    res.once('finish', resolve)
    res.once('close', resolve)
    app.server.emit('request', req, res)
  })
}
