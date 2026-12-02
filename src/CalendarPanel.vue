<script setup lang="ts">
import { computed, ref } from 'vue'
import Avatar from './Avatar.vue'
import Icon from './Icon.vue'
import { birthdayIcon, festivalsOf, formatBirthday, isoOf, lunarOf, parseBirthday, zodiacOf, type Festival } from './calendar'
import { monthStats, signToday, signedOn, signedToday, signin, todayISO } from './signin'
import { loadEconomy } from './economy'
import { sessionName } from './session'
type Character = { id: string; name: string; birthday?: string | null; category?: string }
const props = defineProps<{ characters?: Character[] }>()
/* 签到需要登录访客账号：未登录时日历只展示节日与生日 */
const signedIn = computed(() => Boolean(sessionName.value))

const weekday = ['一', '二', '三', '四', '五', '六', '日']
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())
const today = startOfDay(new Date())
/* 支持从首页小日历跳进来看某一天：/calendar?d=2026-12-05 */
const wanted = new URLSearchParams(location.search).get('d')
const picked = wanted && /^\d{4}-\d{2}-\d{2}$/.test(wanted) ? startOfDay(new Date(wanted + 'T00:00:00')) : null
const view = ref(picked ? new Date(picked.getFullYear(), picked.getMonth(), 1) : new Date(today.getFullYear(), today.getMonth(), 1))
const selected = ref(picked ?? today)

const year = computed(() => view.value.getFullYear())
const month = computed(() => view.value.getMonth())

const roster = computed(() => (props.characters ?? [])
  .map(item => ({ ...item, date: parseBirthday(item.birthday) }))
  .filter(item => item.date) as (Character & { date: { month: number; day: number } })[])

function birthdaysOf(date: Date) {
  return roster.value.filter(item => item.date.month === date.getMonth() + 1 && item.date.day === date.getDate())
}

type Cell = {
  key: string; date: Date; day: number; inMonth: boolean; isToday: boolean
  lunar: string; festivals: Festival[]; people: Character[]
  signed: boolean; missed: boolean
}
const cells = computed<Cell[]>(() => {
  const first = new Date(year.value, month.value, 1)
  const offset = (first.getDay() + 6) % 7
  const start = new Date(year.value, month.value, 1 - offset)
  const today = todayISO()
  const firstSign = signin.value.days[0] ?? ''
  const active = signedIn.value
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
    const lunar = lunarOf(date)
    const key = isoOf(date)
    const signed = active && signedOn(key)
    return {
      key, date, day: date.getDate(), inMonth: date.getMonth() === month.value,
      isToday: key === today,
      lunar: lunar.day === 1 ? lunar.monthName : lunar.label,
      festivals: festivalsOf(date),
      people: birthdaysOf(date),
      signed,
      /* 漏签：已经过去、已经加入签到、却没签到的日子 */
      missed: active && !signed && key < today && (!firstSign || key >= firstSign),
    }
  })
})

const stats = computed(() => signedIn.value
  ? monthStats(year.value, month.value)
  : { signed: 0, missed: 0, elapsed: 0, total: 0, rate: 0 })

const selectedFestivals = computed(() => festivalsOf(selected.value))
const selectedBirthdays = computed(() => birthdaysOf(selected.value))
const selectedLunar = computed(() => lunarOf(selected.value))
const selectedLabel = computed(() => `${selected.value.getFullYear()} 年 ${selected.value.getMonth() + 1} 月 ${selected.value.getDate()} 日`)
const selectedWeekday = computed(() => '星期' + weekday[(selected.value.getDay() + 6) % 7])

function shift(step: number) {
  const next = new Date(year.value, month.value + step, 1)
  view.value = next
  const sameMonth = next.getFullYear() === today.getFullYear() && next.getMonth() === today.getMonth()
  selected.value = sameMonth ? today : next
}
function goToday() {
  view.value = new Date(today.getFullYear(), today.getMonth(), 1)
  selected.value = today
}
function pick(cell: Cell) {
  selected.value = cell.date
  if (!cell.inMonth) view.value = new Date(cell.date.getFullYear(), cell.date.getMonth(), 1)
}
const isSelected = (date: Date) => date.getTime() === selected.value.getTime()

/* 未来 120 天里最近的节日与生日 */
type Upcoming = { key: string; date: Date; festivals: Festival[]; people: Character[]; days: number }
const upcoming = computed<Upcoming[]>(() => {
  const list: Upcoming[] = []
  for (let index = 0; index < 120 && list.length < 6; index++) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + index)
    const festivals = festivalsOf(date)
    const people = birthdaysOf(date)
    if (festivals.length || people.length) {
      list.push({ key: isoOf(date), date, festivals, people, days: index })
    }
  }
  return list
})
const monthBirthdays = computed(() => roster.value
  .filter(item => item.date.month === month.value + 1)
  .sort((a, b) => a.date.day - b.date.day))

