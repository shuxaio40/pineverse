<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { json, request } from './request'
import Icon from './Icon.vue'

const emit = defineEmits<{ (e: 'done', name: string): void; (e: 'close'): void }>()
const channel = ref<'qq' | 'wechat'>('qq')
const email = ref('')
const emailCode = ref('')
const phone = ref('')
const phoneCode = ref('')
const name = ref('')
const password = ref('')
const ticket = ref('')
const scanned = ref(false)
const emailDevCode = ref('')
const phoneDevCode = ref('')
const busy = ref(false)
const status = ref('')
const countdown = ref(0)
let timer: ReturnType<typeof setInterval> | undefined

function startCountdown() {
  countdown.value = 60
  if (timer) clearInterval(timer)
  timer = setInterval(() => {
    if (countdown.value > 0) countdown.value--
    else if (timer) { clearInterval(timer); timer = undefined }
  }, 1000)
}
onUnmounted(() => { if (timer) clearInterval(timer) })

function resetCodes() {
  email.value = phone.value = emailCode.value = phoneCode.value = ''
  emailDevCode.value = phoneDevCode.value = ''
  scanned.value = false
  ticket.value = ''
  status.value = ''
  countdown.value = 0
  if (timer) { clearInterval(timer); timer = undefined }
}

async function switchChannel(next: 'qq' | 'wechat') {
  if (busy.value || next === channel.value) return
  channel.value = next
  resetCodes()
  if (next === 'wechat') await newTicket()
}

/* 本地模拟二维码：用票据生成稳定的方阵图案，扫码确认由按钮完成 */
const qrSize = 25
const qrCells = computed(() => {
  const seed = ticket.value || 'pineverse'
  let h = 2166136261
  for (const char of seed) { h ^= char.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0 }
  const cells: { x: number; y: number }[] = []
  for (let y = 0; y < qrSize; y++) {
    for (let x = 0; x < qrSize; x++) {
      const finder = (x < 8 && y < 8) || (x >= qrSize - 8 && y < 8) || (x < 8 && y >= qrSize - 8)
      if (finder) {
        const ox = x < 8 ? x : x - (qrSize - 8)
        const oy = y < 8 ? y : y - (qrSize - 8)
        const on = ox === 0 || ox === 7 || oy === 0 || oy === 7 || (ox >= 2 && ox <= 5 && oy >= 2 && oy <= 5)
        if (on) cells.push({ x, y })
      } else {
        h = (Math.imul(h, 1103515245) + 12345) >>> 0
        if ((h >>> 16) % 100 < 46) cells.push({ x, y })
      }
    }
  }
  return cells
})

