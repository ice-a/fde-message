import type { Plugin } from 'vite'
import { blankSiteConfig, createAccess, parseSiteConfig } from '../src/lib/access-crypto.ts'
import type { SiteConfig } from '../src/lib/access-crypto.ts'

type Environment = Record<string, string | undefined>

function encryptedConfig(source: string): SiteConfig {
  try {
    if (source.length > 32768 || !/^[A-Za-z0-9+/]+={0,2}$/.test(source)) throw new Error()
    const bytes = Uint8Array.from(atob(source), character => character.charCodeAt(0))
    const config = parseSiteConfig(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
    if (!config.admin) throw new Error()
    return config
  } catch {
    throw new Error('WUJI_ADMIN_CONFIG 无效，请从后台重新导出环境变量配置。')
  }
}

export async function resolveSiteEnvironment(environment: Environment): Promise<SiteConfig> {
  const gistId = (environment.WUJI_GIST_ID ?? '').trim().toLowerCase()
  const password = environment.WUJI_ADMIN_PASSWORD ?? ''
  const token = (environment.WUJI_GITHUB_TOKEN ?? '').trim()
  const sealed = (environment.WUJI_ADMIN_CONFIG ?? '').trim()
  if (sealed && (password || token)) throw new Error('WUJI_ADMIN_CONFIG 与 WUJI_ADMIN_PASSWORD、WUJI_GITHUB_TOKEN 不能同时设置，请选择一种配置方式。')
  if (token && !password) throw new Error('设置 WUJI_GITHUB_TOKEN 时必须同时设置 WUJI_ADMIN_PASSWORD，以加密发布凭据。')
  const saved = sealed ? encryptedConfig(sealed) : null
  const filename = (environment.WUJI_GIST_FILENAME ?? '').trim() || saved?.filename || 'registry.json'
  let config: SiteConfig
  try {
    config = parseSiteConfig({ ...blankSiteConfig(), gistId, filename })
  } catch {
    throw new Error('WUJI_GIST_ID 或 WUJI_GIST_FILENAME 无效。请填写 5–64 位十六进制 Gist ID，以及不含路径的 .json 或 .txt 文件名。')
  }
  if (saved) {
    if (saved.gistId !== config.gistId || saved.filename !== config.filename) throw new Error('WUJI_ADMIN_CONFIG 绑定的 Gist 或文件名与环境变量不一致。请重新导出配置，或改用管理密码和 Token 生成新配置。')
    return { ...config, admin: saved.admin }
  }
  return password ? (await createAccess(password, config, token)).config : config
}

export async function siteConfigPlugin(environment: Environment): Promise<Plugin> {
  const config = await resolveSiteEnvironment(environment)
  const source = JSON.stringify(config, null, 2) + '\n'
  return {
    name: 'wuji-site-environment',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== '/site-config.json') return next()
        response.setHeader('Cache-Control', 'no-store')
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          response.statusCode = 405
          response.setHeader('Allow', 'GET, HEAD')
          response.end()
          return
        }
        response.setHeader('Content-Type', 'application/json; charset=utf-8')
        response.end(request.method === 'HEAD' ? undefined : source)
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'site-config.json', source })
    },
  }
}
