<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import { monthStats, signToday, signedToday, signin } from './signin'
import { sessionName } from './session'
import { loadEconomy } from './economy'

const celebrating = ref(false)
const message = ref('')
const busy = ref(false)
const signedIn = computed(() => Boolean(sessionName.value))
const today = new Date()
const stats = computed(() => signedIn.value
  ? monthStats(today.getFullYear(), today.getMonth())
  : { signed: 0, missed: 0, elapsed: 0, total: 0, rate: 0 })
const particles = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37.3) % 100,
  delay: (i % 7) * .12,
  duration: 1.3 + (i % 5) * .18,
  color: ['#f6c85f', '#ef7d7d', '#8fd3a6', '#7fb8f0', '#d7a6ef'][i % 5],
  rotate: (i * 47) % 360,
}))

async function sign() {
  if (!signedIn.value) { message.value = '请先登录访客账号再签到'; return }
  if (signedToday.value || busy.value) return
  busy.value = true
  try {
    const saved = await signToday()
    if (!saved) { message.value = '今天已经签到过了'; return }
    message.value = `签到成功！连续 ${saved.streak} 天，领取 ${saved.reward} 颗松果`
    celebrating.value = true
    setTimeout(() => { celebrating.value = false }, 2200)
    void loadEconomy()
  } catch (problem) {
    message.value = (problem as Error).message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="panel signin-card" :class="{ 'signin-locked': !signedIn }">
    <div class="signin-info">
      <div class="signin-badge"><Icon :name="signedIn ? 'sun' : 'lock'" /></div>
      <div v-if="signedIn">
        <h2>每日签到</h2>
        <p>连续 <strong>{{ signin.streak }}</strong> 天 · 累计 <strong>{{ signin.total }}</strong> 天</p>
        <p class="signin-month">本月已签 <strong>{{ stats.signed }}</strong> 天 · 漏签 <strong :class="{ warn: stats.missed > 0 }">{{ stats.missed }}</strong> 天</p>
      </div>
      <div v-else>
        <h2>每日签到</h2>
        <p>登录访客账号后才能签到，签到记录会显示在日历里。</p>
      </div>
    </div>
    <div class="signin-actions">
      <template v-if="signedIn">
        <button type="button" class="signin-button" :class="{ done: signedToday }" :disabled="signedToday || busy" @click="sign">
          <Icon :name="signedToday ? 'star' : 'sparkles'" /> {{ signedToday ? '今日已签到' : busy ? '签到中…' : '签到' }}
        </button>
        <a class="signin-link" href="/calendar" title="在日历里看每一天签到了没有">查看签到日历 <Icon name="arrow" /></a>
      </template>
      <a v-else class="signin-button" href="/me"><Icon name="arrow" /> 去登录</a>
    </div>
    <p v-if="message" class="signin-message" role="status">{{ message }}</p>
    <div v-if="celebrating" class="signin-party" aria-hidden="true">
      <span v-for="(p, i) in particles" :key="i" :style="{
        left: p.left + '%', animationDelay: p.delay + 's', animationDuration: p.duration + 's',
        background: p.color, transform: 'rotate(' + p.rotate + 'deg)',
      }"></span>
    </div>
  </section>
</template>
