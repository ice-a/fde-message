export const categories = ['site', 'subscription', 'device', 'bank'] as const
export const statuses = ['active', 'paused', 'archived'] as const
export const billingCycles = ['monthly', 'quarterly', 'yearly', 'once'] as const
export const currencies = ['CNY', 'USD', 'HKD', 'EUR', 'GBP', 'JPY'] as const
export const MAX_FILE_BYTES = 1024 * 1024

export type Category = (typeof categories)[number]
export type EntryStatus = (typeof statuses)[number]
export type BillingCycle = (typeof billingCycles)[number]
export type Currency = (typeof currencies)[number]

export interface Entry {
  id: string
  category: Category
  name: string
  provider: string
  description: string
  url: string
  status: EntryStatus
  tags: string[]
  expiresOn: string
  reminderDays: number
  cost: number | null
  currency: Currency
  billingCycle: BillingCycle
  autoRenew: boolean
  model: string
  acquiredOn: string
  createdAt: string
  updatedAt: string
}

export interface Registry {
  schemaVersion: 1
  title: string
  updatedAt: string
  items: Entry[]
}

export const categoryLabels: Record<Category, string> = {
  site: '站点',
  subscription: '订阅服务',
  device: '设备',
  bank: '银行卡',
}
export const statusLabels: Record<EntryStatus, string> = {
  active: '使用中',
  paused: '已停用',
  archived: '已归档',
}
export const cycleLabels: Record<BillingCycle, string> = {
  monthly: '月',
  quarterly: '季',
  yearly: '年',
  once: '次',
}

export function todayString(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function isValidDate(value: string): boolean {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < '1900-01-01' ||
    value > '9999-12-31'
  )
    return false
  const date = new Date(`${value}T00:00:00Z`)
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  )
}

