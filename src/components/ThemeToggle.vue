<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import { setTheme, themeChoice } from '../lib/theme'
import type { ThemeChoice } from '../lib/theme'

const options: { value: ThemeChoice; icon: string; label: string }[] = [
  { value: 'light', icon: 'sun', label: '日间' },
  { value: 'dark', icon: 'moon', label: '夜间' },
  { value: 'auto', icon: 'circle', label: '跟随系统' },
]
</script>

<template>
  <div class="theme-toggle" role="radiogroup" aria-label="界面主题">
    <button
      v-for="option in options"
      :key="option.value"
      :class="{ selected: themeChoice === option.value }"
      :aria-checked="themeChoice === option.value"
      role="radio"
      :aria-label="option.label"
      :title="option.label"
      @click="setTheme(option.value)"
    >
      <AppIcon :name="option.icon" :size="15" />
    </button>
  </div>
</template>
