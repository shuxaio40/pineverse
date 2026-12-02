import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { PrismaClient } from '@prisma/client'
import { visitor } from './visitors.js'
import { award, levelOf } from './economy.js'

/* 入站问答：10 道随机题，答对 7 道才能评论留言 */
export const quizSize = 10
export const quizPass = 7
export const quizReward = { exp: 50, pinecones: 30 }

type Question = { id: number; tag: 'furry' | 'site'; q: string; options: string[]; answer: number }
const q = (id: number, tag: Question['tag'], text: string, options: string[], answer: number): Question =>
  ({ id, tag, q: text, options, answer })

/* 50 道题库：1–25 福瑞相关，26–50 站点与常识 */
export const questions: Question[] = [
  q(1, 'furry', '「福瑞」对应的英文词是哪一个？', ['Fairy', 'Furry', 'Fury', 'Furby'], 1),
  q(2, 'furry', '「兽人」在创作语境里通常指什么？', ['只有动物没有人类特征', '具备人类特征（直立、会说话）的动物形象', '穿动物衣服的人', '机器动物'], 1),
  q(3, 'furry', '创作圈里说的「OC」是什么意思？', ['Official Color', 'Original Character 原创角色', 'Open Chat', 'Old Character'], 1),
  q(4, 'furry', '代表创作者本人的那只兽设，常被称作？', ['Ref sheet', 'Fursona', 'Suit head', 'Sona base'], 1),
  q(5, 'furry', '「Ref sheet」（设定参考图）最主要是用来做什么的？', ['记录角色加好友的方式', '给画师或做兽装的人参考角色的外形细节', '统计角色人气', '当作头像直接使用'], 1),
  q(6, 'furry', '下面哪一种动物属于犬科？', ['猞猁', '水獭', '狐狸', '小熊猫'], 2),
  q(7, 'furry', '下面哪一种动物不属于熊科？', ['棕熊', '北极熊', '马来熊', '小熊猫'], 3),
  q(8, 'furry', '萨摩耶犬最典型的毛色是？', ['纯白', '全黑', '虎斑', '奶油色带黑斑'], 0),
  q(9, 'furry', '柴犬原产于哪个国家？', ['中国', '日本', '韩国', '英国'], 1),
  q(10, 'furry', '萨摩耶在犬种分组中属于？', ['牧羊犬组', '尖嘴犬组（Spitz）', '猎犬组', '工作犬组的獒犬类'], 1),
  q(11, 'furry', '「兽装」（fursuit）通常是用什么做的？', ['真动物毛皮', '仿毛绒面料加海绵、树脂等材料', '纯金属外壳', '纸质折纸'], 1),
  q(12, 'furry', '兽圈里的「兽展」英文一般写作？', ['Furry convention', 'Animal fair', 'Pet show', 'Beast market'], 0),
  q(13, 'furry', '兽人设定里，「鳞兽」一般指哪一类？', ['长鳞片的爬行类或龙类兽人', '长羽毛的鸟类', '只有毛发的哺乳类', '水生软体动物'], 0),
  q(14, 'furry', '「拟人化」对应的英文术语是？', ['Animalization', 'Anthropomorphism', 'Personification of pets', 'Humanization'], 1),
  q(15, 'furry', '下面哪一项不是常见的兽人「物种」分类？', ['犬科', '猫科', '兔科', '键盘科'], 3),
  q(16, 'furry', '兽设（角色设定）通常不包含下面哪一项？', ['物种与配色', '姓名与性格', '角色的身高体重', '创作者的银行卡号'], 3),
  q(17, 'furry', '福瑞文化作为有组织的亚文化，大致兴起于？', ['1920 年代', '1950 年代', '1980 年代', '2015 年以后'], 2),
  q(18, 'furry', '在兽人绘画里，耳朵的「立耳」指？', ['耳朵向下折', '耳朵竖立向上', '耳朵贴在头上', '没有耳朵'], 1),
  q(19, 'furry', '下面哪种动物属于猫科？', ['貂', '獾', '猞猁', '水獭'], 2),
  q(20, 'furry', '「fluffy」这个词在兽圈里通常形容？', ['毛茸茸的', '光滑的', '冰冷的', '扁平的'], 0),
  q(21, 'furry', '兽人设定中，尾巴经常被用来表达什么？', ['角色的年龄', '角色的情绪', '角色的存款', '角色的血型'], 1),
  q(22, 'furry', '龙类角色在兽圈里通常被归为？', ['普通犬科', '鳞兽或神话生物', '鸟类', '昆虫'], 1),
  q(23, 'furry', '穿兽装跳舞、和观众互动的表演形式叫？', ['Fursuit dance', 'Street magic', 'Cosplay battle', 'Puppet show'], 0),
  q(24, 'furry', '下面哪一个不是常见的兽人身体结构类型？', ['趾行（digitigrade）', '跖行（plantigrade）', '半人马式', '光合式'], 3),
  q(25, 'furry', '兽圈里「拼装兽装」最常见的部件是？', ['只做尾巴', '头、手爪、脚爪和尾巴', '只有耳朵', '只有披风'], 1),

  q(26, 'site', '在松界里，「308 寝室」住的是哪个班的同学？', ['计算机一班', '汽修二班', '转校生', '优秀毕业生'], 0),
  q(27, 'site', '松界站内的虚拟货币叫什么？', ['松子', '松果', '松针', '松脂'], 1),
  q(28, 'site', '站内等级一共开放到几级？', ['Lv3', 'Lv5', 'Lv6', 'Lv9'], 2),
  q(29, 'site', '入站答题要答对多少题才能评论留言？', ['5 题', '6 题', '7 题', '10 题'], 2),
  q(30, 'site', '每天签到可以领到什么？', ['松果', '兽装', '头像框', '管理员权限'], 0),
  q(31, 'site', '「青岚市」在站内设定里是什么？', ['真实存在的城市', '虚构的城市', '一个游戏副本', '一所学校'], 1),
  q(32, 'site', '站内「里世界」通常指？', ['与现实相对的另一面世界', '网站的后台', '深夜的论坛板块', '一个回收站'], 0),
  q(33, 'site', '松界的故事与角色属于？', ['真实人物传记', '虚构创作', '新闻纪实', '历史档案'], 1),
  q(34, 'site', '给角色「投果」会消耗什么？', ['经验值', '松果', '等级', '签到天数'], 1),
  q(35, 'site', '论坛在未登录时的表现是？', ['可以随意浏览', '需要登录才能查看', '只能看标题', '可以发帖但不能看'], 1),
  q(36, 'site', '排行榜里「评分榜」是按什么排的？', ['角色创建时间', '平均星级评分', '名字笔画', '签到人数'], 1),
  q(37, 'site', '补签需要满足的条件是？', ['补未来的日期', '补本月的过去日期且消耗松果', '可以随意补任何年份', '不需要消耗'], 1),
  q(38, 'site', '「充能」和「投果」的关系是？', ['两者完全一样', '都要消耗松果，充能可以一次投入更多', '充能免费', '投果会扣经验'], 1),
  q(39, 'site', '自己的 OC 在角色名录里的可见范围是？', ['所有人可见', '只有自己可见（别人只能通过链接打开）', '只有管理员可见', '不可见'], 1),
  q(40, 'site', 'HTTP 状态码 404 通常表示？', ['服务器内部错误', '找不到请求的资源', '请求成功', '需要登录'], 1),
  q(41, 'site', '1 KB 等于多少字节？', ['100', '1000', '1024', '2048'], 2),
  q(42, 'site', '二进制 1010 换算成十进制是？', ['8', '10', '12', '16'], 1),
  q(43, 'site', 'HTML 的中文全称是？', ['超文本标记语言', '高级文本语言', '主页链接语言', '超链接工具'], 0),
  q(44, 'site', '太阳系中体积最大的行星是？', ['地球', '火星', '木星', '土星'], 2),
  q(45, 'site', '中国最长的河流是？', ['黄河', '长江', '珠江', '黑龙江'], 1),
  q(46, 'site', '平年一共有多少天？', ['354', '360', '365', '366'], 2),
  q(47, 'site', '1 小时等于多少秒？', ['600', '1800', '3600', '7200'], 2),
  q(48, 'site', '1920×1080 的分辨率通常被称作？', ['720p', '1080p', '2K', '4K'], 1),
  q(49, 'site', '「冬至」通常出现在北半球的几月？', ['3 月', '6 月', '9 月', '12 月'], 3),
  q(50, 'site', '松果是哪种树的果实？', ['松树', '枫树', '银杏', '柳树'], 0),
]

