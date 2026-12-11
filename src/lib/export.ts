import {
  categories,
  categoryLabels,
  costSymbols,
  cycleLabels,
  monthlyCost,
  safeUrl,
  statusLabels,
} from './model'
import type { Entry, Registry } from './model'

function cell(value: string | number): string {
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function stamp(): string {
  return new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')
}

export function exportMarkdown(registry: Registry): string {
  const lines = [`# ${registry.title}`, '']
  const updated = registry.updatedAt
    ? new Date(registry.updatedAt).toLocaleDateString('zh-CN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : ''
  if (updated) lines.push(`> 更新于 ${updated}`, '')
  for (const category of categories) {
    const items = registry.items.filter((entry) => entry.category === category)
    if (!items.length) continue
    lines.push(`## ${categoryLabels[category]}（${items.length}）`, '')
    for (const entry of items) {
      const parts: string[] = []
      if (entry.status !== 'active') parts.push(statusLabels[entry.status])
      if (entry.expiresOn) parts.push(`到期 ${entry.expiresOn}`)
      if (entry.cost !== null) parts.push(displayCostText(entry))
      const suffix = parts.length ? `（${parts.join(' · ')}）` : ''
      const link = safeUrl(entry.url)
      lines.push(
        link
          ? `- [${entry.name}](${link})${suffix}`
          : `- ${entry.name}${suffix}`,
      )
      if (entry.description) lines.push(`  - ${entry.description}`)
    }
    lines.push('')
  }
  return lines.join('\n')
}

function displayCostText(entry: Entry): string {
  const cycle =
    cycleLabels[entry.billingCycle] === '次'
      ? '一次性'
      : `每${cycleLabels[entry.billingCycle]}`
  return `${costSymbols[entry.currency]}${entry.cost!.toLocaleString('zh-CN', { maximumFractionDigits: 2 })} ${cycle}`
}

export function exportCsv(registry: Registry): string {
  const header = [
    '分类',
    '名称',
    '服务商',
    '状态',
    '链接',
    '到期日',
    '费用',
    '自动续费',
    '型号',
    '标签',
    '备注',
  ]
  const rows = registry.items.map((entry) =>
    [
      categoryLabels[entry.category],
      entry.name,
      entry.provider,
      statusLabels[entry.status],
      safeUrl(entry.url),
      entry.expiresOn,
      entry.cost !== null
        ? `${costSymbols[entry.currency]}${entry.cost}`
        : '',
      entry.autoRenew ? '是' : '',
      entry.model,
      entry.tags.join(' / '),
      entry.description,
    ]
      .map(cell)
      .join(','),
  )
  return `\uFEFF${[header.join(','), ...rows].join('\r\n')}\r\n`
}

export function costBreakdown(registry: Registry): {
  currency: string
  monthly: number
  entries: { entry: Entry; monthly: number }[]
}[] {
  const groups = new Map<
    string,
    { currency: string; monthly: number; entries: { entry: Entry; monthly: number }[] }
  >()
  for (const entry of registry.items) {
    const value = monthlyCost(entry)
    if (value <= 0) continue
    const group = groups.get(entry.currency) || {
      currency: entry.currency,
      monthly: 0,
      entries: [],
    }
    group.monthly += value
    group.entries.push({ entry, monthly: value })
    groups.set(entry.currency, group)
  }
  return [...groups.values()].sort((a, b) => b.monthly - a.monthly)
}

export function exportCostCsv(registry: Registry): string {
  const header = ['名称', '币种', '月均费用', '原费用', '周期', '状态']
  const rows: string[] = []
  for (const group of costBreakdown(registry)) {
    for (const { entry, monthly } of group.entries) {
      rows.push(
        [
          entry.name,
          group.currency,
          monthly.toFixed(2),
          entry.cost ?? '',
          cycleLabels[entry.billingCycle],
          statusLabels[entry.status],
        ]
          .map(cell)
          .join(','),
      )
    }
    rows.push(
      [`${group.currency} 合计`, group.currency, group.monthly.toFixed(2), '', '', '']
        .map(cell)
        .join(','),
    )
  }
  return `\uFEFF${[header.join(','), ...rows].join('\r\n')}\r\n`
}

export function exportName(prefix: string, extension: string): string {
  return `${prefix}-${stamp()}.${extension}`
}