export function daysUntil(value: string, today = todayString()): number {
  return Math.round(
    (Date.parse(`${value}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86400000,
  )
}

export function addDays(value: string, count: number): string {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

export function nextRenewalDate(entry: Entry, today = todayString()): string {
  if (!entry.expiresOn || entry.billingCycle === 'once') return entry.expiresOn
  const base = new Date(`${entry.expiresOn}T00:00:00Z`)
  const monthStep = { monthly: 1, quarterly: 3, yearly: 12 }[entry.billingCycle]
  let periods = 1
  let result = entry.expiresOn
  do {
    const target = new Date(
      Date.UTC(
        base.getUTCFullYear(),
        base.getUTCMonth() + monthStep * periods,
        1,
      ),
    )
    const lastDay = new Date(
      Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
    ).getUTCDate()
    target.setUTCDate(Math.min(base.getUTCDate(), lastDay))
    result = target.toISOString().slice(0, 10)
    periods += 1
  } while (result <= today && periods < 120001)
  return result
}

export function dueInfo(entry: Entry, today = todayString()) {
  if (entry.status !== 'active' || !entry.expiresOn) return null
  const days = daysUntil(entry.expiresOn, today)
  return {
    days,
    urgent: days <= entry.reminderDays,
    overdue: days < 0,
    label:
      days < 0
        ? `已到期 ${Math.abs(days)} 天`
        : days === 0
          ? '今天到期'
          : `${days} 天后到期`,
  }
}

export function displayDate(value: string): string {
  if (!value) return '未设置'
  const [, month, day] = value.split('-')
  return `${Number(month)} 月 ${Number(day)} 日`
}

export function displayCost(entry: Entry): string {
  if (entry.cost === null) return ''
  const symbols: Record<Currency, string> = {
    CNY: '¥',
    USD: '$',
    HKD: 'HK$',
    EUR: '€',
    GBP: '£',
    JPY: 'JP¥',
  }
  return `${symbols[entry.currency]}${entry.cost.toLocaleString('zh-CN', { maximumFractionDigits: 2 })} / ${cycleLabels[entry.billingCycle]}`
}

export function safeUrl(value: string): string {
  try {
    const parsed = new URL(value)
    return ['https:', 'http:'].includes(parsed.protocol) &&
      !parsed.username &&
      !parsed.password
      ? parsed.href
      : ''
  } catch {
    return ''
  }
}

export function hostname(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

export function newEntry(category: Category = 'site'): Entry {
  const now = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    category,
    name: '',
    provider: '',
    description: '',
    url: '',
    status: 'active',
    tags: [],
    expiresOn: '',
    reminderDays: 7,
    cost: null,
    currency: 'CNY',
    billingCycle: 'monthly',
    autoRenew: false,
    model: '',
    acquiredOn: '',
    createdAt: now,
    updatedAt: now,
  }
}

export function emptyRegistry(): Registry {
  return {
    schemaVersion: 1,
    title: '我的公开清单',
    updatedAt: new Date().toISOString(),
    items: [],
  }
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error(`${label}必须是对象。`)
  return value as Record<string, unknown>
}

function text(
  value: unknown,
  label: string,
  maximum = 1000,
  fallback = '',
): string {
  if (value === undefined) return fallback
  if (typeof value !== 'string' || value.length > maximum)
    throw new Error(`${label}必须是 ${maximum} 字以内的文本。`)
  return value.trim()
}

function choice<Value extends string>(
  value: unknown,
  options: readonly Value[],
  label: string,
  fallback?: Value,
): Value {
  if (value === undefined && fallback !== undefined) return fallback
  if (typeof value !== 'string' || !options.includes(value as Value))
    throw new Error(`${label}仅支持 ${options.join('、')}。`)
  return value as Value
}

function dateText(value: unknown, label: string): string {
  const result = text(value, label, 10)
  if (result && !isValidDate(result))
    throw new Error(`${label}须为有效的 YYYY-MM-DD 日期。`)
  return result
}

function timestamp(value: unknown, label: string, fallback: string): string {
  const result = text(value, label, 40, fallback)
  if (
    !/^\d{4}-\d{2}-\d{2}T/.test(result) ||
    !Number.isFinite(Date.parse(result))
  )
    throw new Error(`${label}须为 ISO 8601 时间。`)
  return result
}

export function parseRegistry(source: string): Registry {
  if (new TextEncoder().encode(source).length > MAX_FILE_BYTES)
    throw new Error('JSON 文件不能超过 1 MB。')
  let parsed: unknown
  try {
    parsed = JSON.parse(source)
  } catch {
    throw new Error('JSON 格式有误，请检查引号、逗号和括号。')
  }
  const root = record(parsed, '清单')
  if (root.schemaVersion !== 1)
    throw new Error('不支持此数据版本，schemaVersion 必须为 1。')
  if (!Array.isArray(root.items) || root.items.length > 1000)
    throw new Error('items 必须是数组，最多 1000 条。')
  const title = text(root.title, '清单名称', 100, '我的公开清单')
  if (!title) throw new Error('清单名称不能为空。')
  const updatedAt = timestamp(
    root.updatedAt,
    '更新时间',
    '1970-01-01T00:00:00.000Z',
  )
  const ids = new Set<string>()
  const items = root.items.map((value, index): Entry => {
    const entry = record(value, `第 ${index + 1} 条`)
    const label = `第 ${index + 1} 条的`
    const id = text(entry.id, `${label} ID`, 100)
    if (!id || ids.has(id))
      throw new Error(`第 ${index + 1} 条缺少 ID，或 ID 重复。`)
    ids.add(id)
    const name = text(entry.name, `${label}名称`, 100)
    if (!name) throw new Error(`${label}名称不能为空。`)
    const url = text(entry.url, `${label}链接`, 2000)
    if (url && !safeUrl(url))
      throw new Error(
        `${label}链接必须以 https:// 或 http:// 开头，且不包含登录凭据。`,
      )
    const reminderDays = entry.reminderDays ?? 7
    if (
      typeof reminderDays !== 'number' ||
      !Number.isInteger(reminderDays) ||
      reminderDays < 0 ||
      reminderDays > 365
    )
      throw new Error(`${label}提醒天数须为 0–365 的整数。`)
    const cost = entry.cost ?? null
    if (
      cost !== null &&
      (typeof cost !== 'number' ||
        !Number.isFinite(cost) ||
        cost < 0 ||
        cost > 1e9)
    )
      throw new Error(`${label}费用须为有效的非负数字。`)
    const tags = entry.tags ?? []
    if (
      !Array.isArray(tags) ||
      tags.length > 12 ||
      tags.some(
        (tag) => typeof tag !== 'string' || !tag.trim() || tag.length > 32,
      )
    )
      throw new Error(`${label}标签最多 12 个，每个 1–32 字。`)
    if (entry.autoRenew !== undefined && typeof entry.autoRenew !== 'boolean')
      throw new Error(`${label}autoRenew 必须是布尔值。`)
    return {
      id,
      name,
      url,
      reminderDays,
      cost,
      category: choice(entry.category, categories, `${label}分类`),
      status: choice(entry.status, statuses, `${label}状态`, 'active'),
      provider: text(entry.provider, `${label}服务商`, 100),
      description: text(entry.description, `${label}备注`),
      tags: [...new Set((tags as string[]).map((tag) => tag.trim()))],
      expiresOn: dateText(entry.expiresOn, `${label}到期日`),
      currency: choice(entry.currency, currencies, `${label}币种`, 'CNY'),
      billingCycle: choice(
        entry.billingCycle,
        billingCycles,
        `${label}周期`,
        'monthly',
      ),
      autoRenew: entry.autoRenew === true,
      model: text(entry.model, `${label}型号`, 100),
      acquiredOn: dateText(entry.acquiredOn, `${label}购入日`),
      createdAt: timestamp(entry.createdAt, `${label}创建时间`, updatedAt),
      updatedAt: timestamp(entry.updatedAt, `${label}更新时间`, updatedAt),
    }
  })
  return { schemaVersion: 1, title, updatedAt, items }
}

export function serializeRegistry(registry: Registry): string {
  return `${JSON.stringify(registry, null, 2)}\n`
}
