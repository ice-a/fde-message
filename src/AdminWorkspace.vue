<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './components/AppIcon.vue'
import AppModal from './components/AppModal.vue'
import ThemeToggle from './components/ThemeToggle.vue'
import EntryEditor from './components/EntryEditor.vue'
import SiteAccessSettings from './components/SiteAccessSettings.vue'
import { adminToken, siteConfig, updateAdminAccess } from './lib/access'
import {
  categories,
  categoryLabels,
  costSymbols,
  cycleLabels,
  displayCost,
  displayDate,
  dueInfo,
  entryDisplayIcon,
  hostname,
  matchesQuery,
  monthlyCost,
  nextRenewalDate,
  parseRegistry,
  safeUrl,
  serializeRegistry,
  statusLabels,
  todayString,
} from './lib/model'
import type { Category, Entry, EntryStatus, Registry } from './lib/model'
import {
  canRedo,
  canUndo,
  connection,
  dirty,
  isDemo,
  pushHistory,
  redo,
  registry,
  reorderEntries,
  replaceRegistry,
  startFresh,
  storageError,
  undo,
} from './lib/store'
import { costBreakdown, exportCostCsv, exportCsv, exportMarkdown, exportName } from './lib/export'
import {
  createGist,
  GistConflict,
  gistUrls,
  loadGist,
  publishGist,
} from './lib/github'
import { createCalendar, downloadFile } from './lib/calendar'

type Page = 'overview' | 'all' | 'reminders' | Category
const emit = defineEmits<{ exit: [] }>()
type Modal =
  'connect' | 'json' | 'settings' | 'publish' | 'confirm' | 'help' | null
const page = ref<Page>('overview')
const query = ref('')
const selectedCategory = ref<Category | 'all'>('all')
const statusFilter = ref<EntryStatus | 'all' | 'due'>('all')
const sortBy = ref('recent')
const view = ref<'list' | 'grid'>('list')
const sidebarOpen = ref(false)
const modal = ref<Modal>(null)
const editorOpen = ref(false)
const editedEntry = ref<Entry>()
const contextMenu = ref<string | null>(null)
const busy = ref(false)
const modalError = ref('')
const toast = ref<{ message: string; error: boolean } | null>(null)
const selected = ref<Set<string>>(new Set())
const batchTagInput = ref('')
const dragId = ref<string | null>(null)
const dropTarget = ref<string | null>(null)
const today = ref(todayString())
const connectMode = ref<'existing' | 'create'>('existing')
const gistInput = ref('')
const filenameInput = ref('registry.json')
const token = adminToken
const jsonTab = ref<'preview' | 'import' | 'integrate'>('preview')
const importText = ref('')
const titleInput = ref('')
const forcePublish = ref(false)
const conflictDetected = ref(false)
const confirmation = ref({
  title: '',
  message: '',
  actionLabel: '',
  danger: false,
  action: () => {},
})
const searchInput = ref<HTMLInputElement>()
const fileInput = ref<HTMLInputElement>()
let toastTimer: ReturnType<typeof setTimeout>
let dateTimer: ReturnType<typeof setInterval>

const navigation = [
  { id: 'overview' as Page, label: '总览', icon: 'grid' },
  { id: 'site' as Page, label: '我的站点', icon: 'site' },
  { id: 'subscription' as Page, label: '订阅服务', icon: 'subscription' },
  { id: 'device' as Page, label: '我的设备', icon: 'device' },
  { id: 'bank' as Page, label: '银行卡', icon: 'bank' },
]
const pageTitle = computed(
  () =>
    ({
      overview: '总览',
      all: '全部条目',
      reminders: '到期提醒',
      site: '我的站点',
      subscription: '订阅服务',
      device: '我的设备',
      bank: '银行卡',
    })[page.value],
)
const activeCategory = computed(() =>
  categories.includes(page.value as Category)
    ? (page.value as Category)
    : selectedCategory.value,
)
const counts = computed(
  () =>
    Object.fromEntries(
      categories.map((category) => [
        category,
        registry.value.items.filter(
          (entry) => entry.category === category && entry.status !== 'archived',
        ).length,
      ]),
    ) as Record<Category, number>,
)
const activeCount = computed(
  () =>
    registry.value.items.filter((entry) => entry.status === 'active').length,
)
const reminders = computed(() =>
  registry.value.items
    .filter((entry) => dueInfo(entry, today.value)?.urgent)
    .sort((first, second) => first.expiresOn.localeCompare(second.expiresOn)),
)
const upcoming = computed(() =>
  registry.value.items
    .filter((entry) => {
      const info = dueInfo(entry, today.value)
      return info && info.days <= 30
    })
    .sort((first, second) => first.expiresOn.localeCompare(second.expiresOn)),
)
const visibleItems = computed(() => {
  const needle = query.value
  const items = registry.value.items.filter((entry) => {
    if (
      page.value === 'reminders' &&
      !upcoming.value.some((item) => item.id === entry.id)
    )
      return false
    if (
      activeCategory.value !== 'all' &&
      entry.category !== activeCategory.value
    )
      return false
    if (statusFilter.value === 'due' && !dueInfo(entry, today.value)?.urgent)
      return false
    if (
      !['all', 'due'].includes(statusFilter.value) &&
      entry.status !== statusFilter.value
    )
      return false
    return matchesQuery(entry, needle)
  })
  return items.sort((first, second) =>
    sortBy.value === 'name'
      ? first.name.localeCompare(second.name, 'zh-CN')
      : sortBy.value === 'expiry'
        ? (first.expiresOn || '9999').localeCompare(second.expiresOn || '9999')
        : sortBy.value === 'order'
          ? first.order - second.order || first.createdAt.localeCompare(second.createdAt)
          : second.updatedAt.localeCompare(first.updatedAt),
  )
})
const jsonContent = computed(() => serializeRegistry(registry.value))
const urls = computed(() =>
  connection.value ? gistUrls(connection.value) : null,
)
const consumerCode = computed(
  () =>
    `const response = await fetch('${urls.value?.raw || 'https://gist.githubusercontent.com/用户名/GIST_ID/raw/registry.json'}');\nif (!response.ok) throw new Error('清单读取失败');\nconst registry = await response.json();\nif (registry.schemaVersion !== 1) throw new Error('不支持的数据版本');\n\nconst sites = registry.items.filter(\n  item => item.category === 'site' && item.status === 'active'\n);\n\nconst today = new Date();\nconst localDate = [today.getFullYear(),\n  String(today.getMonth() + 1).padStart(2, '0'),\n  String(today.getDate()).padStart(2, '0')].join('-');\nconst dueSoon = registry.items.filter(item => {\n  if (item.status !== 'active' || !item.expiresOn) return false;\n  const days = Math.round((Date.parse(item.expiresOn + 'T00:00:00Z')\n    - Date.parse(localDate + 'T00:00:00Z')) / 86400000);\n  return days <= (item.reminderDays ?? 7);\n});`,
)
const formattedToday = computed(() =>
  new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date(`${today.value}T12:00:00`)),
)
const avatarInitial = computed(
  () => connection.value?.owner.slice(0, 1).toUpperCase() || 'L',
)
const monthlyCosts = computed(() => {
  const amounts = new Map<string, number>()
  registry.value.items
    .filter(
      (entry) =>
        entry.category === 'subscription' &&
        entry.status === 'active' &&
        entry.cost !== null &&
        entry.billingCycle !== 'once',
    )
    .forEach((entry) => {
      amounts.set(
        entry.currency,
        (amounts.get(entry.currency) || 0) + monthlyCost(entry),
      )
    })
  return (
    [...amounts]
      .map(([currency, value]) => `${currency} ${value.toFixed(2)}`)
      .join(' + ') || '尚未记录费用'
  )
})
const costGroups = computed(() => costBreakdown(registry.value))
const totalSelected = computed(() => selected.value.size)

