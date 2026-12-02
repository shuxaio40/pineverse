/* 操作成功的小反馈：按钮旁边冒一句提示 + 一圈细碎光点 */
export function celebrate(target: EventTarget | null | undefined, label: string) {
  if (document.documentElement.dataset.motion === 'off') return
  const el = target instanceof HTMLElement ? target : null
  const rect = el?.getBoundingClientRect()
  const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2
  const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2

  const burst = document.createElement('div')
  burst.className = 'fb-burst'
  burst.setAttribute('aria-hidden', 'true')
  burst.style.left = x + 'px'
  burst.style.top = y + 'px'

  const check = document.createElement('i')
  check.className = 'fb-check'
  const text = document.createElement('b')
  text.textContent = label
  burst.append(check, text)

  for (let index = 0; index < 7; index++) {
    const spark = document.createElement('i')
    spark.className = 'fb-spark'
    spark.style.setProperty('--a', String(index * 51 + 12) + 'deg')
    spark.style.setProperty('--d', String(16 + (index % 3) * 9) + 'px')
    spark.style.animationDelay = (index * 12) + 'ms'
    burst.append(spark)
  }

  el?.classList.add('fb-ok')
  document.body.append(burst)
  window.setTimeout(() => el?.classList.remove('fb-ok'), 520)
  window.setTimeout(() => burst.remove(), 1250)
}
