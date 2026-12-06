<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { accessStorageError, adminToken, needsDeployment, siteConfig, updateAdminAccess } from '../lib/access'
import { downloadFile } from '../lib/calendar'
import { serializeSiteEnvironment } from '../lib/access-crypto'
import type { GistConnection } from '../lib/github'

const props = defineProps<{ connection: GistConnection | null }>()
const busy = ref(false)
const message = ref('')
const error = ref('')

async function exportConfig() {
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    await updateAdminAccess(props.connection, adminToken.value)
    downloadFile('wuji.env', serializeSiteEnvironment(siteConfig.value), 'application/octet-stream')
    message.value = '环境变量配置已下载。将 wuji.env 重命名为项目根目录的 .env，或将其中的变量填入托管平台，再重新构建部署。'
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '导出配置失败，请重试。'
  } finally { busy.value = false }
}

async function copyLink() {
  try {
    const url = new URL(location.href)
    url.hash = ''
    url.search = ''
    await navigator.clipboard.writeText(url.href)
    message.value = '已复制公开页地址。访客打开后只能浏览已发布的清单。'
  } catch { error.value = '无法复制，请直接复制浏览器地址栏中的地址，并移除 #admin。' }
}
</script>

<template>
  <section class="settings-section access-settings">
    <h3><AppIcon name="lock" :size="17" />公开页面与管理密码</h3>
    <div class="access-settings-status"><span class="live-dot"></span>{{ needsDeployment ? '配置已保存在本机，需部署后供其他设备使用' : '正在使用已部署的站点配置' }}</div>
    <p>首页向访客展示公开 Gist；后台入口为 <code>#admin</code>，输入密码才能编辑。密码加密的发布 Token 保存在站点配置中，退出后清除内存中的凭据。</p>
    <p v-if="!adminToken" class="access-settings-warning">尚未填写发布 Token。请先填写具有 Gists 读写权限的 Token，否则其他设备解锁后仍需补填才能发布。</p>
    <p>首次配置或更换 Gist、Token 后，导出环境变量并保存到项目根目录 <code>.env</code>，或填写到部署平台。导出内容使用 <code>WUJI_ADMIN_CONFIG</code> 保存加密凭据，不包含明文密码或 Token。</p>
    <p>也可在构建环境中设置 <code>WUJI_GIST_ID</code>、<code>WUJI_GIST_FILENAME</code>、<code>WUJI_ADMIN_PASSWORD</code> 和 <code>WUJI_GITHUB_TOKEN</code>，由构建过程自动生成加密配置。修改后需重新构建部署。</p>
    <div class="settings-buttons"><button type="button" class="button button-primary" :disabled="busy || (!connection && !siteConfig.gistId)" @click="exportConfig"><AppIcon :name="busy ? 'loader' : 'download'" :size="16" :class="{ spinning: busy }" />导出环境变量</button><button type="button" class="button button-secondary" @click="copyLink"><AppIcon name="link" :size="16" />复制公开页地址</button></div>
    <p v-if="!connection && !siteConfig.gistId" class="field-hint">先连接或创建公开 Gist，再导出环境变量。</p>
    <p v-if="accessStorageError" class="form-error" role="alert">{{ accessStorageError }}</p><p v-if="error" class="form-error" role="alert">{{ error }}</p><p v-if="message" class="access-settings-message" role="status">{{ message }}</p>
  </section>
</template>
