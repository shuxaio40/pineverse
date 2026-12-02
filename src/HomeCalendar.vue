<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import { monthStats, signin, signedOn, todayISO } from './signin'
import { sessionName } from './session'

const signedIn = computed(() => Boolean(sessionName.value))

const weekday = ['一', '二', '三', '四', '五', '六', '日']
const pad = (value: number) => String(value).padStart(2, '0')
const today = new Date()
const view = ref(new Date(today.getFullYear(), today.getMonth(), 1))
const year = computed(() => view.value.getFullYear())
const month = computed(() => view.value.getMonth())
const stats = computed(() => signedIn.value
  ? monthStats(year.value, month.value)
  : { signed: 0, missed: 0, elapsed: 0, total: 0, rate: 0 })

type Day = { key: string; day: number; inMonth: boolean; isToday: boolean; signed: boolean; missed: boolean }
const days = computed<Day[]>(() => {
  const first = new Date(year.value, month.value, 1)
  const offset = (first.getDay() + 6) % 7
  const start = new Date(year.value, month.value, 1 - offset)
  const now = todayISO()
  const firstSign = signin.value.days[0] ?? ''
  const active = signedIn.value
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
    const key = date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
    const signed = active && signedOn(key)
    return {
      key, day: date.getDate(), inMonth: date.getMonth() === month.value,
      isToday: key === now, signed,
      missed: active && !signed && key < now && (!firstSign || key >= firstSign),
    }
  })
})
const monthLabel = computed(() => year.value + ' 年 ' + (month.value + 1) + ' 月')
const isCurrent = computed(() => year.value === today.getFullYear() && month.value === today.getMonth())

function shift(step: number) {
  view.value = new Date(year.value, month.value + step, 1)
}
function go(day: Day) {
  location.href = '/calendar?d=' + day.key
}
</script>

<template>
  <section class="panel home-cal" aria-labelledby="home-cal-title">
    <header class="home-cal-head">
      <div>
        <h2 id="home-cal-title"><Icon name="calendar" /> 松界日历</h2>
        <p>看一眼这个月签到了几天，漏了几天。</p>
      </div>
      <div class="home-cal-nav">
        <button type="button" aria-label="上一月" @click="shift(-1)"><Icon name="back" /></button>
        <strong>{{ monthLabel }}</strong>
        <button type="button" aria-label="下一月" @click="shift(1)"><Icon name="arrow" /></button>
      </div>
    </header>

    <div class="home-cal-grid">
      <div class="home-cal-board">
        <div class="home-cal-week" aria-hidden="true"><span v-for="day in weekday" :key="day">{{ day }}</span></div>
        <div class="home-cal-days">
          <button v-for="day in days" :key="day.key" type="button"
                  :class="{ out: !day.inMonth, today: day.isToday, signed: day.signed, missed: day.missed }"
                  :title="day.key + (day.signed ? ' 已签到' : day.missed ? ' 漏签' : '')"
                  @click="go(day)">{{ day.day }}</button>
        </div>
      </div>
      <div class="home-cal-side">
        <template v-if="signedIn">
          <p class="home-cal-figure"><strong>{{ stats.signed }}</strong><span>本月已签</span></p>
          <p class="home-cal-figure warn"><strong>{{ stats.missed }}</strong><span>本月漏签</span></p>
          <p class="home-cal-streak"><Icon name="sparkles" /> 连续签到 <strong>{{ signin.streak }}</strong> 天</p>
          <a class="home-cal-link" href="/calendar">打开完整日历 <Icon name="arrow" /></a>
        </template>
        <template v-else>
          <p class="home-cal-lock"><Icon name="lock" /> 登录后可签到，也能看到本月漏了几天。</p>
          <a class="home-cal-link" href="/me">去登录 <Icon name="arrow" /></a>
        </template>
      </div>
    </div>
    <p v-if="!isCurrent" class="home-cal-tip">正在查看 {{ monthLabel }}，点任意一天可以跳到日历里细看。</p>
  </section>
</template>
