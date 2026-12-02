<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { json, request } from './request'
import { sessionName } from './session'
import { loadEconomy, economy, patchEconomy, type LevelInfo } from './economy'
import { loadSignin } from './signin'

type Paper = { size: number; pass: number; reward: { exp: number; pinecones: number }; passed: boolean; best: number
  questions: { id: number; tag: string; q: string; options: string[] }[] }
type Result = { score: number; total: number; pass: number; passed: boolean; firstTime: boolean; best: number
  wrong: { id: number; q: string; answer: number }[]
  reward: { exp: number; pinecones: number } | null
  exp: number; pinecones: number; level: LevelInfo }

const paper = ref<Paper | null>(null)
const result = ref<Result | null>(null)
const answers = ref<Record<number, number>>({})
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const signedIn = computed(() => Boolean(sessionName.value))

async function start() {
  loading.value = true
  error.value = ''
  result.value = null
  answers.value = {}
  try {
    paper.value = await request<Paper>('/api/quiz')
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : '题目加载失败'
  } finally {
    loading.value = false
  }
}

const answered = computed(() => Object.keys(answers.value).length)
const allAnswered = computed(() => Boolean(paper.value) && answered.value === paper.value!.questions.length)

function pick(id: number, choice: number) {
  if (result.value) return
  answers.value = { ...answers.value, [id]: choice }
}

/* 错题回看时取正确选项的文案 */
function optionOf(id: number, answer: number) {
  const item = paper.value?.questions.find(row => row.id === id)
  return item ? item.options[answer] ?? '' : ''
}

async function submit() {
  if (!paper.value || busy.value || !allAnswered.value) return
  busy.value = true
  error.value = ''
  try {
    const body = paper.value.questions.map(item => ({ id: item.id, choice: answers.value[item.id] ?? -1 }))
    result.value = await request<Result>('/api/quiz', json('POST', { answers: body }))
    patchEconomy({ exp: result.value.exp, pinecones: result.value.pinecones, level: result.value.level })
    /* 交卷后同步顶部徽章，避免还显示交卷前的状态 */
    if (paper.value) {
      paper.value = {
        ...paper.value,
        passed: paper.value.passed || result.value.passed,
        best: Math.max(paper.value.best, result.value.best),
      }
    }
    if (result.value.passed) void loadEconomy()
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : '提交失败，请重试'
  } finally {
    busy.value = false
  }
}

/* 登录态可能晚于组件挂载才就绪，等它出现后再抽题，避免空白页 */
watch(sessionName, name => {
  if (!name || paper.value || loading.value) return
  void loadSignin()
  void loadEconomy()
  void start()
}, { immediate: true })
</script>

<template>
  <section class="quiz-page">
    <div v-if="!signedIn" class="panel quiz-gate">
      <span class="quiz-gate-icon"><Icon name="lock" /></span>
      <h2>登录后才能参加入站答题</h2>
      <p>答对 10 道题里的 7 道，就能解锁留言、回帖与投果，顺带拿到松果奖励。</p>
      <a class="primary quiz-gate-link" href="/me"><Icon name="arrow" /> 去登录 / 注册</a>
    </div>

    <template v-else>
      <div class="panel quiz-head">
        <div>
          <h2><Icon name="sparkles" /> 入站答题</h2>
          <p>
            从 50 道题库里随机抽 {{ paper?.size ?? 10 }} 题，答对 {{ paper?.pass ?? 7 }} 题即可解锁评论留言。
            题目一半是福瑞小知识，一半是松界与常识。
          </p>
        </div>
        <div class="quiz-badges">
          <span class="quiz-badge" :class="{ ok: paper?.passed }">
            <Icon :name="paper?.passed ? 'check' : 'lock'" />
            {{ paper?.passed ? '已通过' : '未通过' }}
          </span>
          <span class="quiz-badge"><Icon name="star" /> 最高 {{ paper?.best ?? 0 }} / {{ paper?.size ?? 10 }}</span>
          <span v-if="economy" class="quiz-badge"><Icon name="sun" /> {{ economy.pinecones }} 松果</span>
        </div>
      </div>

      <p v-if="error" class="quiz-error" role="alert"><Icon name="lock" /> {{ error }}</p>

      <div v-if="result" class="panel quiz-result" :class="{ pass: result.passed }">
        <h3>
          <Icon :name="result.passed ? 'star' : 'sparkles'" />
          {{ result.passed ? '恭喜通过！' : '还差一点，再试一次吧' }}
        </h3>
        <p class="quiz-score">{{ result.score }} / {{ result.total }} 题</p>
        <p v-if="result.passed">
          现在可以留言、回帖和投果了。
          <template v-if="result.firstTime">首次通过奖励 <strong>{{ result.reward?.exp }} 经验</strong> 与 <strong>{{ result.reward?.pinecones }} 松果</strong>。</template>
        </p>
        <p v-else>答对 {{ result.pass }} 题就能通过，下面是答错的题，看完可以重新抽题。</p>
        <ul v-if="result.wrong.length" class="quiz-wrong">
          <li v-for="item in result.wrong" :key="item.id">
            <strong>{{ item.q }}</strong>
            <small>正确答案：{{ optionOf(item.id, item.answer) }}</small>
          </li>
        </ul>
        <button type="button" class="primary" :disabled="busy" @click="start"><Icon name="sparkles" /> 重新抽题</button>
      </div>

      <div v-if="loading" class="panel quiz-loading">正在抽题…</div>

      <!-- 已通过：收起整块题目，页面下方的模块自然向前靠 -->
      <div v-else-if="paper?.passed && !result" class="panel quiz-passed">
        <h3><Icon name="check" /> 入站答题已通过</h3>
        <p>最高 {{ paper.best }} / {{ paper.size }} 题，评论、留言、回帖与投果都已解锁，不用再答了。</p>
        <button type="button" class="ghost" @click="start"><Icon name="sparkles" /> 再答一次</button>
      </div>

      <form v-else-if="paper && !result" class="quiz-list" @submit.prevent="submit">
        <article v-for="(item, index) in paper.questions" :key="item.id" class="panel quiz-item">
          <header>
            <span class="quiz-no">{{ index + 1 }}</span>
            <span class="quiz-tag" :class="item.tag">{{ item.tag === 'furry' ? '福瑞' : '常识' }}</span>
            <h3>{{ item.q }}</h3>
          </header>
          <div class="quiz-options">
            <button v-for="(option, choice) in item.options" :key="choice" type="button"
                    :class="{ picked: answers[item.id] === choice }"
                    @click="pick(item.id, choice)">
              <span>{{ 'ABCD'[choice] }}</span>{{ option }}
            </button>
          </div>
        </article>
        <div class="quiz-submit">
          <p>已作答 {{ answered }} / {{ paper.questions.length }} 题</p>
          <button type="submit" class="primary" :disabled="!allAnswered || busy">
            <Icon name="check" /> {{ busy ? '判分中…' : '提交答卷' }}
          </button>
        </div>
      </form>
    </template>
  </section>
</template>
