<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import ThemeToggle from './ThemeToggle.vue'
import { canSetUp, setUpAccess, siteConfig, unlockAccess } from '../lib/access'

const password = ref('')
const confirmation = ref('')
const error = ref('')
const busy = ref(false)

async function submit() {
  if (busy.value) return
  error.value = ''
  if (canSetUp.value && password.value !== confirmation.value) {
    error.value = '两次输入的密码不一致。'
    return
  }
  busy.value = true
  try {
    if (canSetUp.value) await setUpAccess(password.value)
    else await unlockAccess(password.value)
    password.value = ''
    confirmation.value = ''
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '解锁失败，请重试。'
  } finally { busy.value = false }
}

onBeforeUnmount(() => {
  password.value = ''
  confirmation.value = ''
})
</script>

<template>
  <main class="login-page">
    <a href="#" class="login-back"><AppIcon name="left" :size="17" />返回公开清单</a>
    <div class="login-layout">
      <section class="login-intro">
        <a href="#" class="public-brand"><span class="public-logomark"><AppIcon name="subscription" :size="24" /></span>物记<span class="brand-english">WUJI</span></a>
        <div class="login-theme-row"><ThemeToggle /></div>
        <p class="public-eyebrow">A PLACE FOR WHAT YOU KEEP</p>
        <h1>属于你的，<br />井井有条。</h1>
        <p>站点、订阅，还有日常持有的小物。<br />公开分享近况，把管理留给自己。</p>
        <div class="login-illustration" aria-hidden="true">
          <div><AppIcon name="site" :size="23" /><span>站点</span><i></i><b>使用中</b></div>
          <div><AppIcon name="subscription" :size="23" /><span>订阅</span><i></i><b>记得续费</b></div>
          <div><AppIcon name="device" :size="23" /><span>好物</span><i></i><b>常伴左右</b></div>
        </div>
      </section>
      <section class="login-card" aria-labelledby="login-heading">
        <span class="login-lock"><AppIcon name="lock" :size="25" /></span>
        <p class="public-eyebrow">PRIVATE WORKSPACE</p>
        <h2 id="login-heading">{{ canSetUp ? '设置管理密码' : '管理员登录' }}</h2>
        <p class="login-caption">{{ canSetUp ? '首次使用，先为你的管理空间设置独立密码。' : '输入管理密码，解锁编辑与发布。' }}</p>
        <form v-if="siteConfig.admin || canSetUp" @submit.prevent="submit">
          <label class="field">
            {{ canSetUp ? '创建管理密码' : '管理密码' }}
            <input v-model="password" type="password" :autocomplete="canSetUp ? 'new-password' : 'current-password'" :minlength="canSetUp ? 12 : undefined" maxlength="256" :disabled="busy" required autofocus :placeholder="canSetUp ? '至少 12 个字符' : '输入你的管理密码'" />
          </label>
          <label v-if="canSetUp" class="field">
            确认管理密码
            <input v-model="confirmation" type="password" autocomplete="new-password" minlength="12" maxlength="256" :disabled="busy" required placeholder="再次输入管理密码" />
          </label>
          <p v-if="error" class="form-error" role="alert">{{ error }}</p>
          <button class="button button-primary login-submit" :disabled="busy" type="submit"><AppIcon :name="busy ? 'loader' : 'lock'" :class="{ spinning: busy }" :size="17" />{{ busy ? '正在解锁…' : canSetUp ? '设置密码并进入后台' : '解锁后台' }}<AppIcon v-if="!busy" name="arrow" :size="17" /></button>
        </form>
        <p v-else class="form-error" role="alert">站点尚未配置后台密码。请由站点所有者设置 WUJI_ADMIN_PASSWORD 或 WUJI_ADMIN_CONFIG 环境变量，再重新构建部署。</p>
        <div class="login-note"><AppIcon name="shield" :size="17" /><p>{{ canSetUp ? '密码用于加密 GitHub 发布凭据。设置完成后，在清单设置中导出环境变量，保存到 .env 或部署平台。请妥善保管密码。' : '退出或刷新后需重新输入密码。公开页面只展示已经发布到 Gist 的内容。' }}</p></div>
      </section>
    </div>
    <footer class="login-footer">物记 · 让每一份持有，都有迹可循。</footer>
  </main>
</template>
