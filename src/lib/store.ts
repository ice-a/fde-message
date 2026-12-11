import { computed, ref, watch } from 'vue'
import { demoRegistry } from './demo'
import {
  emptyRegistry,
  parseRegistry,
  serializeRegistry,
} from './model'
import type { Registry } from './model'
import type { GistConnection } from './github'
import { isGistFilename } from './gist-file'

const STORAGE_KEY = 'wuji.registry.v1'
const HISTORY_LIMIT = 20

interface LocalState {
  registry: Registry
  connection: GistConnection | null
  demo: boolean
}

export type HistoryLabel =
  | 'delete'
  | 'import'
  | 'pull'
  | 'batch'
  | 'reorder'
  | 'connect'
  | 'fresh'

const historyLabels: Record<HistoryLabel, string> = {
  delete: '删除条目',
  import: '导入数据',
  pull: '拉取远端',
  batch: '批量操作',
  reorder: '拖动排序',
  connect: '连接 Gist',
  fresh: '清空清单',
}

interface HistorySnapshot {
  registry: Registry
  connection: GistConnection | null
  label: HistoryLabel
  at: string
}

const undoStack = ref<HistorySnapshot[]>([])
const redoStack = ref<HistorySnapshot[]>([])

function loadState(): LocalState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { registry: demoRegistry(), connection: null, demo: true }
    const saved = JSON.parse(raw)
    const registry = parseRegistry(JSON.stringify(saved.registry))
    const candidate = saved.connection
    const connection =
      candidate &&
      typeof candidate.id === 'string' &&
      /^[a-f\d]{5,64}$/i.test(candidate.id) &&
      typeof candidate.owner === 'string' &&
      /^[a-z\d-]+$/i.test(candidate.owner) &&
      isGistFilename(candidate.filename) &&
      typeof candidate.baseline === 'string' &&
      typeof candidate.syncedAt === 'string'
        ? (candidate as GistConnection)
        : null
    return { registry, connection, demo: saved.demo === true }
  } catch {
    return { registry: emptyRegistry(), connection: null, demo: false }
  }
}

const initial = loadState()
export const registry = ref<Registry>(initial.registry)
export const connection = ref<GistConnection | null>(initial.connection)
export const isDemo = ref(initial.demo)
export const storageError = ref('')
export const canUndo = computed(() => undoStack.value.length > 0)
export const canRedo = computed(() => redoStack.value.length > 0)
export const lastAction = computed(() =>
  undoStack.value.length
    ? historyLabels[undoStack.value[undoStack.value.length - 1]!.label]
    : '',
)

let baselineCache = ''
let baselineDirty = true

function baselineString(): string {
  const current = connection.value
  if (!current) return ''
  if (baselineDirty || baselineCache !== current.baseline) {
    try {
      baselineCache = JSON.stringify(parseRegistry(current.baseline))
    } catch {
      baselineCache = ''
    }
    baselineDirty = false
  }
  return baselineCache
}

export const dirty = computed(() => {
  if (!connection.value) return !isDemo.value && registry.value.items.length > 0
  return JSON.stringify(registry.value) !== baselineString()
})

export function pushHistory(label: HistoryLabel): void {
  undoStack.value = [
    ...undoStack.value.slice(-(HISTORY_LIMIT - 1)),
    {
      registry: JSON.parse(JSON.stringify(registry.value)) as Registry,
      connection: connection.value
        ? ({ ...connection.value } as GistConnection)
        : null,
      label,
      at: new Date().toISOString(),
    },
  ]
  redoStack.value = []
}

function applySnapshot(snapshot: HistorySnapshot, toRedo: boolean): void {
  if (toRedo) {
    redoStack.value = [
      ...redoStack.value,
      {
        registry: JSON.parse(JSON.stringify(registry.value)) as Registry,
        connection: connection.value
          ? ({ ...connection.value } as GistConnection)
          : null,
        label: snapshot.label,
        at: new Date().toISOString(),
      },
    ]
  } else {
    redoStack.value = [
      ...redoStack.value,
      snapshot,
    ]
  }
  registry.value = snapshot.registry
  connection.value = snapshot.connection
  isDemo.value = false
  baselineDirty = true
}

export function undo(): HistoryLabel | null {
  const snapshot = undoStack.value[undoStack.value.length - 1]
  if (!snapshot) return null
  undoStack.value = undoStack.value.slice(0, -1)
  applySnapshot(snapshot, false)
  return snapshot.label
}

export function redo(): HistoryLabel | null {
  const snapshot = redoStack.value[redoStack.value.length - 1]
  if (!snapshot) return null
  redoStack.value = redoStack.value.slice(0, -1)
  applySnapshot(snapshot, true)
  return snapshot.label
}

watch(
  [registry, connection, isDemo],
  () => {
    baselineDirty = true
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          registry: registry.value,
          connection: connection.value,
          demo: isDemo.value,
        }),
      )
      storageError.value = ''
    } catch {
      storageError.value = '浏览器未能保存草稿，请导出 JSON 备份。'
    }
  },
  { deep: true },
)

export function replaceRegistry(next: Registry): void {
  registry.value = parseRegistry(serializeRegistry(next))
  isDemo.value = false
}

export function reorderEntries(fromId: string, toId: string): boolean {
  const items = [...registry.value.items]
  const from = items.findIndex((entry) => entry.id === fromId)
  const to = items.findIndex((entry) => entry.id === toId)
  if (from < 0 || to < 0 || from === to) return false
  const [moved] = items.splice(from, 1)
  items.splice(to, 0, moved!)
  const stamp = new Date().toISOString()
  registry.value = {
    ...registry.value,
    items: items.map((entry, index) => ({
      ...entry,
      order: index + 1,
      updatedAt: entry.id === moved!.id ? stamp : entry.updatedAt,
    })),
    updatedAt: stamp,
  }
  return true
}

export function startFresh(): void {
  registry.value = emptyRegistry()
  connection.value = null
  isDemo.value = false
}