async function newTicket() {
  try {
    const result = await request<{ ticket: string }>('/api/visitor/wechat/ticket', json('POST', {}))
    ticket.value = result.ticket
    scanned.value = false
    status.value = '本地模拟扫码：点「我已扫码授权」继续，二维码 5 分钟内有效。'
  } catch (error) { status.value = (error as Error).message }
}
async function confirmScan() {
  try {
    await request('/api/visitor/wechat/confirm', json('POST', { ticket: ticket.value }))
    scanned.value = true
    status.value = '微信授权成功，接着绑定手机号。'
  } catch (error) { status.value = (error as Error).message }
}
async function sendCode(kind: 'email' | 'phone') {
  const target = (kind === 'email' ? email.value : phone.value).trim()
  try {
    const result = await request<{ devCode: string }>('/api/visitor/verify/send', json('POST', { channel: kind, target }))
    if (kind === 'email') emailDevCode.value = result.devCode
    else phoneDevCode.value = result.devCode
    status.value = '本地模拟验证码：' + result.devCode + '（5 分钟内有效）'
    startCountdown()
  } catch (error) { status.value = (error as Error).message }
}
function submit() {
  if (busy.value) return
  busy.value = true
  status.value = ''
  const body = {
    name: name.value.trim(), password: password.value,
    channel: channel.value, phone: phone.value.trim(), phoneCode: phoneCode.value.trim(),
    ...(channel.value === 'qq'
      ? { email: email.value.trim(), emailCode: emailCode.value.trim() }
      : { wechatTicket: ticket.value }),
  }
  void request<{ name: string }>('/api/visitor/register', json('POST', body))
    .then(saved => emit('done', saved.name))
    .catch(error => { status.value = (error as Error).message })
    .finally(() => { busy.value = false })
}
</script>
<template>
  <div class="register-flow">
    <div class="reg-head">
      <h3><Icon name="shield" /> 注册松界账号</h3>
      <button type="button" class="icon-btn" :disabled="busy" @click="emit('close')"><Icon name="back" /> 返回登录</button>
    </div>
    <p class="reg-note"><Icon name="lock" /> 注册必须绑定 QQ 邮箱或微信扫码，两种方式都要再绑手机号。</p>
    <div class="reg-tabs" role="tablist" aria-label="注册方式">
      <button type="button" role="tab" :aria-selected="channel === 'qq'" :class="{ on: channel === 'qq' }" :disabled="busy" @click="switchChannel('qq')">
        <Icon name="mail" /> QQ 邮箱注册
      </button>
      <button type="button" role="tab" :aria-selected="channel === 'wechat'" :class="{ on: channel === 'wechat' }" :disabled="busy" @click="switchChannel('wechat')">
        <Icon name="chat" /> 微信扫码注册
      </button>
    </div>
    <form class="editor reg-form" @submit.prevent="submit">
      <fieldset :disabled="busy">
        <template v-if="channel === 'qq'">
          <h4>第一步 · 绑定 QQ 邮箱</h4>
          <label>QQ 邮箱
            <span class="reg-code-row">
              <input v-model.trim="email" type="email" required maxlength="120" placeholder="123456789@qq.com">
              <button type="button" :disabled="countdown > 0" @click="sendCode('email')">{{ countdown > 0 ? countdown + ' 秒后重发' : '获取验证码' }}</button>
            </span>
          </label>
          <label>邮箱验证码<input v-model.trim="emailCode" required maxlength="6" inputmode="numeric" pattern="\d{6}" placeholder="6 位数字"></label>
          <p v-if="emailDevCode" class="reg-dev"><Icon name="star" /> 本地模拟邮箱验证码：<strong>{{ emailDevCode }}</strong></p>
        </template>
        <template v-else>
          <h4>第一步 · 微信扫码授权</h4>
          <div class="wechat-qr-box">
            <svg class="wechat-qr" viewBox="-1 -1 27 27" role="img" aria-label="微信扫码二维码">
              <rect :x="-1" :y="-1" width="27" height="27" fill="#ffffff" />
              <rect v-for="cell in qrCells" :key="cell.x + '-' + cell.y" :x="cell.x" :y="cell.y" width="1" height="1" fill="#2f3a2f" />
            </svg>
            <div class="wechat-qr-actions">
              <p>{{ scanned ? '已授权，继续绑定手机号' : '扫码后点下方按钮确认授权' }}</p>
              <button v-if="!scanned" type="button" @click="confirmScan"><Icon name="arrow" /> 我已扫码授权</button>
              <button v-else type="button" @click="newTicket"><Icon name="back" /> 重新扫码</button>
            </div>
          </div>
        </template>

        <h4>第二步 · 绑定手机号</h4>
        <label>手机号
          <span class="reg-code-row">
            <input v-model.trim="phone" required maxlength="11" inputmode="numeric" pattern="1[3-9]\d{9}" placeholder="11 位手机号">
            <button type="button" :disabled="countdown > 0" @click="sendCode('phone')">{{ countdown > 0 ? countdown + ' 秒后重发' : '获取验证码' }}</button>
          </span>
        </label>
        <label>短信验证码<input v-model.trim="phoneCode" required maxlength="6" inputmode="numeric" pattern="\d{6}" placeholder="6 位数字"></label>
        <p v-if="phoneDevCode" class="reg-dev"><Icon name="star" /> 本地模拟短信验证码：<strong>{{ phoneDevCode }}</strong></p>

        <h4>第三步 · 设置账号</h4>
        <label>访客昵称<input v-model.trim="name" required minlength="2" maxlength="24" autocomplete="nickname" placeholder="2–24 个字符"></label>
        <label>访客密码<input v-model="password" type="password" required minlength="12" maxlength="128" autocomplete="new-password" placeholder="至少 12 位"></label>
        <button class="primary" :disabled="busy"><Icon name="arrow" /> 完成注册并登录</button>
      </fieldset>
    </form>
    <p v-if="status" role="status" class="reg-status">{{ status }}</p>
  </div>
</template>
