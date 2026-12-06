<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { categories, categoryLabels, displayCost, dueInfo, safeUrl, statusLabels, todayString } from '../lib/model'
import type { Category, EntryStatus, Registry } from '../lib/model'
import { gistUrls } from '../lib/github'
import type { GistConnection } from '../lib/github'

const props = defineProps<{ registry: Registry | null; connection: GistConnection | null; loading: boolean; error: string; demo: boolean }>()
defineEmits<{ refresh: [] }>()
const query = ref('')
const category = ref<Category | 'all'>('all')
const status = ref<EntryStatus | 'all' | 'due'>('all')
const today = ref(todayString())
let dateTimer: ReturnType<typeof setInterval>
const sectionLabels = { site: '我的站点', subscription: '订阅服务', device: '日常设备', bank: '持有的银行卡' }
const sectionDescriptions = { site: '持续维护，也记录暂时停下的。', subscription: '为好用的服务留一个位置。', device: '陪我工作与生活的伙伴。', bank: '仅展示持有信息。' }
const items = computed(() => props.registry?.items ?? [])
const counts = computed(() => Object.fromEntries(categories.map(value => [value, items.value.filter(entry => entry.category === value).length])) as Record<Category, number>)
const activeCount = computed(() => items.value.filter(entry => entry.status === 'active').length)
const reminders = computed(() => items.value.filter(entry => dueInfo(entry, today.value)?.urgent).sort((first, second) => first.expiresOn.localeCompare(second.expiresOn)))
const urls = computed(() => props.connection ? gistUrls(props.connection) : null)
const updated = computed(() => {
  if (!props.registry?.updatedAt) return ''
  return new Date(props.registry.updatedAt).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })
})
const visibleItems = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return items.value.filter(entry =>
    (category.value === 'all' || entry.category === category.value) &&
    (status.value === 'all' || (status.value === 'due' ? dueInfo(entry, today.value)?.urgent : entry.status === status.value)) &&
    (!needle || [entry.name, entry.provider, entry.description, entry.model, entry.url, ...entry.tags].join(' ').toLowerCase().includes(needle)),
  )
})
const groups = computed(() => categories.map(value => ({ category: value, items: visibleItems.value.filter(entry => entry.category === value) })).filter(group => group.items.length))

function resetFilters() {
  query.value = ''
  category.value = 'all'
  status.value = 'all'
}

onMounted(() => { dateTimer = setInterval(() => { today.value = todayString() }, 30000) })
onBeforeUnmount(() => clearInterval(dateTimer))
</script>

