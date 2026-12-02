<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Icon from './Icon.vue'
import { json, request } from './request'
import { sessionName, setSession } from './session'
import { economy, economyReady, levelMarks, loadEconomy, patchEconomy } from './economy'
import { isoDay, loadSignin, makeUpSign, signin } from './signin'

const busy = ref(false)
const note = ref('')
const error = ref('')
const renaming = ref(false)
const nameDraft = ref('')
const signedIn = computed(() => Boolean(sessionName.value))
const today = new Date()

/* 可补签的日子：最近 31 天里已经过去、还没签到的日期，最多列 6 天 */
const makeupDays = computed(() => {
  const days: string[] = []
  for (let back = 1; back <= 31 && days.length < 6; back++) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back)
    const iso = isoDay(date)
    if (!signin.value.days.includes(iso)) days.push(iso)
  }
  return days
})

const levelInfo = computed(() => economy.value?.level ?? null)
const price = computed(() => economy.value?.price ?? null)
/* 今日经验额度用了多少：满 100% 就是到顶了 */
const capPercent = computed(() => {
  const daily = economy.value?.daily
  if (!daily || !daily.cap) return 0
  return Math.min(100, Math.round(daily.exp / daily.cap * 100))
})

async function refresh() {
  await Promise.all([loadEconomy(), loadSignin()])
}

async function makeup(day: string) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  note.value = ''
  try {
    const saved = await makeUpSign(day)
    note.value = `补签成功：${saved.day}（消耗 ${saved.cost} 颗松果，连续 ${saved.streak} 天）`
    await loadEconomy()
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : '补签失败'
  } finally {
    busy.value = false
  }
}

function startRename() {
  renaming.value = true
  nameDraft.value = sessionName.value ?? ''
  note.value = ''
  error.value = ''
}

async function rename() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  note.value = ''
  try {
    const saved = await request<{ name: string; cost: number; pinecones: number }>('/api/economy/rename', json('POST', { name: nameDraft.value }))
    setSession(saved.name)
    patchEconomy({ pinecones: saved.pinecones })
    renaming.value = false
    note.value = `改名成功，花费 ${saved.cost} 颗松果，现在的昵称是「${saved.name}」`
    await loadEconomy()
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : '改名失败'
  } finally {
    busy.value = false
  }
}

onMounted(refresh)
</script>

<template>
  <section v-if="signedIn" class="panel growth-card" aria-labelledby="growth-title">
    <header class="growth-head">
      <div class="growth-level" :class="'lv' + (levelInfo?.level ?? 1)">
        <span>Lv{{ levelInfo?.level ?? 1 }}</span>
      </div>
      <div class="growth-title">
        <h2 id="growth-title">{{ levelInfo?.title ?? '松果新手' }}</h2>
        <p>
          {{ economy?.exp ?? 0 }} 经验
          <template v-if="levelInfo?.next"> · 距离 Lv{{ (levelInfo?.level ?? 1) + 1 }} 还差 {{ levelInfo?.toNext }} 经验</template>
          <template v-else> · 已满级</template>
        </p>
      </div>
      <div class="growth-dew" title="松果是站内货币：签到、投果、改名、补签都用它">
        <Icon name="sun" />
        <strong>{{ economy?.pinecones ?? 0 }}</strong>
        <span>松果</span>
      </div>
    </header>

    <div class="growth-bar" role="img" :aria-label="'经验进度 ' + (levelInfo?.progress ?? 0) + '%'">
      <i :style="{ width: (levelInfo?.progress ?? 0) + '%' }"></i>
      <span v-for="mark in levelMarks.slice(1)" :key="mark" class="growth-tick"></span>
    </div>
    <p class="growth-legend">
      <span v-for="(mark, index) in levelMarks" :key="mark" :class="{ done: (economy?.exp ?? 0) >= mark }">
        Lv{{ index + 1 }} · {{ mark }}
      </span>
    </p>

    <p class="growth-tips">
      <Icon name="star" /> 点赞 +2、收藏 +3；被点赞 +5、被收藏 +10；投果与被投果、每日签到同样涨经验，每天最多 {{ economy?.daily?.cap ?? 100 }} 点。
    </p>
    <p class="growth-cap" :class="{ full: (economy?.daily?.remaining ?? 1) <= 0 }">
      <Icon name="bolt" />
      <span class="growth-cap-text">今日经验 <strong>{{ economy?.daily?.exp ?? 0 }}</strong> / {{ economy?.daily?.cap ?? 100 }}</span>
      <span class="growth-cap-bar" role="img" :aria-label="'今日经验额度已用 ' + capPercent + '%'">
        <i :style="{ width: capPercent + '%' }"></i>
      </span>
      <span class="growth-cap-note">
        {{ (economy?.daily?.remaining ?? 1) > 0 ? '还能拿 ' + economy?.daily?.remaining + ' 点' : '已到今日上限，明天再来' }}
      </span>
    </p>
    <p v-if="note" class="growth-note" role="status"><Icon name="check" /> {{ note }}</p>
    <p v-if="error" class="growth-error" role="alert"><Icon name="lock" /> {{ error }}</p>

    <div class="growth-grid">
      <div class="growth-block">
        <h3><Icon name="calendar" /> 补签</h3>
        <p v-if="!makeupDays.length" class="growth-muted">本月还没有需要补签的日子。</p>
        <template v-else>
          <p class="growth-muted">每天 <strong>{{ price?.makeup ?? 30 }}</strong> 颗松果，只能补最近 31 天里的过去日期。</p>
          <div class="growth-days">
            <button v-for="day in makeupDays" :key="day" type="button" :disabled="busy" @click="makeup(day)">
              {{ Number(day.slice(5, 7)) }}/{{ Number(day.slice(8, 10)) }}
            </button>
          </div>
        </template>
      </div>

      <div class="growth-block">
        <h3><Icon name="user" /> 改名</h3>
        <p class="growth-muted">改一次昵称消耗 <strong>{{ price?.rename ?? 100 }}</strong> 颗松果。</p>
        <div v-if="renaming" class="growth-rename">
          <input v-model="nameDraft" maxlength="24" aria-label="新昵称" placeholder="新的昵称">
          <button type="button" class="primary" :disabled="busy" @click="rename"><Icon name="check" /> 确认</button>
          <button type="button" class="ghost" :disabled="busy" @click="renaming = false">取消</button>
        </div>
        <button v-else type="button" class="growth-action" @click="startRename"><Icon name="edit" /> 修改昵称</button>
      </div>

      <div class="growth-block" v-if="!economy?.examPassed">
        <h3><Icon name="sparkles" /> 怎么赚松果</h3>
        <ul class="growth-tips">
          <li>每日签到 {{ price?.signBase ?? 10 }} 颗，连续签到还有加成</li>
          <li>首次通过入站答题 +30 颗</li>
          <li>投果会消耗松果，也会涨经验</li>
        </ul>
        <a class="growth-action" href="/quiz"><Icon name="arrow" /> {{ economy?.examPassed ? '再答一次题' : '去通过入站答题' }}</a>
      </div>
    </div>
    <p v-if="!economyReady" class="growth-muted">正在读取成长数据…</p>
  </section>
</template>
