import { computed, ref, watch } from 'vue'
import { demoRegistry } from './demo'
import { emptyRegistry, parseRegistry, serializeRegistry } from './model'
import type { Registry } from './model'
import type { GistConnection } from './github'
import { isGistFilename } from './gist-file'

const STORAGE_KEY = 'wuji.registry.v1'

interface LocalState {
  registry: Registry
  connection: GistConnection | null
  demo: boolean
}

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
export const dirty = computed(() => {
  if (!connection.value) return !isDemo.value && registry.value.items.length > 0
  try {
    return (
      JSON.stringify(registry.value) !==
      JSON.stringify(parseRegistry(connection.value.baseline))
    )
  } catch {
    return true
  }
})

watch(
  [registry, connection, isDemo],
  () => {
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

export function startFresh(): void {
  registry.value = emptyRegistry()
  connection.value = null
  isDemo.value = false
}
