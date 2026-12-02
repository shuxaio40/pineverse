import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { PrismaClient } from '@prisma/client'
import sharp from 'sharp'
import { createApp } from '../server/app'
import { hashPassword } from '../server/auth'
import { importDrafts } from '../server/import-drafts'
import { questions } from '../server/quiz'

/* 判分要用标准答案，测试里直接读题库 */
const quizAnswers = new Map(questions.map(row => [row.id, row.answer]))

test('真实 SQLite 迁移、授权、草稿生命周期、幂等导入、注销', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pineverse-'))
  const url = 'file:' + join(dir, 'test.db').replaceAll('\\', '/')
  const db = new PrismaClient({ datasourceUrl: url })
  const accessCode = 'a'.repeat(32)
  const pixels = { create: { width: 256, height: 256, channels: 3, background: '#123456' } } as const
  const jpeg = await sharp(pixels).jpeg().toBuffer()
  const savedJpeg = await sharp(jpeg).jpeg({ quality: 85 }).toBuffer()
  const app = createApp(db, accessCode, 4173, savedJpeg.length)
  const origin = 'http://127.0.0.1:4173'
  const request = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', suffix: string, payload?: object, cookie?: string, from = origin) =>
    app.inject({ method, url: '/api' + suffix, payload, headers: { host: '127.0.0.1:4173', origin: from, ...(cookie ? { cookie } : {}) } })
  try {
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202611300001_initial/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010001_character_order/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010002_content/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010003_character_management/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010004_visitor_media_site/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010005_relations_pins/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010006_character_profile_stats/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010007_entry_interactions/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010008_notifications_likes/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010009_visitor_owned_characters/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010010_missing_forum_message_tables/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010011_economy_and_exam/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010012_verified_registration/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010013_chat_image_owner/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612010014_profile_details/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020001_public_activity/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020002_visibility/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020003_friend_remark/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020004_community/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020005_space_feed/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020006_presence_like_privacy/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020007_forum_images/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020008_space_social_artist/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020009_space_reply_target/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020010_space_reply_images/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020011_threads_quotes_feed_comments/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020012_exp_records/migration.sql'])
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'execute', '--url', url, '--file', 'prisma/migrations/202612020013_entry_created_at/migration.sql'])
    const signupVisitor = async (name: string, email: string, phone: string) => {
      const emailCode = (await request('POST', '/visitor/verify/send', { channel: 'email', target: email })).json().devCode as string
      const phoneCode = (await request('POST', '/visitor/verify/send', { channel: 'phone', target: phone })).json().devCode as string
      return request('POST', '/visitor/register', {
        name, password: 'PineTest password 2026', channel: 'qq', email, emailCode, phone, phoneCode,
      })
    }
    const captchaLogin = async (name: string, password: string) => {
      const challenge = (await request('POST', '/visitor/captcha', {})).json() as { id: string; svg: string }
      const row = await db.verifyCode.findFirst({ where: { target: challenge.id }, orderBy: { createdAt: 'desc' } })
      const captcha = (row?.code ?? '').split(',').filter(Boolean).map(Number)
      return request('POST', '/visitor/login', { name, password, captchaId: challenge.id, captcha })
    }
    await db.admin.create({ data: { id: 1, passwordHash: await hashPassword('Pine test passphrase 2026') } })
    assert.equal((await request('GET', '/admin/characters')).statusCode, 401)
    for (let attempt = 0; attempt < 7; attempt++) {
      assert.equal((await request('POST', '/admin/login', { password: 'wrong', accessCode: 'b'.repeat(32) })).statusCode, 401)
    }
    assert.equal((await request('POST', '/admin/login', { password: 'wrong', accessCode })).statusCode, 401)
    assert.equal((await request('POST', '/admin/login', { password: 'Pine test passphrase 2026' }, undefined, 'http://evil.invalid')).statusCode, 403)
    const first = await db.character.create({ data: { importKey: 'oc-01', name: '松子', publishedAt: new Date() } })
    const second = await db.character.create({ data: { importKey: 'oc-02', name: '亿希' } })
    assert.deepEqual((await request('GET', '/relations')).json(), [])
    assert.equal((await request('GET', '/admin/relations')).statusCode, 401)
    const login = await request('POST', '/admin/login', { password: 'Pine test passphrase 2026', accessCode })
    assert.equal(login.statusCode, 204)
    const header = String(login.headers['set-cookie'])
    assert.match(header, /HttpOnly/)
    assert.match(header, /SameSite=Strict/)
    const cookie = header.split(';')[0]
    const doomed = await db.character.create({ data: { name: '待删角色', publishedAt: new Date() } })
    assert.equal((await request('DELETE', '/admin/characters/' + doomed.id, undefined, cookie)).statusCode, 409)
    await db.character.update({ where: { id: doomed.id }, data: { archived: true } })
    assert.equal((await request('DELETE', '/admin/characters/' + doomed.id, undefined, cookie)).statusCode, 204)
    assert.equal((await request('GET', '/characters/' + first.id)).statusCode, 200)
    assert.equal((await request('POST', '/admin/characters', { name: ' ', summary: '', biography: '', published: false }, cookie)).statusCode, 400)
    const created = await request('POST', '/admin/characters', { name: '手工草稿', summary: '', biography: '', published: false }, cookie)
    assert.equal(created.statusCode, 201)
    assert.equal((await request('GET', '/characters/' + created.json().id)).statusCode, 404)
    assert.equal((await request('PUT', '/admin/character-order', { ids: [first.id] }, cookie)).statusCode, 409)
    assert.equal((await request('PUT', '/admin/character-order', { ids: [second.id, first.id, created.json().id] }, cookie)).statusCode, 204)
    assert.deepEqual((await request('GET', '/admin/characters', undefined, cookie)).json().map((row: { id: string }) => row.id),
      [second.id, first.id, created.json().id])
    const link = { fromId: second.id, toId: first.id, label: '暗恋', directed: true }
    assert.equal((await request('POST', '/admin/relations', link)).statusCode, 401)
    assert.equal((await request('POST', '/admin/relations', link, cookie)).statusCode, 201)
    assert.equal((await request('PUT', '/admin/characters/' + first.id + '/pin', { pinned: true }, cookie)).statusCode, 204)
    const [relation] = (await request('GET', '/admin/relations', undefined, cookie)).json()
    assert.equal(relation.label, '暗恋')
    assert.equal(relation.from.id, second.id)
    assert.equal(relation.to.id, first.id)
    const avatar = await sharp(pixels).png().toBuffer()
    const avatarRoute = '/api/admin/characters/' + second.id + '/avatar'
    const publicAvatar = '/characters/' + second.id + '/avatar'
    const avatarFile = new URL('../prisma/avatars/' + second.id + '.png', import.meta.url)
    const upload = (payload: Buffer, authenticated: boolean) => app.inject({
      method: 'PUT', url: avatarRoute, payload,
      headers: { host: '127.0.0.1:4173', origin, 'content-type': 'image/png', ...(authenticated ? { cookie } : {}) },
    })
    try {
      assert.equal((await upload(avatar, false)).statusCode, 401)
      assert.equal((await upload(Buffer.from('invalid'), true)).statusCode, 400)
      assert.equal((await upload(avatar, true)).statusCode, 204)
      assert.equal((await upload(avatar, true)).statusCode, 204)
      assert.equal((await request('GET', publicAvatar)).statusCode, 404)
      assert.deepEqual((await request('GET', '/admin/characters/' + second.id + '/avatar', undefined, cookie)).rawPayload, avatar)
      await db.character.update({ where: { id: second.id }, data: { publishedAt: new Date() } })
      assert.deepEqual((await request('GET', publicAvatar)).rawPayload, avatar)
      await db.character.update({ where: { id: second.id }, data: { publishedAt: null } })
      assert.equal((await request('GET', publicAvatar)).statusCode, 404)
    } finally { await rm(avatarFile, { force: true }) }
    await db.character.update({ where: { id: second.id }, data: { publishedAt: new Date() } })
    assert.deepEqual((await request('GET', '/relations')).json(), [relation])
    await db.character.update({ where: { id: first.id }, data: { publishedAt: null } })
    assert.deepEqual((await request('GET', '/relations')).json(), [])
    await db.character.update({ where: { id: first.id }, data: { publishedAt: new Date() } })
    const interaction = '/characters/' + first.id + '/interaction'
    const reaction = { liked: true, favorite: true, rating: 5 }
    assert.equal((await request('PUT', interaction, reaction)).statusCode, 401)
    /* 注册闸门：邮箱/手机号格式、验证码、重复绑定、微信扫码都必须校验 */
    assert.equal((await request('POST', '/visitor/verify/send', { channel: 'email', target: 'not-an-email' })).statusCode, 400)
    assert.equal((await request('POST', '/visitor/verify/send', { channel: 'phone', target: '12345' })).statusCode, 400)
    assert.equal((await request('POST', '/visitor/register', { name: '裸注册', password: 'PineTest password 2026',
      channel: 'qq', email: '999999@qq.com', emailCode: '000000', phone: '13800138009', phoneCode: '000000' })).statusCode, 400)
    const wxTicket = (await request('POST', '/visitor/wechat/ticket', {})).json().ticket as string
    assert.equal((await request('POST', '/visitor/register', { name: '微信未扫码', password: 'PineTest password 2026',
      channel: 'wechat', wechatTicket: wxTicket, phone: '13800138008', phoneCode: '000000' })).statusCode, 400)
    assert.equal((await request('POST', '/visitor/wechat/confirm', { ticket: wxTicket })).statusCode, 200)
    const wxPhoneCode = (await request('POST', '/visitor/verify/send', { channel: 'phone', target: '13800138003' })).json().devCode as string
    const wxSignup = await request('POST', '/visitor/register', { name: '访客丁', password: 'PineTest password 2026',
      channel: 'wechat', wechatTicket: wxTicket, phone: '13800138003', phoneCode: wxPhoneCode })
    assert.equal(wxSignup.statusCode, 200)
    const wxProfile = (await request('GET', '/visitor/profile', undefined, String(wxSignup.headers['set-cookie']).split(';')[0])).json()
    assert.equal(wxProfile.binding.method, 'wechat')
    assert.equal(wxProfile.binding.phone, '138****8003')
    const signup = await signupVisitor('访客甲', '111111@qq.com', '13800138001')
    assert.equal(signup.statusCode, 200)
    assert.equal((await request('POST', '/visitor/verify/send', { channel: 'phone', target: '13800138001' })).statusCode, 409)
    const guestCookie = String(signup.headers['set-cookie']).split(';')[0]
    const qqProfile = (await request('GET', '/visitor/profile', undefined, guestCookie)).json()
    assert.equal(qqProfile.binding.method, 'qq')
    assert.equal(qqProfile.binding.qqEmail, '111***@qq.com')
    /* 入站答题：没通过之前不能留言；答对 7 题后才放行 */
    assert.equal((await request('POST', interaction + '/comments', { body: '还没答题' }, guestCookie)).statusCode, 403)
    assert.equal((await request('POST', '/forum', { title: '没答题发帖', body: '内容' }, guestCookie)).statusCode, 403)
    const paper = await request('GET', '/quiz', undefined, guestCookie)
    assert.equal(paper.statusCode, 200)
    const drawn = paper.json().questions as { id: number }[]
    assert.equal(drawn.length, 10)
    const correct = drawn.map(row => ({ id: row.id, choice: quizAnswers.get(row.id) ?? 0 }))
    const exam = await request('POST', '/quiz', { answers: correct }, guestCookie)
    assert.equal(exam.statusCode, 200)
    assert.equal(exam.json().score, 10)
    assert.equal(exam.json().passed, true)
    assert.equal(exam.json().pinecones, 50)
    /* 答错了也能交卷，但不通过 */
    const wrongPaper = await request('POST', '/quiz', { answers: drawn.map(row => ({ id: row.id, choice: (quizAnswers.get(row.id) ?? 0) === 0 ? 1 : 0 })) }, guestCookie)
    assert.equal(wrongPaper.json().passed, false)
    assert.equal(wrongPaper.json().score, 0)
    assert.equal(wrongPaper.json().firstTime, false)
    /* 签到领松果，每天只能签一次 */
    const firstSign = await request('POST', '/signin', undefined, guestCookie)
    assert.equal(firstSign.statusCode, 200)
    assert.equal(firstSign.json().reward, 12)
    assert.equal((await request('POST', '/signin', undefined, guestCookie)).statusCode, 409)
    assert.equal((await request('GET', '/signin', undefined, guestCookie)).json().signedToday, true)
    /* 补签：花 30 松果补本月过去的某一天 */
    const makeupDay = new Date(Date.now() - 86400000 * 2).toISOString().slice(0, 10)
    const makeup = await request('POST', '/signin/makeup', { day: makeupDay }, guestCookie)
    assert.equal(makeup.statusCode, 200)
    assert.equal(makeup.json().cost, 30)
    assert.equal((await request('POST', '/signin/makeup', { day: makeupDay }, guestCookie)).statusCode, 409)
    /* 投果：消耗松果、同角色每天最多 2 颗 */
    const beforeTip = (await request('GET', '/economy/me', undefined, guestCookie)).json().pinecones
    assert.equal((await request('POST', '/economy/tip', { characterId: first.id }, guestCookie)).statusCode, 200)
    assert.equal((await request('POST', '/economy/tip', { characterId: first.id }, guestCookie)).statusCode, 200)
    assert.equal((await request('POST', '/economy/tip', { characterId: first.id }, guestCookie)).statusCode, 429)
    assert.equal((await request('GET', '/economy/me', undefined, guestCookie)).json().pinecones, beforeTip - 2)
    assert.equal((await request('GET', '/characters/' + first.id + '/support', undefined, guestCookie)).json().tips, 2)
    /* 充能 */
    assert.equal((await request('POST', '/economy/charge', { characterId: first.id, amount: 10 }, guestCookie)).statusCode, 404)
    assert.equal((await request('GET', '/characters/' + first.id + '/support', undefined, guestCookie)).json().energy, 0)
    /* 排行榜：热度榜把第一号角色排在前面，评分榜需要真的有评分 */
    const heat = (await request('GET', '/ranking?sort=heat', undefined, guestCookie)).json()
    assert.equal(heat.rows[0].id, first.id)
    assert.ok(heat.rows[0].heat > 0)
    assert.equal((await request('GET', '/ranking?sort=rating', undefined, guestCookie)).json().rows.length, 0)
    /* 论坛只对登录访客开放 */
    assert.equal((await request('GET', '/forum')).statusCode, 401)
    assert.equal((await request('GET', '/forum', undefined, guestCookie)).statusCode, 200)
    /* 我的 OC：创建、改资料、写故事、分享到论坛、删除 */
    assert.equal((await request('GET', '/oc')).statusCode, 401)
    assert.equal((await request('POST', '/oc', { name: '野生 OC' })).statusCode, 401)
    const ocResponse = await request('POST', '/oc', { name: '测试 OC', summary: '一句简介', biography: '档案正文', category: '', tags: '' }, guestCookie)
    assert.equal(ocResponse.statusCode, 201)
    const ocId = ocResponse.json().id
    assert.equal((await request('GET', '/characters/' + ocId)).json().ownerName, '访客甲')
    assert.equal((await request('GET', '/characters/' + ocId)).json().category, '访客创作')
    assert.equal((await request('PUT', '/oc/' + ocId, { name: '测试 OC 改', summary: '新简介' }, guestCookie)).statusCode, 200)
    assert.equal((await request('POST', '/oc/' + ocId + '/stories', { title: '第一篇', body: '故事正文' }, guestCookie)).statusCode, 201)
    const ocStories = (await request('GET', '/characters/' + ocId + '/stories')).json()
    assert.equal(ocStories.length, 1)
    assert.equal(ocStories[0].title, '第一篇')
    assert.deepEqual((await request('GET', '/world')).json().filter((row: { kind: string }) => row.kind === 'oc-story'), [])
    assert.equal((await request('POST', '/forum/share', { characterId: ocId })).statusCode, 401)
    const shared = await request('POST', '/forum/share', { characterId: ocId }, guestCookie)
    assert.equal(shared.statusCode, 201)
    const sharedPost = (await request('GET', '/forum/' + shared.json().id, undefined, guestCookie)).json()
    assert.match(sharedPost.title, /测试 OC 改/)
    assert.match(sharedPost.body, /测试 OC 改/)
    assert.equal((await request('POST', '/forum/share', { characterId: first.id }, guestCookie)).statusCode, 201)
    assert.equal((await request('DELETE', '/oc/' + ocId, undefined, guestCookie)).statusCode, 204)
    assert.equal(await db.character.findUnique({ where: { id: ocId } }), null)
    assert.equal(await db.entry.count({ where: { characterId: ocId } }), 0)
    assert.equal((await request('PUT', interaction, reaction, guestCookie)).statusCode, 204)
    assert.equal((await request('GET', '/visitor/me', undefined, guestCookie)).json().favorites[0].id, first.id)
    assert.equal((await request('POST', interaction + '/comments', { body: '测试留言' }, guestCookie)).statusCode, 201)
    assert.deepEqual((await request('GET', interaction)).json().comments, [])
    assert.equal((await request('GET', '/admin/comments', undefined, guestCookie)).statusCode, 401)
    const [note] = (await request('GET', '/admin/comments', undefined, cookie)).json()
    assert.equal((await request('PUT', '/admin/comments/' + note.id, { status: 'approved' }, cookie)).statusCode, 204)
    assert.deepEqual((await request('GET', interaction)).json().comments, [])
    assert.equal((await request('GET', interaction, undefined, guestCookie)).json().comments[0].body, '测试留言')
    const pending = await Promise.all(Array.from({ length: 12 }, (_, index) =>
      request('POST', interaction + '/comments', { body: '待审 ' + index }, guestCookie)))
    assert.equal(pending.filter(response => response.statusCode === 201).length, 10)
    assert.equal(pending.filter(response => response.statusCode === 429).length, 2)
    assert.equal(await db.comment.count({ where: { status: 'pending' } }), 10)
    assert.equal((await request('GET', '/visitor/profile')).statusCode, 401)
    const secondSignup = await signupVisitor('访客乙', '222222@qq.com', '13800138002')
    assert.equal(secondSignup.statusCode, 200)
    const otherCookie = String(secondSignup.headers['set-cookie']).split(';')[0]
    assert.equal((await request('POST', '/oc/' + ocId + '/stories', { title: '抢写', body: '别人的角色' }, otherCookie)).statusCode, 404)
    assert.equal((await request('PUT', '/oc/' + ocId, { name: '被改名' }, otherCookie)).statusCode, 404)
    /* OC 只在自己的视角里出现：别人和未登录者都看不到，但能通过链接打开详情 */
    const privateOc = await request('POST', '/oc', { name: '私藏角色' }, guestCookie)
    assert.equal(privateOc.statusCode, 201)
    const privateId = privateOc.json().id
    const ownList = (await request('GET', '/characters', undefined, guestCookie)).json()
    assert.equal(ownList.find((row: { id: string }) => row.id === privateId)?.mine, true)
    assert.equal((await request('GET', '/characters')).json().some((row: { id: string }) => row.id === privateId), false)
    assert.equal((await request('GET', '/characters', undefined, otherCookie)).json().some((row: { id: string }) => row.id === privateId), false)
    assert.equal((await request('GET', '/characters/' + privateId, undefined, otherCookie)).statusCode, 200)
    assert.equal((await request('GET', '/characters', undefined, otherCookie)).json().some((row: { id: string }) => row.id === first.id), true)
    assert.equal((await request('DELETE', '/oc/' + privateId, undefined, guestCookie)).statusCode, 204)
    assert.equal((await request('PUT', '/visitor/follow', { name: '访客乙', follow: true }, guestCookie)).statusCode, 404)
    const savedProfile = await request('PUT', '/visitor/profile', { name: '访客乙', bio: '本地访客', discoverable: true }, otherCookie)
    assert.equal(savedProfile.statusCode, 200)
    assert.equal(savedProfile.json().name, '访客乙')
    assert.equal((await request('PUT', '/visitor/profile', { name: '访客甲', bio: '', discoverable: true }, otherCookie)).statusCode, 409)
    assert.equal((await request('PUT', '/visitor/follow', { name: '访客乙', follow: true }, guestCookie)).statusCode, 204)
    const profile = (await request('GET', '/visitor/profile', undefined, guestCookie)).json()
    assert.deepEqual(profile.following, ['访客乙'])
    assert.equal(profile.liked[0].id, first.id)
    assert.ok(profile.comments.some((comment: { id: string; status: string }) =>
      comment.id === note.id && comment.status === 'approved'))
    assert.deepEqual((await request('GET', '/visitor/profile', undefined, otherCookie)).json().followers, ['访客甲'])
    const site = { title: '测试松界', theme: 'dark', registration: false, reactions: false, comments: false,
      map: JSON.stringify([{ name: '教室', x: 20, y: 30, note: '测试' }]) }
    assert.equal((await request('PUT', '/admin/site', site, cookie)).statusCode, 204)
    assert.deepEqual((await request('GET', '/site')).json(), site)
    assert.equal((await request('PUT', interaction, reaction, guestCookie)).statusCode, 403)
    assert.equal((await request('POST', interaction + '/comments', { body: '测试留言' }, guestCookie)).statusCode, 403)
    for (let attempt = 0; attempt < 13; attempt++) {
      assert.equal((await request('POST', '/visitor/register', { name: '访客丙', password: 'PineTest password 2026',
        channel: 'qq', email: '333333@qq.com', emailCode: '000000', phone: '13800138004', phoneCode: '000000' })).statusCode, 403)
    }
    assert.equal((await request('POST', '/visitor/login', { name: '访客甲', password: 'PineTest password 2026',
      captchaId: 'x'.repeat(24), captcha: [0, 1, 2] })).statusCode, 400)
    for (let attempt = 0; attempt < 6; attempt++) {
      assert.equal((await captchaLogin('访客甲', 'Incorrect password')).statusCode, 401)
    }
    assert.equal((await captchaLogin('访客乙', 'PineTest password 2026')).statusCode, 200)

    const uploadProfileImage = (field: string, payload: Buffer) => app.inject({
      method: 'PUT', url: '/api/visitor/profile/' + field, payload,
      headers: { host: '127.0.0.1:4173', origin, 'content-type': 'image/jpeg', cookie: guestCookie },
    })
    assert.equal((await uploadProfileImage('avatar', jpeg)).statusCode, 204)
    assert.equal((await uploadProfileImage('avatar', jpeg)).statusCode, 204)
    assert.equal((await uploadProfileImage('background', jpeg)).statusCode, 413)
    assert.deepEqual((await request('GET', '/visitor/profile/avatar', undefined, guestCookie)).rawPayload, savedJpeg)
    assert.equal((await uploadProfileImage('avatar', jpeg.subarray(0, 20))).statusCode, 400)

    const uploadImage = await app.inject({
      method: 'POST', url: '/api/admin/media?title=fixture&characterId=' + first.id, payload: jpeg,
      headers: { host: '127.0.0.1:4173', origin, 'content-type': 'image/jpeg', cookie },
    })
    assert.equal(uploadImage.statusCode, 201)
    const imageId = uploadImage.json().id
    assert.equal((await request('GET', '/media/' + imageId)).statusCode, 404)
    assert.equal((await request('PUT', '/admin/media/' + imageId, { title: '图片', published: true, characterId: first.id }, cookie)).statusCode, 204)
    assert.equal((await request('GET', '/media')).json()[0].id, imageId)
    assert.deepEqual((await request('GET', '/media/' + imageId)).rawPayload, savedJpeg)
    await db.character.update({ where: { id: first.id }, data: { publishedAt: null } })
    assert.equal((await request('GET', '/media/' + imageId)).statusCode, 404)
    assert.equal((await request('GET', interaction)).statusCode, 404)
    await db.character.update({ where: { id: first.id }, data: { archived: true } })
    assert.equal((await request('DELETE', '/admin/characters/' + first.id, undefined, cookie)).statusCode, 204)
    assert.equal(await db.comment.count({ where: { characterId: first.id } }), 0)
    await db.character.delete({ where: { id: second.id } })
    assert.equal((await request('GET', '/admin/world')).statusCode, 401)
    const entry = { kind: 'story', title: '第一版', body: '故事正文', published: false, characterId: null }
    const createEntry = await request('POST', '/admin/world', entry, cookie)
    assert.equal(createEntry.statusCode, 201)
    const entryId = createEntry.json().id
    assert.deepEqual((await request('GET', '/world')).json(), [])
    assert.equal((await request('PUT', '/admin/world/' + entryId, { ...entry, title: '第二版', published: true }, cookie)).statusCode, 200)
    assert.equal((await request('GET', '/world')).json()[0].title, '第二版')
    /* 故事互动：点赞、收藏、评分、留言，以及内容删除 */
    await db.site.update({ where: { id: 1 }, data: { reactions: true, comments: true } })
    const story = '/world/' + entryId + '/interaction'
    assert.equal((await request('PUT', story, reaction)).statusCode, 401)
    assert.equal((await request('PUT', story, reaction, guestCookie)).statusCode, 204)
    assert.equal((await request('POST', '/world/' + entryId + '/comments', { body: '写得好' }, guestCookie)).statusCode, 201)
    const storyState = (await request('GET', story)).json()
    assert.equal(storyState.likes, 1)
    assert.equal(storyState.favorites, 1)
    assert.equal(storyState.ratings, 1)
    assert.equal(storyState.comments.length, 0)
    const storyNote = (await request('GET', '/admin/comments', undefined, cookie)).json()
      .find((row: { entry?: { id: string } }) => row.entry?.id === entryId)
    assert.equal((await request('PUT', '/admin/comments/' + storyNote.id, { status: 'approved' }, cookie)).statusCode, 204)
    assert.equal((await request('GET', story)).json().comments[0].body, '写得好')
    const listed = (await request('GET', '/world')).json()[0]
    assert.equal(listed.likes, 1)
    assert.equal(listed.comments, 1)
    assert.equal((await request('GET', '/visitor/profile', undefined, guestCookie)).json().storyComments[0].body, '写得好')
    const revisions = await request('GET', '/admin/world/' + entryId + '/history', undefined, cookie)
    assert.deepEqual(revisions.json()[0].content, entry)
    assert.equal((await request('PUT', '/admin/world/' + entryId, revisions.json()[0].content, cookie)).statusCode, 200)
    assert.deepEqual((await request('GET', '/world')).json(), [])
    /* 删除内容：连带历史版本、点赞与留言 */
    assert.equal((await request('DELETE', '/admin/world/' + entryId)).statusCode, 401)
    assert.equal((await request('DELETE', '/admin/world/' + entryId, undefined, cookie)).statusCode, 204)
    assert.equal((await request('GET', story)).statusCode, 404)
    assert.equal(await db.entryComment.count(), 0)
    assert.equal(await db.entryReaction.count(), 0)
    assert.equal(await db.entryRevision.count({ where: { entryId } }), 0)
    assert.equal((await request('DELETE', '/admin/world/' + entryId, undefined, cookie)).statusCode, 404)
    const records = [{ key: 'fixture-1', name: '测试角色' }]
    assert.equal(await importDrafts(db, records), 1)
    assert.equal(await importDrafts(db, records), 0)
    assert.deepEqual((await request('GET', '/characters')).json(), [])
    const draft = (await request('GET', '/admin/characters', undefined, cookie)).json().find((item: { name: string }) => item.name === '测试角色')
    assert.equal(draft.summary, '')
    assert.equal((await request('GET', '/characters/' + draft.id)).statusCode, 404)
    assert.equal((await request('PUT', '/admin/characters/' + draft.id, { name: '角色', published: true }, cookie, 'http://evil.invalid')).statusCode, 403)
    assert.equal((await request('PUT', '/admin/characters/' + draft.id, { name: '角色', summary: '', biography: '故事', published: true }, cookie)).statusCode, 200)
    assert.equal((await request('GET', '/characters')).json()[0].name, '角色')
    assert.equal((await request('GET', '/characters/' + draft.id)).json().biography, '故事')
    assert.equal((await request('PUT', '/admin/characters/' + draft.id, { name: '角色', summary: '', biography: '故事', published: false }, cookie)).statusCode, 200)
    assert.equal((await request('GET', '/characters/' + draft.id)).statusCode, 404)
    assert.equal((await request('DELETE', '/admin/characters/' + draft.id)).statusCode, 401)
    assert.equal((await request('DELETE', '/admin/characters/' + draft.id, undefined, cookie, 'http://evil.invalid')).statusCode, 403)
    assert.equal((await request('PUT', '/admin/characters/' + draft.id, {
      name: '角色', summary: '', biography: '故事', published: false, archived: true,
    }, cookie)).statusCode, 200)
    assert.equal((await request('DELETE', '/admin/characters/' + draft.id, undefined, cookie)).statusCode, 204)
    assert.equal(await db.character.findUnique({ where: { id: draft.id } }), null)
    assert.equal((await request('DELETE', '/admin/characters/' + draft.id, undefined, cookie)).statusCode, 404)
    assert.equal((await request('POST', '/admin/logout', {}, cookie)).statusCode, 204)
    assert.equal((await request('GET', '/admin/characters', undefined, cookie)).statusCode, 401)
  } finally {
    await app.close()
    await db.$disconnect()
    await rm(dir, { recursive: true, force: true })
  }
})