const dayText = (date: Date) => `${date.getMonth() + 1}/${date.getDate()}`
function birthdayDay(value?: string | null) {
  const date = parseBirthday(value)
  return date ? date.month + '/' + date.day : ''
}
function jump(date: Date) {
  selected.value = startOfDay(date)
  view.value = new Date(date.getFullYear(), date.getMonth(), 1)
}

/* 签到状态：选中那一天签了没有、漏了没有 */
const signNote = ref('')
const selectedKey = computed(() => isoOf(selected.value))
const selectedSigned = computed(() => signedIn.value && signedOn(selectedKey.value))
const selectedMissed = computed(() => {
  if (!signedIn.value) return false
  const key = selectedKey.value
  const first = signin.value.days[0] ?? ''
  return !selectedSigned.value && key < todayISO() && (!first || key >= first)
})
async function sign() {
  if (!sessionName.value) { signNote.value = '请先登录访客账号再签到'; return }
  if (signedToday.value) return
  try {
    const saved = await signToday()
    if (saved) {
      signNote.value = `签到成功，连续 ${saved.streak} 天，领取 ${saved.reward} 颗松果`
      void loadEconomy()
    }
  } catch (problem) {
    signNote.value = (problem as Error).message
  }
}
</script>

<template>
  <section class="cal-panel panel" aria-labelledby="cal-title">
    <header class="cal-head">
      <div class="cal-title">
        <h2 id="cal-title"><Icon name="calendar" /> 松界日历</h2>
        <p>节日、农历、角色生日，还有每一天的签到。</p>
        <div class="cal-stats" aria-live="polite">
          <template v-if="signedIn">
            <span class="good"><Icon name="star" /> 本月已签 <strong>{{ stats.signed }}</strong> 天</span>
            <span :class="{ warn: stats.missed > 0 }"><Icon name="clock" /> 漏签 <strong>{{ stats.missed }}</strong> 天</span>
            <span><Icon name="sparkles" /> 连续 <strong>{{ signin.streak }}</strong> 天</span>
          </template>
          <span v-else class="cal-stats-lock"><Icon name="lock" /> 登录后可签到、查看漏签</span>
        </div>
      </div>
      <div class="cal-nav" role="group" aria-label="切换月份">
        <button type="button" :aria-label="'上一月'" @click="shift(-1)"><Icon name="back" /></button>
        <strong aria-live="polite">{{ year }} 年 {{ month + 1 }} 月</strong>
        <button type="button" :aria-label="'下一月'" @click="shift(1)"><Icon name="arrow" /></button>
        <button type="button" class="cal-today" @click="goToday">今天</button>
      </div>
    </header>

    <div class="cal-layout">
      <div class="cal-main">
        <div class="cal-weekdays" aria-hidden="true">
          <span v-for="day in weekday" :key="day">{{ day }}</span>
        </div>
        <div class="cal-grid">
          <button v-for="cell in cells" :key="cell.key" type="button" class="cal-day"
                  :class="{ out: !cell.inMonth, today: cell.isToday, on: isSelected(cell.date), 'has-birthday': cell.people.length, 'has-festival': cell.festivals.length, signed: cell.signed, missed: cell.missed }"
                  :style="cell.festivals.length ? { ['--art' as string]: `'${cell.festivals[0].icon}'` } : undefined"
                  :aria-label="`${cell.date.getMonth() + 1} 月 ${cell.day} 日${cell.isToday ? '，今天' : ''}${cell.signed ? '，已签到' : cell.missed ? '，漏签' : ''}${cell.festivals.length ? '，' + cell.festivals.map(f => f.name).join('、') : ''}${cell.people.length ? '，' + cell.people.map(p => p.name).join('、') + '的生日' : ''}`"
                  :aria-pressed="isSelected(cell.date)" @click="pick(cell)">
            <span class="cal-day-top">
              <span class="cal-num">{{ cell.day }}</span>
              <span class="cal-lunar">{{ cell.lunar }}</span>
            </span>
            <span v-if="cell.festivals.length" class="cal-festival" :class="cell.festivals[0].kind"><span class="cal-icon" aria-hidden="true">{{ cell.festivals[0].icon }}</span>{{ cell.festivals[0].name }}</span>
            <span class="cal-sign" aria-hidden="true">
              <Icon v-if="cell.signed" name="star" /><i v-else-if="cell.missed"></i>
            </span>
            <span v-if="cell.people.length" class="cal-people">
              <Avatar v-for="person in cell.people.slice(0, 3)" :key="person.id" :name="person.name" :id="person.id" />
            </span>
          </button>
        </div>
      </div>

      <aside class="cal-side">
        <section class="cal-detail cal-signin">
          <h4><Icon name="star" /> 本月签到</h4>
          <template v-if="signedIn">
            <div class="cal-signin-figures">
              <div><strong>{{ stats.signed }}</strong><small>已签</small></div>
              <div :class="{ warn: stats.missed > 0 }"><strong>{{ stats.missed }}</strong><small>漏签</small></div>
              <div><strong>{{ stats.elapsed }}</strong><small>已过天数</small></div>
            </div>
            <div class="cal-signin-bar" role="img" :aria-label="`本月签到率 ${stats.rate}%`"><i :style="{ width: stats.rate + '%' }"></i></div>
            <p class="cal-signin-hint">
              {{ stats.missed ? '这个月还差 ' + stats.missed + ' 天没签，今天补上还来得及。' : '这个月一天都没漏，继续保持。' }}
            </p>
            <button type="button" class="cal-signin-button" :disabled="signedToday" @click="sign">
              <Icon :name="signedToday ? 'star' : 'sparkles'" /> {{ signedToday ? '今天已签到' : '签到' }}
            </button>
            <p v-if="signNote" class="cal-signin-note" role="status">{{ signNote }}</p>
          </template>
          <template v-else>
            <p class="cal-empty">登录访客账号后就能签到，这里会显示本月签了几天、漏了几天。</p>
            <a class="cal-signin-button" href="/me"><Icon name="lock" /> 去登录</a>
          </template>
        </section>

        <section class="cal-detail">
          <p class="cal-detail-kicker">{{ selectedWeekday }}</p>
          <h3>{{ selectedLabel }}</h3>
          <p class="cal-detail-lunar">农历{{ selectedLunar.label }}</p>
          <p v-if="selectedSigned" class="cal-day-flag signed"><Icon name="star" /> 这一天签到了</p>
          <p v-else-if="selectedMissed" class="cal-day-flag missed"><Icon name="clock" /> 这一天漏签了</p>
          <p v-else-if="selectedKey > todayISO()" class="cal-day-flag future"><Icon name="calendar" /> 还没到这一天</p>

          <div v-if="selectedFestivals.length" class="cal-detail-group">
            <h4><Icon name="sparkles" /> 节日</h4>
            <ul class="cal-tags">
              <li v-for="festival in selectedFestivals" :key="festival.name" :class="festival.kind"><span class="cal-icon" aria-hidden="true">{{ festival.icon }}</span>{{ festival.name }}</li>
            </ul>
          </div>
          <div v-if="selectedBirthdays.length" class="cal-detail-group">
            <h4><Icon name="cake" /> 生日</h4>
            <ul class="cal-birth-list">
              <li v-for="person in selectedBirthdays" :key="person.id">
                <a :href="'/characters/' + person.id">
                  <Avatar :name="person.name" :id="person.id" />
                  <span><strong>{{ person.name }}</strong><small>{{ zodiacOf(person.birthday) }} · {{ formatBirthday(person.birthday) }}</small></span>
                </a>
              </li>
            </ul>
          </div>
          <p v-if="!selectedFestivals.length && !selectedBirthdays.length" class="cal-empty">这一天还是普通的一天，适合安静地过。</p>
        </section>

        <section v-if="monthBirthdays.length" class="cal-detail">
          <h4><Icon name="cake" /> 本月生日</h4>
          <ul class="cal-mini-list">
            <li v-for="person in monthBirthdays" :key="person.id">
              <a :href="'/characters/' + person.id"><span>{{ birthdayDay(person.birthday) }}</span>{{ person.name }}</a>
              <small>{{ zodiacOf(person.birthday) }}</small>
            </li>
          </ul>
        </section>

        <section class="cal-detail">
          <h4><Icon name="calendar" /> 接下来</h4>
          <ul class="cal-upcoming">
            <li v-for="item in upcoming" :key="item.key" :class="{ now: item.days === 0, birthday: item.people.length }">
              <button type="button" @click="jump(item.date)">
                <span class="cal-up-date">{{ dayText(item.date) }}</span>
                <span class="cal-up-body">
                  <strong>{{ [...item.festivals.map(f => f.icon + ' ' + f.name), ...item.people.map(p => birthdayIcon + ' ' + p.name + '生日')].join(' · ') }}</strong>
                  <small>{{ item.days === 0 ? '就是今天' : item.days + ' 天后' }}</small>
                </span>
                <Icon v-if="item.people.length" name="cake" />
              </button>
            </li>
          </ul>
          <p v-if="!upcoming.length" class="cal-empty">近期没有标记的节日。</p>
        </section>
      </aside>
    </div>

    <footer class="cal-legend">
      <span><i class="dot solar"></i>公历节日</span>
      <span><i class="dot lunar"></i>农历节日</span>
      <span><i class="dot term"></i>节气</span>
      <span><i class="dot birthday"></i>角色生日</span>
      <template v-if="signedIn">
        <span><i class="dot signed"></i>已签到</span>
        <span><i class="dot missed"></i>漏签</span>
      </template>
    </footer>
  </section>
</template>