<template>
  <div class="public-page">
    <header class="public-header">
      <a class="public-brand" href="#"><span class="public-logomark"><AppIcon name="subscription" :size="24" /></span>物记<span class="brand-english">WUJI</span></a>
      <div class="public-header-actions"><span class="public-readonly"><AppIcon name="eye" :size="14" />公开 · 只读</span><a href="#admin" class="public-admin-link"><AppIcon name="lock" :size="15" /><span>管理入口</span></a></div>
    </header>
    <main class="public-main">
      <div v-if="demo" class="public-demo-note"><AppIcon name="inbox" :size="17" /><p><strong>这是一份演示清单。</strong> 站点尚未连接公开 Gist，下面的内容均为示例。</p></div>
      <section class="public-hero" aria-labelledby="public-heading">
        <div class="public-hero-copy">
          <p class="public-eyebrow"><span></span>MY LITTLE INVENTORY</p>
          <h1 id="public-heading">{{ registry?.title || '我的公开清单' }}</h1>
          <p class="public-description">常用的站点，持续的订阅，日常的好物。<br class="desktop-break" />把拥有的整理好，把值得分享的留下来。</p>
          <div class="public-update"><span class="live-dot"></span>{{ updated ? `更新于 ${updated}` : '从公开 Gist 同步' }}<span class="public-update-divider">/</span><span>访客可自由浏览</span></div>
        </div>
        <div class="public-inventory-mark" aria-hidden="true"><span>THE THINGS<br />I KEEP.</span><div><AppIcon name="site" :size="23" /><AppIcon name="subscription" :size="23" /><AppIcon name="device" :size="23" /><AppIcon name="bank" :size="23" /></div><small>COLLECTED WITH CARE</small></div>
      </section>

      <div v-if="loading" class="public-message" role="status"><AppIcon name="loader" class="spinning" :size="27" /><h2>正在读取公开清单</h2><p>稍等片刻，内容即将就绪。</p></div>
      <div v-else-if="error" class="public-message" role="alert"><AppIcon name="alert" :size="28" /><h2>暂时无法读取清单</h2><p>{{ error }}</p><button class="button button-primary" @click="$emit('refresh')">重新读取</button></div>
      <template v-else-if="registry">
        <section class="public-stats" aria-label="清单统计">
          <div><span>记录的条目</span><strong>{{ items.length.toString().padStart(2, '0') }}<small>件</small></strong></div>
          <div><span>正在使用</span><strong>{{ activeCount.toString().padStart(2, '0') }}<small>件</small></strong></div>
          <button :class="{ selected: status === 'due' }" @click="status = status === 'due' ? 'all' : 'due'"><span><AppIcon name="bell" :size="15" />到期提醒<AppIcon name="upRight" :size="14" /></span><strong>{{ reminders.length.toString().padStart(2, '0') }}<small>项</small></strong></button>
          <a v-if="urls" :href="urls.raw" target="_blank" rel="noopener noreferrer" class="public-json-link"><AppIcon name="json" :size="23" /><span><strong>开放的数据</strong><small>查看 JSON <AppIcon name="upRight" :size="12" /></small></span></a>
          <div v-else class="public-json-placeholder"><AppIcon name="json" :size="24" /><span>以 JSON 连接<br />你的其他项目</span></div>
        </section>

        <section v-if="reminders.length" class="public-reminders" aria-label="近期到期信息">
          <span><AppIcon name="clock" :size="16" />留意到期</span>
          <div><span v-for="entry in reminders.slice(0, 3)" :key="entry.id"><strong>{{ entry.name }}</strong><small :class="{ overdue: dueInfo(entry, today)?.overdue }">{{ dueInfo(entry, today)?.label }}</small></span></div>
          <button @click="category = 'all'; status = 'due'; query = ''">查看{{ reminders.length > 3 ? `全部 ${reminders.length} 项` : '详情' }}<AppIcon name="arrow" :size="15" /></button>
        </section>

        <div class="public-toolbar">
          <nav class="public-category-nav" aria-label="清单分类"><button :class="{ active: category === 'all' }" :aria-pressed="category === 'all'" @click="category = 'all'">全部<span>{{ items.length }}</span></button><button v-for="value in categories" :key="value" :class="{ active: category === value }" :aria-pressed="category === value" @click="category = value"><AppIcon :name="value" :size="16" />{{ categoryLabels[value] }}<span>{{ counts[value] }}</span></button></nav>
          <div class="public-search-row"><label class="public-search"><AppIcon name="search" :size="17" /><input v-model="query" type="search" aria-label="搜索公开清单" placeholder="搜索名称、服务商或标签" /></label><select v-model="status" aria-label="按状态筛选"><option value="all">全部状态</option><option value="active">使用中</option><option value="paused">已停用</option><option value="archived">已归档</option><option value="due">到期提醒</option></select><button class="public-refresh" aria-label="刷新公开清单" title="刷新公开清单" @click="$emit('refresh')"><AppIcon name="sync" :size="17" /></button></div>
        </div>

        <div v-if="!visibleItems.length" class="public-message"><AppIcon name="inbox" :size="32" /><h2>{{ items.length ? '没有找到符合条件的条目' : '清单还在慢慢整理' }}</h2><p>{{ items.length ? '换个关键词，或者看看其他分类。' : '有了新的记录，就会出现在这里。' }}</p><button v-if="items.length" class="button button-secondary" @click="resetFilters">清除筛选</button></div>
        <section v-for="group in groups" :key="group.category" class="public-section" :aria-label="sectionLabels[group.category]">
          <div class="public-section-heading"><div><AppIcon :name="group.category" :size="19" /><h2>{{ sectionLabels[group.category] }}</h2><span>{{ group.items.length.toString().padStart(2, '0') }}</span></div><p>{{ sectionDescriptions[group.category] }}</p></div>
          <div class="public-card-grid"><article v-for="entry in group.items" :key="entry.id" class="public-entry" :class="{ 'public-entry-inactive': entry.status !== 'active' }">
            <div class="public-entry-top"><span class="public-entry-icon" :class="`tone-${entry.category}`"><AppIcon :name="entry.category" :size="22" /></span><span class="public-status" :class="entry.status"><i></i>{{ statusLabels[entry.status] }}</span></div>
            <h3>{{ entry.name }}</h3><p class="public-provider">{{ entry.provider || categoryLabels[entry.category] }}</p><p class="public-entry-description">{{ entry.description || (entry.category === 'bank' ? '持有记录 · 不包含账户或卡片凭据' : '已收录在我的公开清单中。') }}</p>
            <dl v-if="entry.model || displayCost(entry) || entry.expiresOn || entry.acquiredOn" class="public-entry-details">
              <div v-if="entry.model"><dt>型号</dt><dd>{{ entry.model }}</dd></div><div v-if="displayCost(entry)"><dt>费用</dt><dd>{{ displayCost(entry) }}<small v-if="entry.autoRenew">自动续费</small></dd></div><div v-if="entry.acquiredOn"><dt>入手日期</dt><dd>{{ entry.acquiredOn }}</dd></div><div v-if="entry.expiresOn"><dt>{{ entry.category === 'device' ? '保修到期' : '到期日期' }}</dt><dd :class="{ 'public-due': dueInfo(entry, today)?.urgent }">{{ entry.expiresOn }}<small v-if="dueInfo(entry, today)">{{ dueInfo(entry, today)?.label }}</small></dd></div>
            </dl>
            <div class="public-entry-footer"><div class="public-tags"><span v-for="tag in entry.tags.slice(0, 3)" :key="tag">{{ tag }}</span><span v-if="!entry.tags.length">{{ categoryLabels[entry.category] }}</span></div><a v-if="safeUrl(entry.url)" :href="safeUrl(entry.url)" target="_blank" rel="noopener noreferrer" :aria-label="`访问${entry.name}`" title="访问站点"><AppIcon name="upRight" :size="19" /></a></div>
          </article></div>
        </section>
      </template>
    </main>
    <footer class="public-footer"><p><AppIcon name="subscription" :size="16" /><span>物记<span> / 一份不断更新的个人清单</span></span></p><div><a v-if="urls" :href="urls.gist" target="_blank" rel="noopener noreferrer"><AppIcon name="github" :size="14" />公开 Gist</a><span><AppIcon name="eye" :size="14" />访客只读</span></div></footer>
  </div>
</template>
