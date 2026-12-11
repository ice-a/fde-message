#!/usr/bin/env node
/**
 * 站点健康检查脚本（供 GitHub Actions 定时任务使用）。
 *
 * 读取 Gist 中的 registry.json，逐个 HEAD 请求启用了 URL 的站点条目，
 * 把 lastCheckedAt / lastStatus 写回 Gist。只更新这两个字段，
 * 不会改动其他内容；请求失败时保留上一次结果并记录状态码 0。
 *
 * 环境变量：
 *   WUJI_GIST_ID       公开 Gist ID
 *   WUJI_GIST_FILENAME 清单文件名（.json 或 .txt）
 *   WUJI_GITHUB_TOKEN  具有 Gists 读写权限的 PAT
 */

const GIST_ID = (process.env.WUJI_GIST_ID || '').trim()
const FILENAME = (process.env.WUJI_GIST_FILENAME || 'registry.json').trim()
const TOKEN = (process.env.WUJI_GITHUB_TOKEN || '').trim()
const API = 'https://api.github.com'
const TIMEOUT = 15000
const CONCURRENCY = 5

if (!/^[a-f\d]{5,64}$/i.test(GIST_ID)) {
  console.error('缺少或无效的 WUJI_GIST_ID')
  process.exit(1)
}
if (!TOKEN) {
  console.error('缺少 WUJI_GITHUB_TOKEN')
  process.exit(1)
}

function headers(extra = {}) {
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2026-03-10',
    Authorization: `Bearer ${TOKEN}`,
    'User-Agent': 'wuji-site-health',
    ...extra,
  }
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, { ...options, headers: headers(options.headers) })
  if (!response.ok) {
    throw new Error(`GitHub API ${response.status}: ${await response.text().catch(() => '')}`)
  }
  return response.json()
}

async function probe(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT)
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'wuji-site-health' },
    })
    return response.status
  } catch {
    return 0
  } finally {
    clearTimeout(timer)
  }
}

async function main() {
  const gist = await fetchJson(`${API}/gists/${GIST_ID}`)
  const file = gist.files?.[FILENAME]
  if (!file?.content) {
    console.error(`Gist 中没有 ${FILENAME}`)
    process.exit(1)
  }
  const registry = JSON.parse(file.content)
  if (registry.schemaVersion !== 1 || !Array.isArray(registry.items)) {
    console.error('registry.json 不是 schemaVersion 1 格式')
    process.exit(1)
  }

  const targets = registry.items.filter((item) => /^https?:\/\//.test(item.url || ''))
  console.log(`待检查 ${targets.length} 个站点`)

  const results = new Map()
  let index = 0
  async function worker() {
    while (index < targets.length) {
      const item = targets[index++]
      const status = await probe(item.url)
      results.set(item.id, status)
      console.log(`${status || 'FAIL'}  ${item.name}  ${item.url}`)
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))

  const now = new Date().toISOString()
  let changed = 0
  for (const item of registry.items) {
    if (!results.has(item.id)) continue
    item.lastCheckedAt = now
    item.lastStatus = results.get(item.id)
    changed += 1
  }
  registry.updatedAt = now

  if (!changed) {
    console.log('没有可检查的站点，跳过写回。')
    return
  }

  const patch = await fetch(`${API}/gists/${GIST_ID}`, {
    method: 'PATCH',
    headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      files: { [FILENAME]: { content: `${JSON.stringify(registry, null, 2)}\n` } },
    }),
  })
  if (!patch.ok) {
    console.error(`写回失败 ${patch.status}`)
    process.exit(1)
  }
  console.log(`已更新 ${changed} 个条目的检查结果。`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
