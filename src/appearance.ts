/* 外观设置：全部存在本机 localStorage，只有自己看得到，不会同步到服务器 */
export type Palette = {
  key: string; label: string; hint: string
  light: string; dark: string
  softLight: string; softDark: string
  tint1: string; tint2: string
}

export const palettes: Palette[] = [
  { key: 'pine', label: '松林绿', hint: '默认的松界配色，安静耐看', light: '#27543b', dark: '#bce28c', softLight: '#e2efd2', softDark: '#25402e', tint1: '#a9d6b4', tint2: '#cfe6b8' },
  { key: 'ocean', label: '雾海蓝', hint: '偏冷的蓝绿，适合长时间阅读', light: '#1f4d6b', dark: '#9ed4ee', softLight: '#dbeaf4', softDark: '#1d3a4c', tint1: '#9cc9e4', tint2: '#c3dced' },
  { key: 'sakura', label: '樱花粉', hint: '柔和的粉紫，卡片会很温柔', light: '#8a3b5c', dark: '#f4b8cd', softLight: '#f8e0ea', softDark: '#4a2436', tint1: '#f0bccd', tint2: '#e6c9e8' },
  { key: 'amber', label: '暮光橙', hint: '暖色调，像傍晚的灯', light: '#8a4b1f', dark: '#f3c78a', softLight: '#f9e7d3', softDark: '#4a2f1d', tint1: '#efc79c', tint2: '#f2ddb4' },
  { key: 'violet', label: '夜色紫', hint: '夜色里的紫，深色模式最好看', light: '#4b3a8a', dark: '#c9b6f7', softLight: '#e6dff7', softDark: '#2f2750', tint1: '#bcb0e8', tint2: '#dcc8f0' },
  { key: 'ink', label: '墨蓝灰', hint: '低饱和的灰蓝，最克制', light: '#24303f', dark: '#a9c6e8', softLight: '#dfe6ef', softDark: '#222c38', tint1: '#a8bccf', tint2: '#c6d2de' },
  { key: 'ember', label: '赤霞红', hint: '暖红点缀，不刺眼', light: '#8c3b2a', dark: '#f0a58c', softLight: '#f7e0d8', softDark: '#4a2620', tint1: '#e8a894', tint2: '#f0c6b2' },
]

export const backgrounds = [
  { key: 'texture', label: '松林晨雾', hint: '大面积柔和绿雾纹理' },
  { key: 'bloom', label: '花雾', hint: '粉紫渐层的柔光' },
  { key: 'dune', label: '沙丘暖光', hint: '暖橘与沙色过渡' },
  { key: 'aurora', label: '极光夜', hint: '蓝紫冷光，深色模式更佳' },
  { key: 'paper', label: '素纸', hint: '几乎无色的纸面细纹' },
  { key: 'custom', label: '自定义图片', hint: '上传一张本机图片作为背景' },
]

const root = document.documentElement
const read = (key: string, fallback: string) => localStorage.getItem(key) || fallback

export function currentPalette() {
  return read('pine-palette', 'pine')
}
export function currentBackground() {
  return read('pine-bg', 'texture')
}

export function applyAppearance() {
  const paletteKey = currentPalette()
  const palette = palettes.find(item => item.key === paletteKey) ?? palettes[0]
  root.dataset.palette = palette.key
  root.style.setProperty('--accent', `light-dark(${palette.light}, ${palette.dark})`)
  root.style.setProperty('--accent-soft', `light-dark(${palette.softLight}, ${palette.softDark})`)
  root.style.setProperty('--bg-tint-1', palette.tint1)
  root.style.setProperty('--bg-tint-2', palette.tint2)
  root.dataset.bg = read('pine-bg', 'texture')
  root.dataset.hover = read('pine-hover', 'on')
  root.dataset.glass = read('pine-glass', 'on')
  root.style.setProperty('--glass-blur', read('pine-glass-blur', '18') + 'px')
  root.dataset.weather = normalizeWeather(localStorage.getItem('pine-campus-weather') ?? '晴')
  const custom = localStorage.getItem('pine-bg-custom')
  if (custom) root.style.setProperty('--custom-bg', `url("${custom}")`)
  else root.style.removeProperty('--custom-bg')
}

/* 天气只保留「晴」和「雨」：其他旧值一律归到晴，避免残留粒子 */
export function normalizeWeather(value: string) {
  return value === '雨' ? '雨' : '晴'
}

export function setPalette(key: string) {
  localStorage.setItem('pine-palette', key)
  applyAppearance()
}
export function setBackground(key: string) {
  localStorage.setItem('pine-bg', key)
  applyAppearance()
}
export function setHover(on: boolean) {
  localStorage.setItem('pine-hover', on ? 'on' : 'off')
  applyAppearance()
}
export function setGlass(on: boolean) {
  localStorage.setItem('pine-glass', on ? 'on' : 'off')
  applyAppearance()
}
export function setGlassBlur(value: number) {
  localStorage.setItem('pine-glass-blur', String(Math.round(value)))
  applyAppearance()
}
export function hasCustomBackground() {
  return Boolean(localStorage.getItem('pine-bg-custom'))
}

/* 上传的图片先缩到 1600px 再转 dataURL，避免把 localStorage 撑满 */
export async function saveCustomBackground(file: File) {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('图片读取失败'))
    reader.readAsDataURL(file)
  })
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image()
    element.onload = () => resolve(element)
    element.onerror = () => reject(new Error('图片解析失败'))
    element.src = dataUrl
  })
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('浏览器不支持画布')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const compressed = canvas.toDataURL('image/jpeg', .82)
  try {
    localStorage.setItem('pine-bg-custom', compressed)
  } catch {
    throw new Error('图片太大，换一张小一点的吧')
  }
  localStorage.setItem('pine-bg', 'custom')
  applyAppearance()
  return compressed
}
export function clearCustomBackground() {
  localStorage.removeItem('pine-bg-custom')
  if (currentBackground() === 'custom') localStorage.setItem('pine-bg', 'texture')
  applyAppearance()
}

applyAppearance()
window.addEventListener('storage', event => {
  if (event.key?.startsWith('pine-') && event.key !== 'pine-campus-weather') applyAppearance()
})
