import { addDays, emptyRegistry, newEntry, todayString } from './model'
import type { Category, Entry, Registry } from './model'

export function demoRegistry(): Registry {
  const today = todayString()
  const make = (
    category: Category,
    name: string,
    details: Partial<Entry>,
  ): Entry => ({ ...newEntry(category), name, ...details })
  return {
    ...emptyRegistry(),
    title: '我的数字生活',
    items: [
      make('subscription', 'ChatGPT Plus', {
        provider: 'OpenAI',
        description: '写代码、找灵感，也回答生活里的小问题。',
        expiresOn: addDays(today, 3),
        cost: 20,
        currency: 'USD',
        autoRenew: true,
        tags: ['AI', '常用'],
        url: 'https://chatgpt.com',
      }),
      make('site', '个人主页', {
        provider: 'Vercel',
        description: '关于我、我的作品，以及一些正在发生的事。',
        url: 'https://example.com',
        tags: ['个人', '在线'],
      }),
      make('device', 'Mac mini', {
        provider: 'Apple',
        model: 'M4 · 24 GB / 512 GB',
        description: '桌面上的主力工作伙伴。',
        tags: ['工作台'],
        acquiredOn: addDays(today, -120),
      }),
      make('subscription', '旅行 eSIM', {
        provider: '示例运营商',
        description: '旅行流量套餐，到期前记得查看余量。',
        expiresOn: addDays(today, 6),
        billingCycle: 'once',
        cost: 68,
        currency: 'HKD',
        tags: ['eSIM', '旅行'],
      }),
      make('bank', '汇丰 One', {
        provider: 'HSBC',
        description: '香港日常消费账户，仅记录持有状态。',
        tags: ['香港', '借记卡'],
      }),
      make('site', '开发笔记', {
        provider: 'Cloudflare Pages',
        description: '把踩过的坑，整理成下一次的捷径。',
        url: 'https://notes.example.com',
        tags: ['博客', '技术'],
      }),
      make('subscription', 'iCloud+', {
        provider: 'Apple',
        description: '照片、文件和设备备份。',
        expiresOn: addDays(today, 18),
        cost: 21,
        tags: ['云存储'],
        autoRenew: true,
        url: 'https://www.icloud.com',
      }),
      make('device', 'iPhone', {
        provider: 'Apple',
        model: '256 GB',
        description: '每天随身带着的那一台。',
        tags: ['随身设备'],
      }),
      make('bank', '众安银行', {
        provider: 'ZA Bank',
        description: '香港备用账户，仅记录账户存在。',
        tags: ['香港', '虚拟银行'],
      }),
      make('site', '旧版实验室', {
        provider: 'GitHub Pages',
        description: '暂时下线，留下地址与记录。',
        url: 'https://lab.example.com',
        status: 'paused',
        tags: ['实验'],
      }),
      make('subscription', '域名续费', {
        provider: '示例注册商',
        description: '个人站点域名的年度续费。',
        expiresOn: addDays(today, -2),
        cost: 88,
        billingCycle: 'yearly',
        tags: ['域名'],
      }),
      make('device', 'iPad Air', {
        provider: 'Apple',
        model: '11 英寸 · 128 GB',
        description: '阅读、笔记和偶尔画画。',
        tags: ['阅读'],
      }),
    ],
  }
}
