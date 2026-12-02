import type { FastifyInstance } from 'fastify'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createApp } from '../server/app.js'
import { cloudDatabase } from '../server/cloud-db.js'

let ready: Promise<FastifyInstance> | undefined

async function start() {
  const origin = process.env.PINE_PUBLIC_ORIGIN?.trim() || 'https://pineverse-gamma.vercel.app'
  const code = process.env.PINE_ACCESS_CODE ?? ''
  const password = process.env.PINE_FRIEND_GATE_PASSWORD ?? ''
  const issues: string[] = []
  if (!origin) issues.push('PINE_PUBLIC_ORIGIN is missing')
  else {
    try {
      const url = new URL(origin)
      if (url.protocol !== 'https:' || url.origin !== origin) issues.push('PINE_PUBLIC_ORIGIN must be an HTTPS origin without a trailing slash')
    } catch {
      issues.push('PINE_PUBLIC_ORIGIN is not a valid URL')
    }
  }
  if (code.length < 16 || code.length > 64) issues.push('PINE_ACCESS_CODE must be 16–64 characters')
  if (password.length < 16 || password.length > 128) issues.push('PINE_FRIEND_GATE_PASSWORD must be 16–128 characters')
  if (issues.length) throw new Error(issues.join(' | '))
  const app = createApp(cloudDatabase(), code, 4173, undefined, origin, true, undefined, password, true)
  await app.ready()
  return app
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'https://pineverse-gamma.vercel.app')
  const route = url.searchParams.get('__pine_route')
  if (url.pathname === '/api/dispatch' && route) {
    url.searchParams.delete('__pine_route')
    req.url = '/api/' + route + url.search
  }
  const app = await (ready ??= start())
  await new Promise<void>(resolve => {
    res.once('finish', resolve)
    res.once('close', resolve)
    app.server.emit('request', req, res)
  })
}
