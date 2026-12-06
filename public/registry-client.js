const DAY = 86400000

function localDate(now) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false
  const date = new Date(`${value}T00:00:00Z`)
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  )
}

export async function fetchRegistry(rawUrl, { signal } = {}) {
  const url = new URL(rawUrl)
  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'gist.githubusercontent.com' ||
    url.username ||
    url.password
  ) {
    throw new Error('请使用 Gist 的 HTTPS Raw 地址。')
  }
  const response = await fetch(url, {
    signal: signal || AbortSignal.timeout(15000),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-cache',
  })
  if (!response.ok) throw new Error(`读取公开清单失败（${response.status}）。`)
  const data = await response.json()
  if (!data || data.schemaVersion !== 1 || !Array.isArray(data.items)) {
    throw new Error('清单格式无效或 schemaVersion 不受支持。')
  }
  if (
    data.items.some(
      (item) =>
        !item ||
        typeof item.id !== 'string' ||
        typeof item.name !== 'string' ||
        !['site', 'subscription', 'device', 'bank'].includes(item.category),
    )
  ) {
    throw new Error('清单包含无效条目。')
  }
  return data
}

export function getActiveSites(registry) {
  return registry.items.filter((item) => {
    if (item.category !== 'site' || item.status !== 'active') return false
    try {
      const url = new URL(item.url)
      return (
        ['https:', 'http:'].includes(url.protocol) &&
        !url.username &&
        !url.password
      )
    } catch {
      return false
    }
  })
}

export function getDueItems(registry, { now = new Date(), days } = {}) {
  if (!Number.isFinite(now.getTime())) throw new Error('now 必须为有效日期。')
  if (days !== undefined && (!Number.isInteger(days) || days < 0))
    throw new Error('days 必须为非负整数。')
  const start = Date.parse(`${localDate(now)}T00:00:00Z`)
  return registry.items
    .flatMap((item) => {
      if (item.status !== 'active' || !validDate(item.expiresOn)) return []
      const daysLeft = Math.round(
        (Date.parse(`${item.expiresOn}T00:00:00Z`) - start) / DAY,
      )
      const reminderDays =
        Number.isInteger(item.reminderDays) && item.reminderDays >= 0
          ? item.reminderDays
          : 7
      return daysLeft <= (days ?? reminderDays)
        ? [{ ...item, daysLeft, overdue: daysLeft < 0 }]
        : []
    })
    .sort((first, second) => first.daysLeft - second.daysLeft)
}
