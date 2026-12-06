import { isGistFilename } from './gist-file.ts'

export const KEY_ITERATIONS = 600000
const ALGORITHM = 'PBKDF2-SHA256/AES-256-GCM'
const encoder = new TextEncoder()

export interface EncryptedAccess {
  algorithm: typeof ALGORITHM
  iterations: number
  salt: string
  iv: string
  ciphertext: string
}

export interface SiteConfig {
  version: 1
  gistId: string
  filename: string
  admin: EncryptedAccess | null
}

export function blankSiteConfig(): SiteConfig {
  return { version: 1, gistId: '', filename: 'registry.json', admin: null }
}

export function serializeSiteEnvironment(input: SiteConfig): string {
  const config = parseSiteConfig(input)
  if (!config.admin) throw new Error('请先设置管理密码，再导出环境变量配置。')
  const encoded = base64(encoder.encode(JSON.stringify(config)))
  const filename = /^[\w.-]+$/.test(config.filename) ? config.filename : ''
  return [
    `WUJI_GIST_ID=${config.gistId}`,
    `WUJI_GIST_FILENAME=${filename}`,
    'WUJI_ADMIN_PASSWORD=',
    'WUJI_GITHUB_TOKEN=',
    `WUJI_ADMIN_CONFIG=${encoded}`,
    '',
  ].join('\n')
}

function base64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
}

function bytes(value: unknown, minimum: number, maximum: number): Uint8Array<ArrayBuffer> {
  if (typeof value !== 'string' || value.length > maximum * 2 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error('加密配置格式无效。')
  const decoded = Uint8Array.from(atob(value), character => character.charCodeAt(0))
  if (decoded.length < minimum || decoded.length > maximum) throw new Error('加密配置长度无效。')
  return decoded
}

export function parseSiteConfig(input: unknown): SiteConfig {
  if (!input || typeof input !== 'object') throw new Error('站点配置无效。')
  const config = input as Record<string, unknown>
  if (config.version !== 1 || typeof config.gistId !== 'string' || (config.gistId && !/^[a-f\d]{5,64}$/i.test(config.gistId))) throw new Error('站点配置的版本或 Gist ID 无效。')
  if (!isGistFilename(config.filename)) throw new Error('站点配置的文件名无效。')
  let admin: EncryptedAccess | null = null
  if (config.admin !== null) {
    if (!config.admin || typeof config.admin !== 'object') throw new Error('后台加密配置缺失。')
    const value = config.admin as Record<string, unknown>
    if (value.algorithm !== ALGORITHM || value.iterations !== KEY_ITERATIONS) throw new Error('不支持此后台加密配置。')
    bytes(value.salt, 16, 16)
    bytes(value.iv, 12, 12)
    bytes(value.ciphertext, 16, 8192)
    admin = { algorithm: ALGORITHM, iterations: KEY_ITERATIONS, salt: value.salt as string, iv: value.iv as string, ciphertext: value.ciphertext as string }
  }
  return { version: 1, gistId: config.gistId.toLowerCase(), filename: config.filename, admin }
}

function requireCrypto() {
  if (!globalThis.crypto?.subtle) throw new Error('密码解锁需要 HTTPS 或 localhost，以及支持 Web Crypto 的浏览器。')
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  requireCrypto()
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: KEY_ITERATIONS }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

function additionalData(config: Pick<SiteConfig, 'gistId' | 'filename'>) {
  return encoder.encode(JSON.stringify(['wuji-admin-v1', config.gistId, config.filename]))
}

export async function encryptAccess(config: SiteConfig, token: string, key: CryptoKey, salt: string): Promise<SiteConfig> {
  requireCrypto()
  if (token.length > 4096) throw new Error('Token 长度无效。')
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const payload = encoder.encode(JSON.stringify({ purpose: 'wuji-admin-v1', token: token.trim() }))
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: additionalData(config), tagLength: 128 }, key, payload)
  return parseSiteConfig({ ...config, admin: { algorithm: ALGORITHM, iterations: KEY_ITERATIONS, salt, iv: base64(iv), ciphertext: base64(new Uint8Array(ciphertext)) } })
}

export async function createAccess(password: string, config = blankSiteConfig(), token = '') {
  if (password.length < 12 || password.length > 256 || !password.trim()) throw new Error('管理密码须为 12–256 个字符，建议使用独立的长密码。')
  requireCrypto()
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await deriveKey(password, salt)
  return { key, config: await encryptAccess(config, token, key, base64(salt)) }
}

export async function decryptAccess(password: string, input: SiteConfig) {
  const config = parseSiteConfig(input)
  if (!config.admin) throw new Error('管理员尚未配置密码。')
  if (!password || password.length > 256) throw new Error('密码错误，请重试。')
  requireCrypto()
  const key = await deriveKey(password, bytes(config.admin.salt, 16, 16))
  try {
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(config.admin.iv, 12, 12), additionalData: additionalData(config), tagLength: 128 }, key, bytes(config.admin.ciphertext, 16, 8192))
    const payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plaintext))
    if (payload.purpose !== 'wuji-admin-v1' || typeof payload.token !== 'string' || payload.token.length > 4096) throw new Error()
    return { key, token: payload.token as string }
  } catch { throw new Error('密码错误或加密配置已损坏，请重试。') }
}
