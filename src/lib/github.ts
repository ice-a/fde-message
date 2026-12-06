import { MAX_FILE_BYTES, parseRegistry } from './model'
import type { Registry } from './model'
import { isGistFilename } from './gist-file'

export interface GistConnection {
  id: string
  filename: string
  owner: string
  baseline: string
  syncedAt: string
}

interface GistFile {
  content?: string
  raw_url: string
  size: number
  truncated?: boolean
}

interface GistResponse {
  id: string
  public: boolean
  owner: { login: string }
  files: Record<string, GistFile>
}

export interface LoadedGist {
  connection: GistConnection
  registry: Registry
}

export class GistConflict extends Error {
  constructor() {
    super('Gist 已在其他地方更新。请先拉取远端内容，或确认用当前草稿覆盖。')
  }
}

export function parseGistId(input: string): string {
  const value = input.trim()
  if (/^[a-f\d]{5,64}$/i.test(value)) return value.toLowerCase()
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password)
      throw new Error()
    const segments = url.pathname.split('/').filter(Boolean)
    let id: string | undefined
    if (url.hostname === 'gist.github.com')
      id = segments.length === 1 ? segments[0] : segments[1]
    if (url.hostname === 'gist.githubusercontent.com') id = segments[1]
    if (url.hostname === 'api.github.com' && segments[0] === 'gists')
      id = segments[1]
    if (id && /^[a-f\d]{5,64}$/i.test(id)) return id.toLowerCase()
  } catch {}
  throw new Error(
    '请输入有效的 Gist ID 或 https://gist.github.com/用户名/ID 地址。',
  )
}

export function validateFilename(input: string): string {
  const value = input.trim()
  if (!isGistFilename(value))
    throw new Error('文件名须以 .json 或 .txt 结尾，且不能包含路径或特殊控制字符。')
  return value
}

async function request(
  path: string,
  token: string,
  method = 'GET',
  body?: unknown,
): Promise<GistResponse> {
  let response: Response
  try {
    response = await fetch(`https://api.github.com/gists${path}`, {
      method,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2026-03-10',
        ...(token.trim() ? { Authorization: `Bearer ${token.trim()}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new Error('暂时无法连接 GitHub，请检查网络后重试。本地草稿已保留。')
  }
  if (!response.ok) {
    if (response.status === 401)
      throw new Error('GitHub Token 无效或已过期，请重新填写。')
    if (
      response.status === 403 &&
      response.headers.get('x-ratelimit-remaining') === '0'
    )
      throw new Error(
        'GitHub API 请求次数已用完，请稍后再试，或填写 Token 提高额度。',
      )
    if (response.status === 403)
      throw new Error(
        '没有操作权限，请确认 Token 拥有 Gists 读写权限，且 Gist 属于你。',
      )
    if (response.status === 404)
      throw new Error('未找到 Gist，请检查地址、文件名和账号权限。')
    if (response.status === 422)
      throw new Error(
        'GitHub 未接受这次操作，请检查文件名、Token 权限或稍后重试。',
      )
    throw new Error(`GitHub 返回错误 ${response.status}，请稍后重试。`)
  }
  return response.json() as Promise<GistResponse>
}

export async function loadGist(
  input: string,
  filenameInput: string,
  token = '',
): Promise<LoadedGist> {
  const id = parseGistId(input)
  const filename = validateFilename(filenameInput)
  const gist = await request(`/${id}`, token)
  if (gist.public !== true)
    throw new Error('请使用公开 Gist，这样其他项目才能免登录读取。')
  const file = Object.prototype.hasOwnProperty.call(gist.files, filename)
    ? gist.files[filename]
    : undefined
  if (!file)
    throw new Error(
      `Gist 中没有 ${filename}。请确认文件名，或先创建一份新的公开清单。`,
    )
  if (file.size > MAX_FILE_BYTES)
    throw new Error('远端 JSON 超过 1 MB，请拆分清单后重试。')
  let content = file.content
  if (file.truncated || typeof content !== 'string') {
    const rawUrl = new URL(file.raw_url)
    if (
      rawUrl.protocol !== 'https:' ||
      rawUrl.hostname !== 'gist.githubusercontent.com' ||
      rawUrl.username ||
      rawUrl.password
    )
      throw new Error('GitHub 返回了不可信的原始文件地址。')
    let response: Response
    try {
      response = await fetch(rawUrl, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: AbortSignal.timeout(20000),
      })
    } catch {
      throw new Error('读取完整 JSON 失败，请检查网络后重试。')
    }
    if (!response.ok)
      throw new Error(`读取原始文件失败（${response.status}）。`)
    content = await response.text()
  }
  return {
    registry: parseRegistry(content),
    connection: {
      id,
      filename,
      owner: gist.owner.login,
      baseline: content,
      syncedAt: new Date().toISOString(),
    },
  }
}

export async function createGist(
  filenameInput: string,
  content: string,
  token: string,
): Promise<GistConnection> {
  if (!token.trim()) throw new Error('创建 Gist 需要 GitHub Token。')
  const filename = validateFilename(filenameInput)
  const registry = parseRegistry(content)
  const gist = await request('', token, 'POST', {
    public: true,
    description: `${registry.title} · 物记公开清单`,
    files: { [filename]: { content } },
  })
  return {
    id: gist.id,
    filename,
    owner: gist.owner.login,
    baseline: content,
    syncedAt: new Date().toISOString(),
  }
}

export async function publishGist(
  connection: GistConnection,
  content: string,
  token: string,
  force = false,
): Promise<GistConnection> {
  if (!token.trim()) throw new Error('发布修改需要 GitHub Token。')
  parseRegistry(content)
  const remote = await loadGist(connection.id, connection.filename, token)
  if (!force && remote.connection.baseline !== connection.baseline)
    throw new GistConflict()
  await request(`/${connection.id}`, token, 'PATCH', {
    files: { [connection.filename]: { content } },
  })
  return {
    ...connection,
    baseline: content,
    syncedAt: new Date().toISOString(),
  }
}

export function gistUrls(connection: GistConnection) {
  return {
    gist: `https://gist.github.com/${encodeURIComponent(connection.owner)}/${connection.id}`,
    api: `https://api.github.com/gists/${connection.id}`,
    raw: `https://gist.githubusercontent.com/${encodeURIComponent(connection.owner)}/${connection.id}/raw/${encodeURIComponent(connection.filename)}`,
  }
}