const byId = new Map(questions.map(item => [item.id, item]))

const shuffle = <T>(list: T[]) => {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/* 抽题：一半福瑞、一半站点常识，顺序打乱 */
export function drawQuiz() {
  const furry = shuffle(questions.filter(item => item.tag === 'furry')).slice(0, Math.ceil(quizSize / 2))
  const site = shuffle(questions.filter(item => item.tag === 'site')).slice(0, quizSize - furry.length)
  return shuffle([...furry, ...site])
}

export const examPassed = async (request: FastifyRequest, db: PrismaClient) => {
  const me = await visitor(db, request)
  return { me, passed: Boolean(me?.examPassedAt) }
}

export function quizRoutes(app: FastifyInstance, db: PrismaClient) {
  app.get('/api/quiz', async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const paper = drawQuiz()
    return {
      size: quizSize, pass: quizPass, reward: quizReward,
      passed: Boolean(me.examPassedAt), best: me.examScore,
      questions: paper.map(item => ({ id: item.id, tag: item.tag, q: item.q, options: item.options })),
    }
  })

  app.post<{ Body: { answers: { id: number; choice: number }[] } }>('/api/quiz', {
    schema: { body: { type: 'object', required: ['answers'], additionalProperties: false,
      properties: { answers: { type: 'array', maxItems: 30, items: {
        type: 'object', required: ['id', 'choice'], additionalProperties: false,
        properties: { id: { type: 'integer', minimum: 1, maximum: 100 }, choice: { type: 'integer', minimum: 0, maximum: 3 } },
      } } } } },
  }, async (req, reply) => {
    const me = await visitor(db, req)
    if (!me) return reply.code(401).send({ message: '请先登录访客账号' })
    const answered = new Map(req.body.answers.map(row => [row.id, row.choice]))
    const wrong = [] as { id: number; q: string; answer: number; chose: number | null }[]
    let score = 0
    /* 只统计题库里存在的题，避免前端伪造题目刷分 */
    for (const [id, choice] of answered) {
      const item = byId.get(id)
      if (!item) continue
      if (item.answer === choice) score++
      else wrong.push({ id, q: item.q, answer: item.answer, chose: choice })
    }
    const passed = score >= quizPass
    const best = Math.max(me.examScore, score)
    await db.visitor.update({
      where: { id: me.id },
      data: { examScore: best, ...(passed && !me.examPassedAt ? { examPassedAt: new Date() } : {}) },
    })
    /* 第一次通过才发奖励，重复刷题不刷松果 */
    const firstTime = passed && !me.examPassedAt
    const saved = firstTime ? await award(db, me.id, quizReward.exp, quizReward.pinecones) : null
    return {
      score, total: answered.size, pass: quizPass, passed, firstTime, best,
      wrong: wrong.map(row => ({ id: row.id, q: row.q, answer: row.answer })),
      reward: firstTime ? quizReward : null,
      exp: saved?.exp ?? me.exp, pinecones: saved?.pinecones ?? me.pinecones,
      level: levelOf(saved?.exp ?? me.exp),
    }
  })
}
