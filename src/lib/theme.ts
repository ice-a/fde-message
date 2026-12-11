import { ref, watch } from 'vue'

export type ThemeChoice = 'auto' | 'light' | 'dark'

const STORAGE_KEY = 'wuji.theme'
const QUERY_KEY = 'theme'

function readStored(): ThemeChoice {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved
  } catch {}
  return 'auto'
}

export const themeChoice = ref<ThemeChoice>(readStored())
export const systemDark = ref(
  typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches,
)

if (typeof matchMedia === 'function') {
  const query = matchMedia('(prefers-color-scheme: dark)')
  query.addEventListener?.('change', (event) => {
    systemDark.value = event.matches
  })
}

export const isDark = ref(computeDark())

function computeDark(): boolean {
  if (themeChoice.value === 'dark') return true
  if (themeChoice.value === 'light') return false
  return systemDark.value
}

function apply(value: boolean) {
  isDark.value = value
  document.documentElement.dataset.theme = value ? 'dark' : 'light'
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', value ? '#000000' : '#f5f5f7')
}

watch(systemDark, () => {
  if (themeChoice.value === 'auto') apply(computeDark())
})

watch(themeChoice, () => {
  apply(computeDark())
  try {
    if (themeChoice.value === 'auto') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, themeChoice.value)
  } catch {}
})

export function initTheme() {
  // URL ?theme=light|dark|auto 优先，便于分享固定主题的链接。
  const requested = new URLSearchParams(location.search).get(QUERY_KEY)
  if (requested === 'light' || requested === 'dark' || requested === 'auto') {
    themeChoice.value = requested
  }
  apply(computeDark())
}

export function setTheme(choice: ThemeChoice) {
  themeChoice.value = choice
}