test('friends trial closes registration and keeps admin private', async () => {
  const db = new PrismaClient()
  const origin = 'https://pine.example.test'
  const app = createApp(db, 'a'.repeat(32), 4173, undefined, origin, true)
  const headers = { host: 'pine.example.test', origin }
  try {
    const requests = [
      ['/api/visitor/verify/send', { channel: 'phone', target: '13800000000' }],
      ['/api/visitor/wechat/ticket', {}],
      ['/api/visitor/wechat/confirm', { ticket: 'a'.repeat(32) }],
      ['/api/visitor/register', { name: 'friend', password: 'a'.repeat(16), channel: 'qq', phone: '13800000000', phoneCode: '123456' }],
    ] as const
    for (const [url, payload] of requests) {
      assert.equal((await app.inject({ method: 'POST', url, headers, payload })).statusCode, 403)
    }
    assert.equal((await app.inject({ url: '/api/admin/characters', headers })).statusCode, 404)
    assert.equal((await app.inject({ url: '/api/admin/characters', headers: { host: 'localhost:4173' } })).statusCode, 401)
    assert.equal((await app.inject({ method: 'POST', url: '/api/visitor/captcha', headers: { ...headers, origin: 'https://elsewhere.example.test' } })).statusCode, 403)
  } finally {
    await app.close()
    await db.$disconnect()
  }
})