function toggleSelect(id: string) {
  const next = new Set(selected.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selected.value = next
}

function clearSelection() {
  selected.value = new Set()
}

function selectAllVisible() {
  selected.value = new Set(visibleItems.value.map((entry) => entry.id))
}

function batchStatus(status: EntryStatus) {
  if (!totalSelected.value) return
  pushHistory('batch')
  const stamp = new Date().toISOString()
  registry.value = {
    ...registry.value,
    items: registry.value.items.map((entry) =>
      selected.value.has(entry.id)
        ? { ...entry, status, updatedAt: stamp }
        : entry,
    ),
    updatedAt: stamp,
  }
  notify(`已将 ${totalSelected.value} 个条目设为「${statusLabels[status]}」`)
  clearSelection()
}

function batchDelete() {
  if (!totalSelected.value) return
  const count = totalSelected.value
  ask(
    `删除 ${count} 个条目？`,
    '所选条目将从草稿中删除，发布后远端清单也会更新。可通过 Ctrl+Z 撤销。',
    `删除 ${count} 个条目`,
    () => {
      pushHistory('delete')
      const stamp = new Date().toISOString()
      registry.value = {
        ...registry.value,
        items: registry.value.items.filter((entry) => !selected.value.has(entry.id)),
        updatedAt: stamp,
      }
      notify(`已删除 ${count} 个条目，可按 Ctrl+Z 撤销`)
      clearSelection()
    },
    true,
  )
}

function applyBatchTag() {
  const tag = batchTagInput.value.trim()
  if (!tag || !totalSelected.value) return
  pushHistory('batch')
  const stamp = new Date().toISOString()
  const count = totalSelected.value
  registry.value = {
    ...registry.value,
    items: registry.value.items.map((entry) =>
      selected.value.has(entry.id) && !entry.tags.includes(tag)
        ? { ...entry, tags: [...entry.tags, tag], updatedAt: stamp }
        : entry,
    ),
    updatedAt: stamp,
  }
  notify(`已为 ${count} 个条目添加标签「${tag}」`)
  batchTagInput.value = ''
  clearSelection()
}

function doUndo() {
  const label = undo()
  if (label) notify(`已撤销上一步操作，可再次按 Ctrl+Z 继续撤销`)
}

function doRedo() {
  if (redo()) notify('已重做上一步操作')
}

function onDragStart(id: string) {
  dragId.value = id
}

function onDragOver(id: string) {
  dropTarget.value = id
}

function onDrop(targetId: string) {
  const from = dragId.value
  dragId.value = null
  dropTarget.value = null
  if (!from || from === targetId) return
  pushHistory('reorder')
  if (!reorderEntries(from, targetId)) notify('排序未变化', true)
}

function notify(message: string, error = false) {
  clearTimeout(toastTimer)
  toast.value = { message, error }
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 5000)
}
function navigate(destination: Page) {
  page.value = destination
  selectedCategory.value = 'all'
  statusFilter.value = 'all'
  query.value = ''
  contextMenu.value = null
  sidebarOpen.value = false
  clearSelection()
}
function openModal(next: Modal) {
  modalError.value = ''
  forcePublish.value = false
  conflictDetected.value = false
  modal.value = next
  sidebarOpen.value = false
  contextMenu.value = null
}
function closeModal() {
  if (!busy.value) modal.value = null
}
function ask(
  title: string,
  message: string,
  actionLabel: string,
  action: () => void,
  danger = false,
) {
  confirmation.value = { title, message, actionLabel, action, danger }
  openModal('confirm')
}
function runConfirmed() {
  const action = confirmation.value.action
  modal.value = null
  action()
}
function edit(entry?: Entry) {
  editedEntry.value = entry
  editorOpen.value = true
  contextMenu.value = null
}
function saveEntry(entry: Entry) {
  const entries = [...registry.value.items]
  const index = entries.findIndex((item) => item.id === entry.id)
  if (index >= 0) entries[index] = entry
  else entries.unshift(entry)
  try {
    registry.value = parseRegistry(
      serializeRegistry({
        ...registry.value,
        items: entries,
        updatedAt: new Date().toISOString(),
      }),
    )
  } catch (cause) {
    notify(
      cause instanceof Error ? cause.message : '保存失败，请检查条目内容。',
      true,
    )
    return
  }
  editorOpen.value = false
  notify(
    isDemo.value
      ? '已修改示例草稿；创建个人清单后再发布。'
      : '已保存到本地草稿',
  )
}
function removeEntry(entry: Entry) {
  contextMenu.value = null
  ask(
    '删除这个条目？',
    `“${entry.name}”将从草稿中删除，发布后远端清单也会更新。可通过 Ctrl+Z 撤销。`,
    '删除条目',
    () => {
      pushHistory('delete')
      registry.value = {
        ...registry.value,
        items: registry.value.items.filter((item) => item.id !== entry.id),
        updatedAt: new Date().toISOString(),
      }
      notify('条目已从草稿删除，可按 Ctrl+Z 撤销')
    },
    true,
  )
}
function renew(entry: Entry) {
  const next = nextRenewalDate(entry, today.value)
  if (next === entry.expiresOn) {
    edit(entry)
    return
  }
  ask(
    '记录这次续费？',
    `将“${entry.name}”的到期日更新为 ${next}（每${cycleLabels[entry.billingCycle]}一次）。这只会更新清单中的日期。`,
    '确认已续费',
    () =>
      saveEntry({
        ...entry,
        expiresOn: next,
        updatedAt: new Date().toISOString(),
      }),
  )
}
function clearDemo() {
  ask(
    '开始自己的清单',
    '将清除当前示例条目，从空白清单开始。你也可以先导出示例 JSON。',
    '创建空白清单',
    () => {
      pushHistory('fresh')
      startFresh()
      navigate('overview')
      notify('个人清单已准备好，添加第一条记录吧')
    },
  )
}
function openConnect(mode: 'existing' | 'create' = 'existing') {
  if (isDemo.value && mode === 'create') {
    notify('请先点击“创建我的清单”清除示例，再发布你的内容。', true)
    return
  }
  connectMode.value = mode
  gistInput.value = connection.value?.id || siteConfig.value.gistId
  filenameInput.value = connection.value?.filename || siteConfig.value.filename
  openModal('connect')
}
async function rememberAccess() {
  try {
    await updateAdminAccess(connection.value, token.value)
  } catch {
    notify('当前操作已完成，但加密配置未能保存。请在清单设置中重新生成配置并下载备份。', true)
  }
}
async function doConnect() {
  busy.value = true
  modalError.value = ''
  try {
    if (connectMode.value === 'create') {
      if (isDemo.value) throw new Error('请先清除示例内容并创建自己的清单。')
      connection.value = await createGist(
        filenameInput.value,
        jsonContent.value,
        token.value,
      )
      notify('公开 Gist 已创建，固定订阅地址已就绪')
    } else {
      const result = await loadGist(
        gistInput.value,
        filenameInput.value,
        token.value,
      )
      replaceRegistry(result.registry)
      connection.value = result.connection
      notify('已连接并读取公开清单')
    }
    await rememberAccess()
    modal.value = null
  } catch (cause) {
    modalError.value =
      cause instanceof Error ? cause.message : '连接失败，请重试。'
  } finally {
    busy.value = false
  }
}
function connect() {
  if (
    connectMode.value === 'existing' &&
    !isDemo.value &&
    (registry.value.items.length > 0 || dirty.value)
  ) {
    ask(
      '连接远端清单？',
      '连接后会用远端清单替换当前草稿，建议先导出 JSON 备份。',
      '连接并替换草稿',
      () => void doConnect(),
    )
    return
  }
  void doConnect()
}
async function pullGist() {
  if (!connection.value) {
    openConnect()
    return
  }
  busy.value = true
  try {
    const result = await loadGist(
      connection.value.id,
      connection.value.filename,
      token.value,
    )
    replaceRegistry(result.registry)
    connection.value = result.connection
    notify('已拉取最新清单')
  } catch (cause) {
    notify(cause instanceof Error ? cause.message : '拉取失败。', true)
  } finally {
    busy.value = false
  }
}
function sync() {
  if (dirty.value && connection.value)
    ask(
      '拉取远端清单？',
      '拉取会替换本地尚未发布的修改。建议先导出 JSON 备份。',
      '拉取并替换',
      () => {
        void pullGist()
      },
    )
  else void pullGist()
}
function preparePublish() {
  if (isDemo.value) {
    notify('先创建自己的清单，再发布到 Gist。', true)
    return
  }
  if (!connection.value) {
    openConnect(siteConfig.value.gistId ? 'existing' : 'create')
    return
  }
  openModal('publish')
}
async function publish() {
  if (!connection.value) return
  busy.value = true
  modalError.value = ''
  try {
    connection.value = await publishGist(
      connection.value,
      jsonContent.value,
      token.value,
      forcePublish.value,
    )
    await rememberAccess()
    modal.value = null
    notify('已发布到 Gist，其他项目可读取最新内容')
  } catch (cause) {
    if (cause instanceof GistConflict) {
      conflictDetected.value = true
      forcePublish.value = false
    }
    modalError.value =
      cause instanceof Error ? cause.message : '发布失败，请重试。'
  } finally {
    busy.value = false
  }
}
async function copy(value: string, message = '已复制到剪贴板') {
  try {
    await navigator.clipboard.writeText(value)
    notify(message)
  } catch {
    notify('复制失败，请在预览中手动选择并复制。', true)
  }
}
function openJson(tab: 'preview' | 'import' | 'integrate' = 'preview') {
  jsonTab.value = tab
  openModal('json')
}
function applyImport() {
  modalError.value = ''
  let next: Registry
  try {
    next = parseRegistry(importText.value)
  } catch (cause) {
    modalError.value =
      cause instanceof Error ? cause.message : '无法解析 JSON。'
    return
  }
  ask(
    '确认导入？',
    `导入将用 ${next.items.length} 个条目替换当前草稿。${connection.value ? '仍会关联当前 Gist，发布后将更新远端。' : ''}替换后可通过 Ctrl+Z 撤销。`,
    `导入 ${next.items.length} 个条目`,
    () => {
      pushHistory('import')
      replaceRegistry(next)
      registry.value.updatedAt = new Date().toISOString()
      modal.value = null
      notify(`已导入 ${next.items.length} 个条目，仅保存在本地草稿`)
    },
  )
}
async function readFile(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return
  try {
    if (file.size > 1024 * 1024) throw new Error('文件不能超过 1 MB。')
    importText.value = await file.text()
    jsonTab.value = 'import'
    modalError.value = ''
  } catch (cause) {
    modalError.value = cause instanceof Error ? cause.message : '读取文件失败。'
  }
  target.value = ''
}
function exportJson() {
  downloadFile(connection.value?.filename || 'registry.json', jsonContent.value)
  notify('JSON 已导出')
}

