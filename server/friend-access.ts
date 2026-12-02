import { createHmac, timingSafeEqual } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { digest } from './auth.js'

const page = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>松界访问</title><main><h1>松界朋友试用</h1><form method="post" action="/friend-access"><label>网站入口密码 <input type="password" name="password" required maxlength="128" autocomplete="current-password"></label> <button>进入松界</button></form></main></html>'

export function friendAccess(app: FastifyInstance, origin: URL, password: string) {
  const path = process.env.VERCEL ? '/api/friend-access' : '/friend-access'
  const secret = createHmac('sha256', password).update('PineVerse friend access v1').digest()
  const signature = (expires: string) => createHmac('sha256', secret).update(expires).digest('hex')
  const passwordHash = Buffer.from(digest(password), 'hex')
  const attempts = new Map<string, { count: number; expires: number }>()
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string', bodyLimit: 512 }, (_req, body, done) => done(null, body))
  app.addHook('onRequest', async (req, reply) => {
    if (req.headers.host !== origin.host || req.url.split('?')[0] === path) return
    const token = req.headers.cookie?.match(/(?:^|;\s*)pine_friend=(\d+)\.([a-f0-9]{64})(?:;|$)/)
    if (token && Number(token[1]) > Date.now() &&
      timingSafeEqual(Buffer.from(token[2], 'hex'), Buffer.from(signature(token[1]), 'hex'))) return
    if (req.method === 'GET' && req.headers.accept?.includes('text/html')) return reply.redirect(path)
    return reply.code(403).send({ message: '请先输入网站入口密码' })
  })
  app.get(path, async (req, reply) => {
    if (req.headers.host !== origin.host) return reply.code(404).send()
    return reply.header('Cache-Control', 'no-store').header('Referrer-Policy', 'same-origin').type('text/html; charset=utf-8').send(page.replace('action="/friend-access"', 'action="' + path + '"'))
  })
  app.post<{ Body: string }>(path, async (req, reply) => {
    if (req.headers.host !== origin.host || req.headers.origin !== origin.origin) return reply.code(403).send()
    const now = Date.now()
    const key = req.headers['x-forwarded-for']?.toString().split(',').at(-1)?.trim() || req.ip
    for (const [ip, entry] of attempts) if (entry.expires <= now) attempts.delete(ip)
    const attempt = attempts.get(key) ?? { count: 0, expires: now + 60_000 }
    if (attempt.count >= 8 || attempts.size >= 1024) return reply.code(429).send({ message: '请稍后再试' })
    const supplied = new URLSearchParams(req.body).get('password') ?? ''
    if (!timingSafeEqual(Buffer.from(digest(supplied), 'hex'), passwordHash)) {
      attempt.count++
      attempts.set(key, attempt)
      return reply.header('Cache-Control', 'no-store').code(403).header('Referrer-Policy', 'same-origin').type('text/html; charset=utf-8').send(page.replace('action="/friend-access"', 'action="' + path + '"').replace('<form', '<p role="alert">入口密码不正确。</p><form'))
    }
    attempts.delete(key)
    const expires = String(now + 8 * 60 * 60_000)
    return reply.header('Set-Cookie', 'pine_friend=' + expires + '.' + signature(expires) + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=28800')
      .header('Cache-Control', 'no-store').code(303).redirect('/')
  })
}
