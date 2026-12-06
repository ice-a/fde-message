import { computed, ref } from 'vue'
import { blankSiteConfig, createAccess, decryptAccess, encryptAccess, parseSiteConfig } from './access-crypto'
import type { SiteConfig } from './access-crypto'
import type { GistConnection } from './github'

const STORAGE_KEY = 'wuji.site-config.v1'
export const siteConfig = ref<SiteConfig>(blankSiteConfig())
export const deployedConfig = ref<SiteConfig>(blankSiteConfig())
export const accessReady = ref(false)
export const accessError = ref('')
export const accessStorageError = ref('')
export const adminToken = ref('')
export const isUnlocked = ref(false)
export const needsDeployment = computed(() => JSON.stringify(siteConfig.value) !== JSON.stringify(deployedConfig.value))
export const canSetUp = computed(() => accessReady.value && !accessError.value && !siteConfig.value.admin && !siteConfig.value.gistId)
let activeKey: CryptoKey | null = null
let sealedToken: string | null = null
let sessionVersion = 0

function clearLegacyToken() {
  try { sessionStorage.removeItem('wuji.session-token') } catch {}
}

function rememberConfig(config: SiteConfig) {
  siteConfig.value = config
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
    accessStorageError.value = ''
  } catch {
    accessStorageError.value = '浏览器未能保存加密配置，请下载配置备份；刷新后需重新设置。'
  }
}

export async function loadSiteAccess() {
  lockAccess()
  accessReady.value = false
  accessError.value = ''
  try {
    const response = await fetch(new URL('./site-config.json', document.baseURI), {
      credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw new Error(`无法加载站点配置（${response.status}），请检查部署是否包含 site-config.json。`)
    const source = await response.text()
    if (source.length > 32768) throw new Error('站点配置过大。')
    const deployed = parseSiteConfig(JSON.parse(source))
    deployedConfig.value = deployed
    let chosen = deployed
    if (!deployed.admin && !deployed.gistId) {
      let saved: string | null = null
      try { saved = localStorage.getItem(STORAGE_KEY) } catch {}
      if (saved) chosen = parseSiteConfig(JSON.parse(saved))
    }
    siteConfig.value = chosen
    accessReady.value = true
  } catch (cause) {
    accessError.value = cause instanceof Error ? cause.message : '站点配置加载失败，请重试。'
  }
}

export async function setUpAccess(password: string) {
  if (!canSetUp.value) throw new Error('当前站点不允许初始化管理员，请使用已有密码登录。')
  const version = sessionVersion
  const result = await createAccess(password, siteConfig.value)
  if (version !== sessionVersion) throw new Error('登录已取消，请重试。')
  rememberConfig(result.config)
  activeKey = result.key
  sealedToken = ''
  adminToken.value = ''
  isUnlocked.value = true
}

export async function unlockAccess(password: string) {
  if (!accessReady.value || accessError.value) throw new Error('请先加载有效的站点配置。')
  const version = sessionVersion
  const result = await decryptAccess(password, siteConfig.value)
  if (version !== sessionVersion) throw new Error('登录已取消，请重试。')
  activeKey = result.key
  sealedToken = result.token
  adminToken.value = result.token
  isUnlocked.value = true
}

export async function updateAdminAccess(connection: GistConnection | null, token: string) {
  const key = activeKey
  const salt = siteConfig.value.admin?.salt
  const version = sessionVersion
  if (!isUnlocked.value || !key || !salt) throw new Error('请先使用管理密码解锁。')
  const config = { ...siteConfig.value }
  if (connection) {
    config.gistId = connection.id
    config.filename = connection.filename
  }
  if (config.gistId === siteConfig.value.gistId && config.filename === siteConfig.value.filename && token.trim() === sealedToken) return
  const sealed = await encryptAccess(config, token, key, salt)
  if (version !== sessionVersion) throw new Error('后台已锁定，请重新登录。')
  rememberConfig(sealed)
  sealedToken = token.trim()
}

export function lockAccess() {
  sessionVersion += 1
  activeKey = null
  sealedToken = null
  adminToken.value = ''
  isUnlocked.value = false
  clearLegacyToken()
}