function exportMarkdownFile() {
  downloadFile(exportName('wuji', 'md'), exportMarkdown(registry.value), 'text/markdown')
  notify('Markdown 已导出')
}

function exportCsvFile() {
  downloadFile(exportName('wuji', 'csv'), exportCsv(registry.value), 'text/csv')
  notify('CSV 已导出')
}

function exportCostsFile() {
  downloadFile(exportName('wuji-costs', 'csv'), exportCostCsv(registry.value), 'text/csv')
  notify('费用 CSV 已导出')
}
function exportCalendar() {
  const entries = registry.value.items.filter(
    (entry) => entry.status === 'active' && entry.expiresOn,
  )
  if (!entries.length) {
    notify('先为条目设置到期日期，再导出日历。', true)
    return
  }
  downloadFile('wuji-reminders.ics', createCalendar(entries), 'text/calendar')
  notify('已导出日历，可导入 Apple 日历或 Google 日历')
}
function openSettings() {
  titleInput.value = registry.value.title
  openModal('settings')
}
async function saveSettings() {
  if (busy.value) return
  if (!titleInput.value.trim()) {
    modalError.value = '清单名称不能为空。'
    return
  }
  registry.value = {
    ...registry.value,
    title: titleInput.value.trim(),
    updatedAt: new Date().toISOString(),
  }
  busy.value = true
  await rememberAccess()
  busy.value = false
  modal.value = null
  notify('设置已保存')
}
async function disconnect() {
  connection.value = null
  token.value = ''
  await rememberAccess()
  modal.value = null
  notify('已断开 Gist，本地草稿已保留')
}
function entryIcon(entry: Entry): string {
  return entryDisplayIcon(entry)
}
function keyboard(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
    const active = document.activeElement
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) return
    event.preventDefault()
    doUndo()
    return
  }
  if (
    (event.metaKey || event.ctrlKey) &&
    (event.key.toLowerCase() === 'y' || (event.shiftKey && event.key.toLowerCase() === 'z'))
  ) {
    const active = document.activeElement
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) return
    event.preventDefault()
    doRedo()
    return
  }
  if (event.key === 'Escape') {
    contextMenu.value = null
    sidebarOpen.value = false
    clearSelection()
  }
  if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
    event.preventDefault()
    searchInput.value?.focus()
  }
}
function outsideClick() {
  contextMenu.value = null
}
function beforeUnload(event: BeforeUnloadEvent) {
  if (busy.value) event.preventDefault()
}
onMounted(async () => {
  document.addEventListener('keydown', keyboard)
  document.addEventListener('click', outsideClick)
  window.addEventListener('beforeunload', beforeUnload)
  dateTimer = setInterval(() => {
    today.value = todayString()
  }, 30000)
  if (siteConfig.value.gistId && (connection.value?.id !== siteConfig.value.gistId || connection.value?.filename !== siteConfig.value.filename)) {
    busy.value = true
    try {
      const result = await loadGist(siteConfig.value.gistId, siteConfig.value.filename, token.value)
      replaceRegistry(result.registry)
      connection.value = result.connection
    } catch (cause) {
      connection.value = null
      notify(cause instanceof Error ? cause.message : '无法读取管理清单。', true)
    } finally { busy.value = false }
  }
})
onBeforeUnmount(() => {
  clearTimeout(toastTimer)
  clearInterval(dateTimer)
  document.removeEventListener('keydown', keyboard)
  document.removeEventListener('click', outsideClick)
  window.removeEventListener('beforeunload', beforeUnload)
})
</script>

