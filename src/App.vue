<script setup lang="ts">
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PublicPage from './components/PublicPage.vue'
import AdminLogin from './components/AdminLogin.vue'
import AppIcon from './components/AppIcon.vue'
import { accessError, accessReady, isUnlocked, loadSiteAccess, lockAccess, siteConfig } from './lib/access'
import { demoRegistry } from './lib/demo'
import { loadGist } from './lib/github'
import type { GistConnection } from './lib/github'
import type { Registry } from './lib/model'

const AdminWorkspace = defineAsyncComponent(() => import('./AdminWorkspace.vue'))
const adminRoute = ref(location.hash === '#admin')
const publicRegistry = ref<Registry | null>(null)
const publicConnection = ref<GistConnection | null>(null)
const loading = ref(false)
const publicError = ref('')
const demo = ref(false)
let requestNumber = 0

function navigate() {
  adminRoute.value = location.hash === '#admin'
  if (!adminRoute.value) {
    lockAccess()
    if (accessReady.value) void refreshPublic()
  }
}

function exitAdmin() {
  lockAccess()
  location.hash = ''
}

async function refreshPublic() {
  const request = ++requestNumber
  loading.value = true
  publicError.value = ''
  publicRegistry.value = null
  publicConnection.value = null
  demo.value = !siteConfig.value.gistId
  if (demo.value) {
    publicRegistry.value = demoRegistry()
    loading.value = false
    return
  }
  try {
    const result = await loadGist(siteConfig.value.gistId, siteConfig.value.filename)
    if (request !== requestNumber) return
    publicRegistry.value = result.registry
    publicConnection.value = result.connection
  } catch (cause) {
    if (request === requestNumber) publicError.value = cause instanceof Error ? cause.message : '无法读取公开清单，请重试。'
  } finally {
    if (request === requestNumber) loading.value = false
  }
}

watch([accessReady, () => siteConfig.value.gistId, () => siteConfig.value.filename], () => {
  if (accessReady.value && !adminRoute.value) void refreshPublic()
})

onMounted(() => {
  window.addEventListener('hashchange', navigate)
  void loadSiteAccess()
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register(new URL('./sw.js', document.baseURI).href).catch(() => {})
  }
})
onBeforeUnmount(() => {
  requestNumber += 1
  lockAccess()
  window.removeEventListener('hashchange', navigate)
})
</script>

<template>
  <div v-if="accessError" class="access-state" role="alert">
    <div class="access-state-icon"><AppIcon name="alert" :size="28" /></div>
    <h1>站点配置暂不可用</h1>
    <p>{{ accessError }}</p>
    <button class="button button-primary" @click="loadSiteAccess">重新加载</button>
  </div>
  <div v-else-if="!accessReady" class="access-state" role="status">
    <AppIcon name="loader" class="spinning" :size="28" />
    <p>正在打开清单…</p>
  </div>
  <template v-else-if="adminRoute">
    <AdminWorkspace v-if="isUnlocked" @exit="exitAdmin" />
    <AdminLogin v-else />
  </template>
  <PublicPage v-else :registry="publicRegistry" :connection="publicConnection" :loading="loading" :error="publicError" :demo="demo" @refresh="refreshPublic" />
</template>
