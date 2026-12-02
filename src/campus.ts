/* 青岚职业技术学校 · 校园三维场景数据
   坐标单位约等于 1 米：x 向东、y 向南、z 向上，地面范围 320 × 300 */

export type Box3 = {
  x: number; y: number; w: number; d: number; h: number
  color: string; roof?: string
  id?: string; name?: string; desc?: string; meta?: string; label?: boolean
}
export type Ellipse3 = { cx: number; cy: number; rx: number; ry: number; z: number; color: string }
export type Tree3 = { x: number; y: number; r: number; color: string }
export type Scene3 = {
  title: string; subtitle: string; center: [number, number]
  ground: Box3; flats: Box3[]; ellipses: Ellipse3[]; trees: Tree3[]; buildings: Box3[]
}

const WALL = '#d8cbb2'
const ROAD = '#e6ddcd'
const PLAZA = '#ded3bf'

export const campusScene: Scene3 = {
  title: '青岚职业技术学校',
  subtitle: '云岫省青岚市城南区 · 校园俯瞰',
  center: [160, 150],
  ground: { x: -6, y: -6, w: 332, d: 312, h: 3, color: '#a8cd8b' },

  /* 贴地铺装：按顺序叠加，后画的压在上面 */
  flats: [
    { x: 148, y: 108, w: 20, d: 150, h: 3.2, color: ROAD, id: 'road-main' },
    { x: 12, y: 94, w: 296, d: 13, h: 3.2, color: ROAD, id: 'road-cross' },
    { x: 200, y: 107, w: 12, d: 126, h: 3.2, color: ROAD, id: 'road-east' },
    { x: 168, y: 118, w: 32, d: 10, h: 3.2, color: ROAD, id: 'road-branch' },
    { x: 130, y: 234, w: 56, d: 32, h: 3.22, color: PLAZA, id: 'plaza' },
    { x: 148, y: 266, w: 20, d: 34, h: 3.22, color: PLAZA, id: 'gate-road' },
    { x: 214, y: 162, w: 78, d: 14, h: 3.2, color: PLAZA, id: 'library-court' },
    { x: 122, y: 152, w: 66, d: 26, h: 3.2, color: PLAZA, id: 'teaching-court' },
    { x: 30, y: 92, w: 84, d: 8, h: 3.2, color: ROAD, id: 'dorm-path' },
    { x: 184, y: 30, w: 10, d: 66, h: 3.2, color: ROAD, id: 'workshop-path' },
    { x: -6, y: 298, w: 332, d: 14, h: 3.1, color: '#cdc7bb', id: 'city-road' },
  ],

  /* 操场：两层椭圆，外圈跑道、内圈草坪 */
  ellipses: [
    { cx: 78, cy: 212, rx: 50, ry: 38, z: 3.4, color: '#d18a72' },
    { cx: 78, cy: 212, rx: 37, ry: 25, z: 3.55, color: '#8fc272' },
  ],

  trees: [
    { x: 22, y: 120, r: 7.4, color: '#eaa9b7' },
    { x: 44, y: 120, r: 6.3, color: '#7cb06a' },
    { x: 66, y: 120, r: 6.3, color: '#7cb06a' },
    { x: 110, y: 134, r: 6.6, color: '#eaa9b7' },
    { x: 110, y: 172, r: 6.6, color: '#7cb06a' },
    { x: 190, y: 172, r: 6.3, color: '#7cb06a' },
    { x: 190, y: 62, r: 6.6, color: '#7cb06a' },
    { x: 130, y: 252, r: 6.0, color: '#eaa9b7' },
    { x: 196, y: 252, r: 6.0, color: '#eaa9b7' },
    { x: 136, y: 198, r: 5.6, color: '#7cb06a' },
    { x: 100, y: 16, r: 6.6, color: '#7cb06a' },
    { x: 176, y: 15, r: 6.3, color: '#eaa9b7' },
    { x: 246, y: 15, r: 6.3, color: '#7cb06a' },
    { x: 300, y: 180, r: 6.3, color: '#7cb06a' },
    { x: 296, y: 108, r: 6.0, color: '#eaa9b7' },
  ],

  buildings: [
    /* 围墙 */
    { x: 4, y: 4, w: 312, d: 2.6, h: 1.8, color: WALL },
    { x: 4, y: 292, w: 132, d: 2.6, h: 1.8, color: WALL },
    { x: 198, y: 292, w: 118, d: 2.6, h: 1.8, color: WALL },
    { x: 4, y: 4, w: 2.6, d: 290, h: 1.8, color: WALL },
    { x: 313.4, y: 4, w: 2.6, d: 290, h: 1.8, color: WALL },

    /* 宿舍区 —— 308 在靠里的那栋 */
    {
      x: 30, y: 34, w: 34, d: 56, h: 21, color: '#f0e7d7', roof: '#8ba0b4', id: 'dorm-a',
      name: '宿舍 A', desc: '低年级寝室楼，走廊尽头是公共洗漱间，熄灯前总有拖鞋声。', meta: '六层 · 六人寝',
    },
    {
      x: 72, y: 34, w: 34, d: 56, h: 21, color: '#f0e7d7', roof: '#8ba0b4', id: 'dorm-b',
      name: '308 寝室', desc: '松子的寝室在这里。六个床位：松子、区三、蒙特、橘子、亿希、天次。他和橘子换了床，睡上铺，恐高，头一晚靠着蒙特陪才敢动。', meta: '308 · 六人寝',
    },

    /* 食堂 */
    {
      x: 124, y: 34, w: 58, d: 46, h: 14, color: '#f3e9d6', roof: '#7f989b', id: 'canteen',
      name: '食堂', desc: '中午最挤的地方。松子一天只吃这一顿，同学喊他一起去，他常找借口留在教室。', meta: '两层 · 早中晚三餐',
    },

    /* 实训区 */
    {
      x: 206, y: 30, w: 84, d: 40, h: 16, color: '#eee6d8', roof: '#8b9298', id: 'workshop',
      name: '实训区', desc: '汽修与电梯实训车间，冥沨分班之后大部分时间在这里。', meta: '汽修 / 电梯 / 机电',
    },
    {
      x: 206, y: 76, w: 48, d: 16, h: 9, color: '#e9e2d4', roof: '#a7aeb4', id: 'workshop-b',
      name: '电梯实训车间', label: false, desc: '一整面墙的楼层按钮与门机，练到手熟为止。', meta: '一层 · 实操工位',
    },

    /* 教学楼（U 型） */
    {
      x: 118, y: 116, w: 76, d: 34, h: 26, color: '#f2e7d5', roof: '#c4694f', id: 'teaching',
      name: '教学楼', desc: '早读、记迟到、点名、收发作业都在这里。松子第一次进班时，坐在冥沨旁边。', meta: '五层 · 计算机一班在四楼',
    },
    {
      x: 118, y: 154, w: 30, d: 22, h: 19, color: '#f2e7d5', roof: '#c4694f', id: 'teaching-w',
      name: '教学楼西翼', label: false, desc: '机房与多媒体教室，下午的课多半在这边。', meta: '三层',
    },
    {
      x: 164, y: 154, w: 30, d: 22, h: 19, color: '#f2e7d5', roof: '#c4694f', id: 'teaching-e',
      name: '教学楼东翼', label: false, desc: '教师办公室与阶梯教室，班委会常在这里开。', meta: '三层',
    },

    /* 图书馆 */
    {
      x: 218, y: 114, w: 66, d: 40, h: 18, color: '#f0e2cf', roof: '#b3604a', id: 'library',
      name: '图书馆', desc: '靠窗的位置下午有太阳，偶尔有人趴在那儿睡着。', meta: '四层 · 自习区到十点',
    },

    /* 行政楼 */
    {
      x: 212, y: 194, w: 58, d: 34, h: 16, color: '#f1e6d3', roof: '#b5846a', id: 'office',
      name: '行政楼', desc: '教务、学籍、分班名单都从这栋楼出来。分班考试的结果，也是在这里贴出来的。', meta: '三层 · 教务处 / 学工处',
    },

    /* 看台与旗杆 */
    { x: 42, y: 162, w: 70, d: 10, h: 10, color: '#e6dcc6', roof: '#c8b59a', id: 'stand',
      name: '操场看台', desc: '晨跑点名、运动会都在这排台阶上。体育委员站在最前面吹哨子。', meta: '露天 · 三级台阶' },
    { x: 176, y: 248, w: 1.6, d: 1.6, h: 17, color: '#d8d2c4', roof: '#c2bbab', id: 'flag',
      name: '旗杆', label: false, desc: '每周一早上在这儿升旗，队伍按班级排好，迟到的人站在最后一排。', meta: '广场正中' },

    /* 校门 */
    { x: 138, y: 280, w: 8, d: 11, h: 11, color: '#e9dcc6', roof: '#b9a98d', id: 'gate-p1' },
    { x: 194, y: 280, w: 8, d: 11, h: 11, color: '#e9dcc6', roof: '#b9a98d', id: 'gate-p2' },
    {
      x: 134, y: 288, w: 72, d: 5, h: 8, color: '#e9dcc6', roof: '#b9a98d', id: 'gate',
      name: '校门', desc: '开学那天，松青把他送到这里，说「读吧，钱我想办法」。', meta: '城南区 · 青岚职校',
    },
  ],
}