<template>
  <div class="app-shell">
    <div class="admin-access-bar"><span><AppIcon name="shield" :size="15" />后台已解锁 · 修改保存为草稿，发布后才对外可见</span><button :disabled="busy" @click="emit('exit')"><AppIcon name="lock" :size="15" />退出后台</button></div>
    <div
      v-if="sidebarOpen"
      class="sidebar-overlay"
      @click="sidebarOpen = false"
    />
    <aside class="sidebar" :class="{ 'sidebar-open': sidebarOpen }">
      <a class="brand" href="#" @click.prevent="navigate('overview')">
        <span class="brand-mark">
          <span />
          <span />
          <span />
          <AppIcon name="plus" :size="12" />
        </span>
        <span class="brand-name">
          物记
          <span>W U J I</span>
        </span>
      </a>
      <div class="workspace-label">
        个人工作空间
        <AppIcon name="down" :size="13" />
      </div>
      <nav class="main-nav" aria-label="主导航">
        <button
          v-for="item in navigation"
          :key="item.id"
          :class="{ active: page === item.id }"
          :aria-current="page === item.id ? 'page' : undefined"
          @click="navigate(item.id)"
        >
          <AppIcon :name="item.icon" :size="19" />
          <span>{{ item.label }}</span>
          <span v-if="item.id !== 'overview'" class="nav-count">
            {{ counts[item.id as Category] }}
          </span>
        </button>
        <div class="nav-separator" />
        <button
          :class="{ active: page === 'reminders' }"
          :aria-current="page === 'reminders' ? 'page' : undefined"
          @click="navigate('reminders')"
        >
          <AppIcon name="bell" :size="19" />
          <span>到期提醒</span>
          <span v-if="reminders.length" class="reminder-count">
            {{ reminders.length }}
          </span>
        </button>
      </nav>
      <div class="sidebar-bottom">
        <div class="sidebar-gist">
          <div class="sidebar-gist-heading">
            <AppIcon name="github" :size="18" />
            <strong>你的清单，随处可用</strong>
          </div>
          <p>一份 Gist，连接你的所有项目。</p>
          <button @click="openConnect()">
            {{ connection ? '管理 Gist 连接' : '连接 GitHub Gist' }}
            <AppIcon name="arrow" :size="15" />
          </button>
        </div>
        <button class="sidebar-utility" @click="openSettings">
          <AppIcon name="settings" :size="18" />
          清单设置
        </button>
        <button class="sidebar-utility" @click="openModal('help')">
          <AppIcon name="help" :size="18" />
          使用指南
          <AppIcon name="upRight" :size="14" />
        </button>
        <div class="profile">
          <span class="avatar">{{ avatarInitial }}</span>
          <span>
            <strong>{{ connection?.owner || '我的空间' }}</strong>
            <small>
              {{ connection ? 'GitHub Gist 已连接' : '让数字生活井井有条' }}
            </small>
          </span>
          <span class="profile-status" />
        </div>
      </div>
    </aside>
    <div class="main-shell">
      <header class="topbar">
        <div class="breadcrumb">
          <button
            class="icon-button mobile-menu"
            aria-label="打开导航"
            @click="sidebarOpen = true"
          >
            <AppIcon name="menu" />
          </button>
          <span class="breadcrumb-home">工作空间</span>
          <AppIcon class="breadcrumb-chevron" name="chevron" :size="13" />
          <strong>{{ pageTitle }}</strong>
        </div>
        <div class="topbar-actions">
          <span class="connection-state">
            <span :class="{ connected: connection }" />
            {{
              connection
                ? dirty
                  ? '有未发布的修改'
                  : '已与 Gist 同步'
                : '本地草稿模式'
            }}
          </span>
          <span class="topbar-divider" />
          <ThemeToggle />
          <button
            class="icon-button notification-button"
            aria-label="查看到期提醒"
            @click="navigate('reminders')"
          >
            <AppIcon name="bell" :size="19" />
            <i v-if="reminders.length" />
          </button>
          <button
            class="small-avatar"
            aria-label="打开清单设置"
            @click="openSettings"
          >
            {{ avatarInitial }}
          </button>
        </div>
      </header>
      <main class="main-content">
        <div class="undo-bar">
          <button class="text-button" :disabled="!canUndo" aria-label="撤销" title="撤销 (Ctrl+Z)" @click="doUndo"><AppIcon name="undo" :size="16" />撤销</button>
          <button class="text-button" :disabled="!canRedo" aria-label="重做" title="重做 (Ctrl+Shift+Z)" @click="doRedo"><AppIcon name="sync" :size="16" />重做</button>
          <span v-if="!canUndo && !canRedo" class="undo-hint">修改草稿后可撤销</span>
        </div>
        <div class="page-heading">
          <div>
            <div class="eyebrow">
              {{ formattedToday }}
              <span>把生活整理成喜欢的样子</span>
            </div>
            <h1>
              {{ page === 'overview' ? '所有拥有，心中有数。' : pageTitle }}
              <span v-if="page === 'overview'" class="heading-dot">✳</span>
            </h1>
            <p>
              {{
                page === 'overview'
                  ? '站点、订阅、设备与账户，你的数字生活都在这里。'
                  : page === 'reminders'
                    ? '查看未来 30 天及已经到期的条目，给重要的事留一点提前量。'
                    : {
                        all: '整理所有条目，让每一份拥有都有迹可循。',
                        site: '留住每一个网址，记录站点的使用状态。',
                        subscription:
                          '管理订阅、eSIM 和续费日期，让每一笔花费都有数。',
                        device: '记录你的设备、配置，以及一起走过的时间。',
                        bank: '记录持有的银行账户与卡片，不必记下敏感信息。',
                      }[page]
              }}
            </p>
          </div>
          <div class="heading-actions">
            <button class="button button-secondary" @click="exportMarkdownFile">
              <AppIcon name="book" :size="16" />
              <span>Markdown</span>
            </button>
            <button class="button button-secondary" @click="exportCsvFile">
              <AppIcon name="download" :size="16" />
              <span>CSV</span>
            </button>
            <button class="button button-secondary" @click="openJson()">
              <AppIcon name="code" :size="16" />
              <span>JSON 数据</span>
            </button>
            <button class="button button-primary" @click="edit()">
              <AppIcon name="plus" :size="18" />
              添加条目
            </button>
          </div>
        </div>
        <div v-if="storageError" class="storage-alert" role="alert">
          <AppIcon name="alert" />
          {{ storageError }}
          <button @click="exportJson">导出备份</button>
        </div>
        <div v-if="isDemo" class="demo-banner">
          <span class="demo-label">示例空间</span>
          <span>先逛逛，看看你的数字生活可以怎样整理。</span>
          <button @click="clearDemo">
            创建我的清单
            <AppIcon name="arrow" :size="14" />
          </button>
        </div>
        <template v-if="page === 'overview'">
          <section v-if="costGroups.length" class="cost-panel" aria-label="费用概览">
            <div class="cost-panel-heading">
              <h2><AppIcon name="bank" :size="18" />月度费用概览</h2>
              <button class="text-button" @click="exportCostsFile"><AppIcon name="download" :size="15" />导出费用 CSV</button>
            </div>
            <div class="cost-groups">
              <div v-for="group in costGroups" :key="group.currency" class="cost-group">
                <div class="cost-group-total">
                  <span class="cost-currency">{{ group.currency }}</span>
                  <strong>{{ group.monthly.toFixed(2) }}</strong>
                  <small>月均</small>
                </div>
                <div class="cost-bars">
                  <div
                    v-for="item in group.entries.slice().sort((a, b) => b.monthly - a.monthly).slice(0, 6)"
                    :key="item.entry.id"
                    class="cost-bar-row"
                  >
                    <span class="cost-bar-name">{{ item.entry.name }}</span>
                    <div class="cost-bar-track"><div class="cost-bar-fill" :style="{ width: `${Math.max(6, (item.monthly / group.monthly) * 100)}%` }" /></div>
                    <span class="cost-bar-value">{{ costSymbols[group.currency as keyof typeof costSymbols] }}{{ item.monthly.toFixed(2) }}</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
          <section class="stats-grid" aria-label="分类统计">
            <button
              v-for="category in categories"
              :key="category"
              class="stat-card"
              :class="`stat-${category}`"
              @click="navigate(category)"
            >
              <div class="stat-heading">
                <span>
                  {{
                    {
                      site: '我的站点',
                      subscription: '订阅服务',
                      device: '我的设备',
                      bank: '银行卡',
                    }[category]
                  }}
                </span>
                <span class="stat-icon">
                  <AppIcon :name="category" :size="20" />
                </span>
              </div>
              <div class="stat-number">
                {{ counts[category] }}
                <span>
                  {{
                    {
                      site: '个站点',
                      subscription: '项订阅',
                      device: '台设备',
                      bank: '张卡片',
                    }[category]
                  }}
                </span>
              </div>
              <div class="stat-foot">
                <span v-if="category === 'site'">
                  <i class="dot dot-green" />
                  {{
                    registry.items.filter(
                      (entry) =>
                        entry.category === 'site' && entry.status === 'active',
                    ).length
                  }}
                  个使用中
                </span>
                <span v-else-if="category === 'subscription'">
                  <i class="dot dot-amber" />
                  {{
                    reminders.filter(
                      (entry) => entry.category === 'subscription',
                    ).length
                  }}
                  项需要留意
                </span>
                <span v-else-if="category === 'device'">
                  陪你工作，也陪你生活
                </span>
                <span v-else>每一份持有，清楚记录</span>
                <AppIcon name="upRight" :size="15" />
              </div>
            </button>
          </section>
          <section class="overview-panels">
            <div class="panel reminder-panel">
              <div class="panel-heading">
                <h2>
                  <AppIcon name="clock" :size="19" />
                  近期到期
                  <span class="count-badge">{{ reminders.length }}</span>
                </h2>
                <button class="text-button" @click="navigate('reminders')">
                  查看全部
                  <AppIcon name="chevron" :size="14" />
                </button>
              </div>
              <div v-if="reminders.length" class="reminder-list">
                <div
                  v-for="entry in reminders.slice(0, 3)"
                  :key="entry.id"
                  class="reminder-row"
                >
                  <span class="entry-logo" :class="`logo-${entry.category}`">
                    <AppIcon :name="entryIcon(entry)" :size="20" />
                  </span>
                  <div class="reminder-name">
                    <strong>{{ entry.name }}</strong>
                    <span>
                      {{ entry.provider || categoryLabels[entry.category] }}
                      <i />
                      {{ displayDate(entry.expiresOn) }}
                    </span>
                  </div>
                  <span
                    class="due-badge"
                    :class="{ overdue: dueInfo(entry, today)?.overdue }"
                  >
                    {{ dueInfo(entry, today)?.label }}
                  </span>
                  <button
                    class="icon-button reminder-edit"
                    :aria-label="`快速续费 ${entry.name}`"
                    title="快速记录续费"
                    @click="renew(entry)"
                  >
                    <AppIcon name="sync" :size="16" />
                  </button>
                </div>
              </div>
              <div v-else class="mini-empty">
                <span class="mini-empty-icon">
                  <AppIcon name="checks" :size="25" />
                </span>
                <strong>暂时没有需要操心的事</strong>
                <p>设置到期日后，会在这里提前提醒你。</p>
              </div>
              <div class="reminder-panel-foot">
                <AppIcon name="bell" :size="14" />
                <span>按每个条目设置的提前天数提醒</span>
                <button @click="exportCalendar">
                  导出日历
                  <AppIcon name="upRight" :size="12" />
                </button>
              </div>
            </div>
            <div class="panel sync-panel">
              <div class="panel-heading">
                <h2>
                  <AppIcon name="github" :size="19" />
                  Gist 同步
                </h2>
                <span class="tiny-label" :class="{ 'tiny-green': connection }">
                  {{ connection ? '已连接' : '未连接' }}
                </span>
              </div>
              <div class="sync-body">
                <div class="sync-visual" aria-hidden="true">
                  <span class="sync-source">
                    <span class="mini-brand">
                      <i />
                      <i />
                      <i />
                      <b>+</b>
                    </span>
                  </span>
                  <span class="sync-dotted" />
                  <span class="sync-target">
                    <AppIcon name="github" :size="24" />
                  </span>
                  <span class="sync-dotted" />
                  <span class="sync-end">
                    <AppIcon name="site" :size="21" />
                  </span>
                </div>
                <h3>
                  {{ connection ? registry.title : '一份清单，连接所有项目' }}
                </h3>
                <p>
                  {{
                    connection
                      ? `${connection.owner} / ${connection.filename}`
                      : '把清单发布为 JSON，通过固定链接随处读取。'
                  }}
                </p>
              </div>
              <button
                v-if="!connection"
                class="gist-connect-button"
                @click="openConnect()"
              >
                <AppIcon name="link" :size="15" />
                连接 GitHub Gist
                <AppIcon name="arrow" :size="15" />
              </button>
              <div v-else class="connected-actions">
                <button
                  class="button button-secondary"
                  :disabled="busy"
                  @click="sync"
                >
                  <AppIcon name="sync" :size="15" />
                  拉取
                </button>
                <button
                  class="button button-primary"
                  :disabled="busy"
                  @click="preparePublish"
                >
                  <AppIcon name="upload" :size="15" />
                  {{ dirty ? '发布修改' : '查看发布' }}
                </button>
                <button
                  class="icon-button"
                  aria-label="复制固定 JSON 地址"
                  @click="copy(urls!.raw)"
                >
                  <AppIcon name="copy" :size="16" />
                </button>
              </div>
            </div>
          </section>
        </template>
        <div v-if="page === 'reminders'" class="reminder-summary">
          <span class="summary-icon">
            <AppIcon name="calendar" :size="28" />
          </span>
          <div>
            <h2>
              {{
                reminders.length
                  ? `${reminders.length} 项需要你留意`
                  : '所有事情，都在计划之中'
              }}
            </h2>
            <p>到期日是记录的续费时间；自动续费也会保留提醒。</p>
          </div>
          <button class="button button-secondary" @click="exportCalendar">
            <AppIcon name="download" :size="16" />
            导出日历提醒
          </button>
        </div>
        <section class="collection-section" aria-label="条目清单">
          <div class="collection-heading">
            <h2>
              {{
                page === 'overview' || page === 'all' ? '我的清单' : pageTitle
              }}
              <span>
                {{
                  registry.items.filter(
                    (entry) =>
                      activeCategory === 'all' ||
                      entry.category === activeCategory,
                  ).length
                }}
              </span>
            </h2>
            <div class="collection-heading-actions">
              <span v-if="page === 'subscription'" class="monthly-cost">
                月均 · {{ monthlyCosts }}
              </span>
              <button class="text-button" @click="exportJson">
                <AppIcon name="download" :size="15" />
                导出 JSON
              </button>
            </div>
          </div>
          <div
            v-if="page === 'overview' || page === 'all' || page === 'reminders'"
            class="category-tabs"
            aria-label="筛选分类"
          >
            <button
              :class="{ active: selectedCategory === 'all' }"
              @click="selectedCategory = 'all'"
            >
              全部条目
              <span>{{ registry.items.length }}</span>
            </button>
            <button
              v-for="category in categories"
              :key="category"
              :class="{ active: selectedCategory === category }"
              @click="selectedCategory = category"
            >
              <AppIcon :name="category" :size="15" />
              {{ categoryLabels[category] }}
              <span>{{ counts[category] }}</span>
            </button>
          </div>
          <div class="collection-toolbar">
            <div class="search-field">
              <AppIcon name="search" :size="17" />
              <input
                ref="searchInput"
                v-model="query"
                aria-label="搜索条目"
                placeholder="搜索名称、标签或服务商…"
              />
              <kbd>⌘ K</kbd>
              <button
                v-if="query"
                class="icon-button"
                aria-label="清空搜索"
                @click="query = ''"
              >
                <AppIcon name="close" :size="14" />
              </button>
            </div>
            <div class="toolbar-controls">
              <label class="filter-select">
                <AppIcon name="settings" :size="15" />
                <select v-model="statusFilter" aria-label="筛选状态">
                  <option value="all">全部状态</option>
                  <option value="active">使用中</option>
                  <option value="paused">已停用</option>
                  <option value="archived">已归档</option>
                  <option value="due">即将到期</option>
                </select>
                <AppIcon name="down" :size="12" />
              </label>
              <label class="filter-select sort-select">
                <AppIcon name="sort" :size="15" />
                <select v-model="sortBy" aria-label="排列顺序">
                  <option value="recent">最近更新</option>
                  <option value="order">自定义排序</option>
                  <option value="name">名称排序</option>
                  <option value="expiry">到期时间</option>
                </select>
              </label>
              <div class="view-switch" aria-label="显示方式">
                <button
                  :class="{ selected: view === 'list' }"
                  aria-label="列表视图"
                  :aria-pressed="view === 'list'"
                  @click="view = 'list'"
                >
                  <AppIcon name="list" :size="17" />
                </button>
                <button
                  :class="{ selected: view === 'grid' }"
                  aria-label="卡片视图"
                  :aria-pressed="view === 'grid'"
                  @click="view = 'grid'"
                >
                  <AppIcon name="grid" :size="16" />
                </button>
              </div>
            </div>
          </div>
          <div
            v-if="visibleItems.length && view === 'list'"
            class="table-wrapper"
          >
            <table class="entries-table">
              <thead>
                <tr>
                  <th class="select-cell">
                    <input
                      type="checkbox"
                      class="row-check"
                      :checked="visibleItems.length > 0 && visibleItems.every((entry) => selected.has(entry.id))"
                      aria-label="选择全部可见条目"
                      @change="visibleItems.length && visibleItems.every((entry) => selected.has(entry.id)) ? clearSelection() : selectAllVisible()"
                    />
                  </th>
                  <th>名称</th>
                  <th>分类</th>
                  <th>状态</th>
                  <th>
                    {{ page === 'device' ? '型号 / 配置' : '到期 / 续费' }}
                  </th>
                  <th>标签</th>
                  <th><span class="sr-only">操作</span></th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="entry in visibleItems"
                  :key="entry.id"
                  :class="{ 'row-selected': selected.has(entry.id), 'row-dragging': dragId === entry.id, 'row-drop-target': dropTarget === entry.id }"
                  :draggable="sortBy === 'order'"
                  @dragstart="onDragStart(entry.id)"
                  @dragover.prevent="sortBy === 'order' && onDragOver(entry.id)"
                  @drop.prevent="sortBy === 'order' && onDrop(entry.id)"
                  @dragend="dragId = null; dropTarget = null"
                >
                  <td class="select-cell">
                    <input
                      type="checkbox"
                      class="row-check"
                      :checked="selected.has(entry.id)"
                      :aria-label="`选择 ${entry.name}`"
                      @change="toggleSelect(entry.id)"
                    />
                  </td>
                  <td>
                    <button class="entry-name-button" @click="edit(entry)">
                      <span
                        class="entry-logo"
                        :class="`logo-${entry.category}`"
                      >
                        <AppIcon :name="entryIcon(entry)" :size="20" />
                      </span>
                      <span class="entry-name">
                        <strong>
                          {{ entry.name }}
                          <AppIcon v-if="entry.url" name="upRight" :size="12" />
                        </strong>
                        <small>
                          {{
                            hostname(entry.url) ||
                            entry.model ||
                            entry.provider ||
                            '未设置服务商'
                          }}
                        </small>
                      </span>
                    </button>
                  </td>
                  <td>
                    <span class="category-cell">
                      <AppIcon :name="entry.category" :size="14" />
                      {{ categoryLabels[entry.category] }}
                    </span>
                  </td>
                  <td>
                    <span
                      class="status-badge"
                      :class="`status-${entry.status}`"
                    >
                      <i />
                      {{ statusLabels[entry.status] }}
                    </span>
                  </td>
                  <td>
                    <template v-if="page === 'device'">
                      <span class="date-cell">{{ entry.model || '—' }}</span>
                    </template>
                    <template v-else-if="entry.expiresOn">
                      <span
                        class="date-cell"
                        :class="{
                          'date-warning': dueInfo(entry, today)?.urgent,
                          'date-overdue': dueInfo(entry, today)?.overdue,
                        }"
                      >
                        {{ entry.expiresOn }}
                        <span
                          v-if="entry.autoRenew"
                          class="auto-renew"
                          title="已开启自动续费"
                        >
                          <AppIcon name="sync" :size="12" />
                        </span>
                      </span>
                      <small v-if="entry.cost !== null" class="cost-cell">
                        {{ displayCost(entry) }}
                      </small>
                    </template>
                    <span v-else class="muted-dash">—</span>
                  </td>
                  <td>
                    <div class="tag-list">
                      <span
                        v-for="tag in entry.tags.slice(0, 2)"
                        :key="tag"
                        class="tag"
                      >
                        {{ tag }}
                      </span>
                      <span v-if="entry.tags.length > 2" class="tag">
                        +{{ entry.tags.length - 2 }}
                      </span>
                      <span v-if="!entry.tags.length" class="muted-dash">
                        —
                      </span>
                    </div>
                  </td>
                  <td class="row-action-cell">
                    <div class="entry-menu-wrap">
                      <button
                        class="icon-button row-menu-button"
                        :aria-label="`${entry.name}的更多操作`"
                        :aria-expanded="contextMenu === entry.id"
                        @click.stop="
                          contextMenu =
                            contextMenu === entry.id ? null : entry.id
                        "
                      >
                        <AppIcon name="more" :size="19" />
                      </button>
                      <div
                        v-if="contextMenu === entry.id"
                        class="dropdown-menu"
                        @click.stop
                      >
                        <button @click="edit(entry)">
                          <AppIcon name="edit" :size="15" />
                          编辑条目
                        </button>
                        <a
                          v-if="safeUrl(entry.url)"
                          :href="safeUrl(entry.url)"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <AppIcon name="external" :size="15" />
                          访问链接
                        </a>
                        <button v-if="entry.expiresOn" @click="renew(entry)">
                          <AppIcon name="sync" :size="15" />
                          记录续费
                        </button>
                        <button class="danger-text" @click="removeEntry(entry)">
                          <AppIcon name="trash" :size="15" />
                          删除条目
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else-if="visibleItems.length" class="entries-grid">
            <article
              v-for="entry in visibleItems"
              :key="entry.id"
              class="entry-card"
            >
              <div class="entry-card-top">
                <span class="entry-logo" :class="`logo-${entry.category}`">
                  <AppIcon :name="entryIcon(entry)" :size="23" />
                </span>
                <span class="status-badge" :class="`status-${entry.status}`">
                  <i />
                  {{ statusLabels[entry.status] }}
                </span>
                <button
                  class="icon-button"
                  :aria-label="`编辑 ${entry.name}`"
                  @click="edit(entry)"
                >
                  <AppIcon name="edit" :size="16" />
                </button>
              </div>
              <button class="entry-card-title" @click="edit(entry)">
                {{ entry.name }}
              </button>
              <span class="entry-card-provider">
                {{ entry.provider || categoryLabels[entry.category] }}
                <span v-if="entry.model">· {{ entry.model }}</span>
              </span>
              <p>
                {{ entry.description || '还没有备注，记录一点有用的信息吧。' }}
              </p>
              <div class="tag-list">
                <span
                  v-for="tag in entry.tags.slice(0, 3)"
                  :key="tag"
                  class="tag"
                >
                  {{ tag }}
                </span>
              </div>
              <div class="entry-card-foot">
                <span
                  v-if="entry.expiresOn"
                  :class="{ 'date-warning': dueInfo(entry, today)?.urgent }"
                >
                  <AppIcon name="calendar" :size="13" />
                  {{ displayDate(entry.expiresOn) }}
                </span>
                <span v-else>
                  <AppIcon :name="entry.category" :size="13" />
                  {{ categoryLabels[entry.category] }}
                </span>
                <a
                  v-if="safeUrl(entry.url)"
                  :href="safeUrl(entry.url)"
                  target="_blank"
                  rel="noopener noreferrer"
                  :aria-label="`访问 ${entry.name}`"
                >
                  <AppIcon name="upRight" :size="17" />
                </a>
                <button
                  v-else
                  class="icon-button"
                  :aria-label="`删除 ${entry.name}`"
                  @click="removeEntry(entry)"
                >
                  <AppIcon name="trash" :size="14" />
                </button>
              </div>
            </article>
          </div>
          <div v-else class="empty-state">
            <span class="empty-icon">
              <AppIcon
                :name="query || statusFilter !== 'all' ? 'search' : 'inbox'"
                :size="34"
              />
            </span>
            <h3>
              {{
                query || statusFilter !== 'all'
                  ? '没有找到匹配的条目'
                  : page === 'reminders'
                    ? '近期没有到期条目'
                    : '从第一份记录开始'
              }}
            </h3>
            <p>
              {{
                query || statusFilter !== 'all'
                  ? '换个关键词，或试着调整筛选条件。'
                  : page === 'reminders'
                    ? '设置到期日期后，会在这里显示。'
                    : '一个站点、一项订阅，或者每天陪伴你的设备。'
              }}
            </p>
            <button
              v-if="query || statusFilter !== 'all'"
              class="button button-secondary"
              @click="query = ''; statusFilter = 'all'"
            >
              清除筛选
            </button>
            <button
              v-else-if="page !== 'reminders'"
              class="button button-primary"
              @click="edit()"
            >
              <AppIcon name="plus" :size="16" />
              添加第一条记录
            </button>
          </div>
          <div v-if="totalSelected" class="batch-bar" role="toolbar" aria-label="批量操作">
            <span class="batch-count">已选 {{ totalSelected }} 项</span>
            <button class="batch-button" @click="selectAllVisible">全选当前筛选</button>
            <button class="batch-button" @click="batchStatus('active')">设为使用中</button>
            <button class="batch-button" @click="batchStatus('paused')">设为已停用</button>
            <button class="batch-button" @click="batchStatus('archived')">设为已归档</button>
            <span class="batch-tag-wrap">
              <input v-model="batchTagInput" maxlength="32" placeholder="添加标签…" aria-label="为所选条目添加标签" @keydown.enter="applyBatchTag" />
              <button class="batch-button" :disabled="!batchTagInput.trim()" @click="applyBatchTag">添加</button>
            </span>
            <button class="batch-button danger" @click="batchDelete">删除所选</button>
            <button class="batch-button" @click="clearSelection">取消选择</button>
          </div>
          <div class="collection-footer">
            <span>
              共 {{ visibleItems.length }} 个条目
              <span v-if="page !== 'reminders'">
                · {{ activeCount }} 个使用中
              </span>
            </span>
            <span>
              <AppIcon name="shield" :size="13" />
              {{ isDemo ? '示例数据，尚未发布' : '草稿保存在此浏览器' }}
            </span>
          </div>
        </section>
        <footer class="page-footer">
          <span>少一点散落，多一点井然。</span>
          <button @click="openJson('integrate')">
            <AppIcon name="code" :size="14" />
            为你的其他项目提供 JSON
            <AppIcon name="upRight" :size="13" />
          </button>
        </footer>
      </main>
    </div>
    <EntryEditor
      v-if="editorOpen"
      :entry="editedEntry"
      :category="activeCategory === 'all' ? undefined : activeCategory"
      @close="editorOpen = false"
      @save="saveEntry"
    />
    <AppModal
      v-if="modal === 'connect'"
      title="连接你的 GitHub Gist"
      @close="closeModal"
    >
      <div class="modal-body">
        <p class="modal-description">
          用一份公开 JSON 保存清单，让其他项目通过固定地址读取。
        </p>
        <div class="segmented-tabs">
          <button
            :class="{ active: connectMode === 'existing' }"
            :disabled="busy"
            @click="connectMode = 'existing'; modalError = ''"
          >
            连接已有 Gist
          </button>
          <button
            :class="{ active: connectMode === 'create' }"
            :disabled="busy || isDemo"
            @click="connectMode = 'create'; modalError = ''"
          >
            创建公开 Gist
          </button>
        </div>
        <form class="entry-form" @submit.prevent="connect">
          <label v-if="connectMode === 'existing'" class="field">
            Gist 地址或 ID
            <input
              v-model="gistInput"
              autofocus
              required
              :disabled="busy"
              placeholder="https://gist.github.com/你的用户名/…"
            />
          </label>
          <label class="field">
            JSON 文件名
            <input
              v-model="filenameInput"
              required
              :disabled="busy"
              maxlength="100"
              placeholder="registry.json"
            />
          </label>
          <label class="field">
            GitHub Personal Access Token
            <small>
              {{ connectMode === 'existing' ? '只读时可不填' : '创建时必填' }}
            </small>
            <input
              v-model="token"
              type="password"
              autocomplete="off"
              spellcheck="false"
              :disabled="busy"
              :required="connectMode === 'create'"
              placeholder="github_pat_… 或 ghp_…"
            />
            <span class="field-hint">
              Fine-grained Token 需 Gists 读写权限；Classic Token 需 gist
              scope。
            </span>
          </label>
          <p class="field-hint">成功连接后，Token 将用管理密码加密保存。明文仅在本次解锁期间使用。</p>
          <div class="inline-note">
            <AppIcon name="shield" :size="17" />
            <span>
              Token 仅向 GitHub API 发送，不会写入 JSON 或 Gist。{{
                connectMode === 'create'
                  ? `将公开发布当前 ${registry.items.length} 个条目，可在 JSON 数据中预览。`
                  : '连接后，将以远端 JSON 替换当前草稿。'
              }}
            </span>
          </div>
          <p v-if="modalError" class="form-error" role="alert">
            {{ modalError }}
          </p>
          <div class="modal-actions">
            <button
              class="button button-secondary"
              type="button"
              :disabled="busy"
              @click="closeModal"
            >
              取消
            </button>
            <button
              class="button button-primary"
              type="submit"
              :disabled="busy"
            >
              <AppIcon
                :name="
                  busy ? 'loader' : connectMode === 'create' ? 'upload' : 'link'
                "
                :class="{ spinning: busy }"
                :size="16"
              />
              {{
                busy
                  ? '正在连接…'
                  : connectMode === 'create'
                    ? '创建并发布公开 Gist'
                    : '连接并读取清单'
              }}
            </button>
          </div>
        </form>
      </div>
    </AppModal>
    <AppModal
      v-if="modal === 'json'"
      title="JSON 数据与项目接入"
      wide
      @close="closeModal"
    >
      <div class="modal-body">
        <div class="segmented-tabs">
          <button
            :class="{ active: jsonTab === 'preview' }"
            @click="jsonTab = 'preview'; modalError = ''"
          >
            JSON 预览
          </button>
          <button
            :class="{ active: jsonTab === 'import' }"
            @click="jsonTab = 'import'; modalError = ''"
          >
            导入数据
          </button>
          <button
            :class="{ active: jsonTab === 'integrate' }"
            @click="jsonTab = 'integrate'; modalError = ''"
          >
            项目接入
          </button>
        </div>
        <template v-if="jsonTab === 'preview'">
          <p class="modal-description">
            即将发布的数据，只有清单本身。共
            {{ registry.items.length }} 个条目，schemaVersion 1。
          </p>
          <pre
            class="code-block json-preview"
          ><code>{{ jsonContent }}</code></pre>
          <div class="modal-actions">
            <button class="button button-secondary" @click="copy(jsonContent)">
              <AppIcon name="copy" :size="16" />
              复制 JSON
            </button>
            <button class="button button-primary" @click="exportJson">
              <AppIcon name="download" :size="16" />
              下载 JSON
            </button>
          </div>
        </template>
        <template v-else-if="jsonTab === 'import'">
          <p class="modal-description">
            上传或粘贴 registry JSON。导入会替换草稿，发布后才会更新 Gist。
          </p>
          <input
            ref="fileInput"
            class="sr-only"
            type="file"
            accept="application/json,.json,.txt"
            @change="readFile"
          />
          <button class="file-upload" @click="fileInput?.click()">
            <AppIcon name="upload" :size="23" />
            <strong>选择 JSON 文件</strong>
            <span>支持 schemaVersion 1 · 最大 1 MB</span>
          </button>
          <label class="field">
            或粘贴 JSON
            <textarea
              v-model="importText"
              class="code-input"
              rows="10"
              spellcheck="false"
              placeholder='{"schemaVersion": 1, "title": "我的公开清单", "items": []}'
            />
          </label>
          <p v-if="modalError" class="form-error" role="alert">
            {{ modalError }}
          </p>
          <div class="modal-actions">
            <button class="button button-secondary" @click="closeModal">
              取消
            </button>
            <button
              class="button button-primary"
              :disabled="!importText.trim()"
              @click="applyImport"
            >
              <AppIcon name="json" :size="16" />
              校验并导入草稿
            </button>
          </div>
        </template>
        <template v-else>
          <p class="modal-description">
            其他项目无需 Token 即可读取公开 Gist。请使用不带提交版本号的 Raw
            地址。
          </p>
          <div class="connection-url">
            <label>固定 JSON 地址</label>
            <div>
              <code>{{ urls?.raw || '连接 Gist 后生成固定地址' }}</code>
              <button
                class="icon-button"
                :disabled="!urls"
                aria-label="复制固定 JSON 地址"
                @click="copy(urls!.raw)"
              >
                <AppIcon name="copy" :size="16" />
              </button>
            </div>
          </div>
          <pre
            class="code-block integration-code"
          ><code>{{ consumerCode }}</code></pre>
          <div class="inline-note">
            <AppIcon name="clock" :size="16" />
            <span>
              Raw 地址可能有短暂缓存。需要确认最新内容时，读取 GitHub API 的
              files[文件名].content；注意处理 truncated 和请求额度。
            </span>
          </div>
          <div class="modal-actions">
            <a
              v-if="urls"
              :href="urls.gist"
              class="button button-secondary"
              target="_blank"
              rel="noopener noreferrer"
            >
              <AppIcon name="external" :size="16" />
              打开 Gist
            </a>
            <button class="button button-primary" @click="copy(consumerCode)">
              <AppIcon name="copy" :size="16" />
              复制接入代码
            </button>
          </div>
        </template>
      </div>
    </AppModal>
    <AppModal
      v-if="modal === 'publish'"
      title="发布到公开 Gist"
      @close="closeModal"
    >
      <div class="modal-body">
        <div class="publish-summary">
          <span class="publish-icon"><AppIcon name="upload" :size="26" /></span>
          <h3>让所有项目，读到同一份清单。</h3>
          <p>
            将 {{ registry.items.length }} 个条目更新到
            <strong>{{ connection?.filename }}</strong>
            ，Gist ID 和订阅地址保持不变。
          </p>
        </div>
        <div class="inline-note">
          <AppIcon name="eye" :size="17" />
          <span>
            这是公开发布。请确认内容中没有卡号、账号凭据或其他不希望公开的信息。
          </span>
        </div>
        <label class="field">
          GitHub Token
          <input
            v-model="token"
            type="password"
            autocomplete="off"
            :disabled="busy"
            placeholder="具有 Gists 写入权限的 Token"
          />
        </label>
        <p class="field-hint">发布成功后加密保存 Token。退出后台会清除内存中的明文凭据。</p>
        <p v-if="modalError" class="form-error" role="alert">
          {{ modalError }}
        </p>
        <label v-if="conflictDetected" class="checkbox-field conflict-confirm">
          <input v-model="forcePublish" type="checkbox" :disabled="busy" />
          <span>已确认覆盖其他地方的新修改</span>
        </label>
        <div class="modal-actions">
          <button
            class="button button-secondary"
            :disabled="busy"
            @click="openJson()"
          >
            检查 JSON
          </button>
          <button
            class="button button-primary"
            :disabled="
              busy || !token.trim() || (conflictDetected && !forcePublish)
            "
            @click="publish"
          >
            <AppIcon
              :name="busy ? 'loader' : 'upload'"
              :class="{ spinning: busy }"
              :size="16"
            />
            {{
              busy ? '正在发布…' : forcePublish ? '覆盖并发布' : '确认公开发布'
            }}
          </button>
        </div>
      </div>
    </AppModal>
    <AppModal v-if="modal === 'settings'" title="清单设置" @close="closeModal">
      <form class="modal-body entry-form" @submit.prevent="saveSettings">
        <label class="field">
          清单名称
          <input v-model="titleInput" maxlength="100" autofocus required />
        </label>
        <div class="settings-section">
          <h3>GitHub Gist</h3>
          <p>
            {{
              connection
                ? `已连接 ${connection.owner} / ${connection.filename}`
                : '尚未连接。连接后即可把草稿发布到固定地址。'
            }}
          </p>
          <button
            v-if="!connection"
            type="button"
            class="button button-secondary"
            @click="openConnect()"
          >
            <AppIcon name="link" :size="16" />
            连接 Gist
          </button>
          <button
            v-else
            type="button"
            class="text-button danger-text"
            @click="disconnect"
          >
            <AppIcon name="unplug" :size="15" />
            断开连接并清除 Token
          </button>
        </div>
        <label class="field">
          用于发布的 Token
          <input
            v-model="token"
            type="password"
            autocomplete="off"
            placeholder="可留空，发布时再填写"
          />
        </label>
        <SiteAccessSettings :connection="connection" />
        <div class="settings-section">
          <h3>本地数据</h3>
          <p>
            草稿保存在当前浏览器，跨设备使用时请先发布到
            Gist。页面关闭后不会自动执行提醒，可导出日历接收系统通知。
          </p>
          <div class="settings-buttons">
            <button
              type="button"
              class="button button-secondary"
              @click="exportJson"
            >
              <AppIcon name="download" :size="15" />
              备份 JSON
            </button>
            <button
              type="button"
              class="button button-secondary"
              @click="exportCalendar"
            >
              <AppIcon name="calendar" :size="15" />
              导出日历
            </button>
          </div>
        </div>
        <p v-if="modalError" class="form-error" role="alert">
          {{ modalError }}
        </p>
        <div class="modal-actions">
          <button
            type="button"
            class="button button-secondary"
            @click="closeModal"
          >
            取消
          </button>
          <button type="submit" class="button button-primary" :disabled="busy">保存设置</button>
        </div>
      </form>
    </AppModal>
    <AppModal
      v-if="modal === 'confirm'"
      :title="confirmation.title"
      @close="closeModal"
    >
      <div class="modal-body">
        <p class="confirmation-message">{{ confirmation.message }}</p>
        <div class="modal-actions">
          <button class="button button-secondary" @click="closeModal">
            取消
          </button>
          <button
            class="button"
            :class="confirmation.danger ? 'button-danger' : 'button-primary'"
            @click="runConfirmed"
          >
            {{ confirmation.actionLabel }}
          </button>
        </div>
      </div>
    </AppModal>
    <AppModal
      v-if="modal === 'help'"
      title="从一份清单开始"
      @close="closeModal"
    >
      <div class="modal-body">
        <div class="guide-step">
          <span>01</span>
          <div>
            <h3>整理你的拥有</h3>
            <p>
              创建空白清单，添加站点、订阅、设备和银行名称。用到期日和提前提醒，记录下一次续费。
            </p>
          </div>
        </div>
        <div class="guide-step">
          <span>02</span>
          <div>
            <h3>连接一个公开 Gist</h3>
            <p>
              填写 GitHub Token，可以创建或修改 Gist。公开 JSON 的读取不需要
              Token。
            </p>
          </div>
        </div>
        <div class="guide-step">
          <span>03</span>
          <div>
            <h3>把固定地址交给其他项目</h3>
            <p>
              在“JSON 数据 → 项目接入”中复制 Raw 地址。以后持续更新同一
              Gist、同一文件名。
            </p>
          </div>
        </div>
        <div class="guide-step">
          <span>04</span>
          <div>
            <h3>部署公开展示页</h3>
            <p>
              在“清单设置”中导出环境变量，保存到项目 .env 或托管平台，再重新构建部署。访客打开首页只能浏览，你可以通过管理入口输入密码修改。
            </p>
          </div>
        </div>
        <div class="inline-note">
          <AppIcon name="help" :size="18" />
          <span>
            “使用中”是你记录的状态。纯前端无法可靠跨域探测任意站点是否在线；自动监测需要外部定时任务更新
            JSON。
          </span>
        </div>
        <div class="modal-actions">
          <button class="button button-primary" @click="closeModal">
            明白了
          </button>
        </div>
      </div>
    </AppModal>
    <Transition name="toast">
      <div
        v-if="toast"
        class="toast-message"
        :class="{ 'toast-error': toast.error }"
        :role="toast.error ? 'alert' : 'status'"
      >
        <AppIcon :name="toast.error ? 'alert' : 'success'" :size="19" />
        <span>{{ toast.message }}</span>
        <button class="icon-button" aria-label="关闭提示" @click="toast = null">
          <AppIcon name="close" :size="15" />
        </button>
      </div>
    </Transition>
  </div>
</template>
