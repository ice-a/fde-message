<script setup lang="ts">
import { reactive, ref } from 'vue'
import AppModal from './AppModal.vue'
import AppIcon from './AppIcon.vue'
import {
  categories,
  categoryLabels,
  currencies,
  entryDisplayIcon,
  entryIconLabels,
  entryIcons,
  newEntry,
  parseRegistry,
  statuses,
  statusLabels,
} from '../lib/model'
import type { Category, Entry, EntryIcon } from '../lib/model'

const props = defineProps<{ entry?: Entry; category?: Category }>()
const emit = defineEmits<{ close: []; save: [entry: Entry] }>()
const form = reactive<Entry>(
  props.entry
    ? JSON.parse(JSON.stringify(props.entry))
    : newEntry(props.category),
)
const tags = ref(form.tags.join(', '))
const error = ref('')

function save() {
  error.value = ''
  try {
    const candidate = {
      ...form,
      name: form.name.trim(),
      tags: tags.value
        .split(/[,，]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
      cost:
        form.cost === null || String(form.cost) === ''
          ? null
          : Number(form.cost),
      reminderDays: Number(form.reminderDays),
      updatedAt: new Date().toISOString(),
    }
    const validated = parseRegistry(
      JSON.stringify({
        schemaVersion: 1,
        title: '清单',
        updatedAt: candidate.updatedAt,
        items: [candidate],
      }),
    )
    emit('save', validated.items[0]!)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '请检查填写内容。'
  }
}
</script>

<template>
  <AppModal
    :title="entry ? '编辑条目' : '添加到我的清单'"
    @close="emit('close')"
  >
    <form class="entry-form" @submit.prevent="save">
      <div class="category-picker" aria-label="条目分类">
        <button
          v-for="category in categories"
          :key="category"
          type="button"
          :class="{ selected: form.category === category }"
          :aria-pressed="form.category === category"
          @click="form.category = category; form.icon = ''"
        >
          <AppIcon :name="category" :size="18" />
          {{ categoryLabels[category] }}
        </button>
      </div>
      <div class="icon-picker" aria-label="图标（可选）">
        <button
          type="button"
          :class="{ selected: !form.icon }"
          :aria-pressed="!form.icon"
          title="自动"
          @click="form.icon = ''"
        >
          <AppIcon :name="entryDisplayIcon(form)" :size="17" />
          自动
        </button>
        <button
          v-for="icon in entryIcons"
          :key="icon"
          type="button"
          :class="{ selected: form.icon === icon }"
          :aria-pressed="form.icon === icon"
          @click="form.icon = icon as EntryIcon"
        >
          <AppIcon :name="icon" :size="17" />
          {{ entryIconLabels[icon as EntryIcon] }}
        </button>
      </div>
      <label class="field">
        名称
        <span class="required">*</span>
        <input
          v-model="form.name"
          autofocus
          required
          maxlength="100"
          :placeholder="
            {
              site: '例如：个人主页',
              subscription: '例如：ChatGPT Plus / 旅行 eSIM',
              device: '例如：Mac mini',
              bank: '例如：汇丰 One',
            }[form.category]
          "
        />
      </label>
      <div class="form-grid">
        <label class="field">
          {{
            form.category === 'bank'
              ? '银行'
              : form.category === 'device'
                ? '品牌'
                : '服务商'
          }}
          <input
            v-model="form.provider"
            maxlength="100"
            placeholder="例如：Apple"
          />
        </label>
        <label class="field">
          状态
          <select v-model="form.status">
            <option v-for="status in statuses" :key="status" :value="status">
              {{ statusLabels[status] }}
            </option>
          </select>
        </label>
      </div>
      <label v-if="form.category !== 'bank'" class="field">
        {{
          form.category === 'device' ? '产品链接（可选）' : '访问链接（可选）'
        }}
        <input
          v-model="form.url"
          type="url"
          maxlength="2000"
          placeholder="https://example.com"
        />
      </label>
      <div v-if="form.category === 'device'" class="form-grid">
        <label class="field">
          型号 / 配置
          <input
            v-model="form.model"
            maxlength="100"
            placeholder="M4 · 24 GB / 512 GB"
          />
        </label>
        <label class="field">
          购入日期
          <input
            v-model="form.acquiredOn"
            type="date"
            min="1900-01-01"
            max="9999-12-31"
          />
        </label>
      </div>
      <div class="form-grid">
        <label class="field">
          {{
            form.category === 'device'
              ? '保修到期日'
              : form.category === 'bank'
                ? '卡片到期日（可选）'
                : '到期 / 续费日期'
          }}
          <input
            v-model="form.expiresOn"
            type="date"
            min="1900-01-01"
            max="9999-12-31"
          />
        </label>
        <label class="field">
          提前提醒
          <select v-model="form.reminderDays">
            <option :value="0">当天提醒</option>
            <option :value="3">提前 3 天</option>
            <option :value="7">提前 7 天</option>
            <option :value="14">提前 14 天</option>
            <option :value="30">提前 30 天</option>
            <option
              v-if="![0, 3, 7, 14, 30].includes(form.reminderDays)"
              :value="form.reminderDays"
            >
              提前 {{ form.reminderDays }} 天
            </option>
          </select>
        </label>
      </div>
      <div
        v-if="form.category === 'subscription' || form.category === 'site'"
        class="form-grid cost-fields"
      >
        <label class="field">
          费用（可选）
          <input
            v-model="form.cost"
            type="number"
            step="0.01"
            min="0"
            max="1000000000"
            placeholder="0.00"
          />
        </label>
        <label class="field">
          币种
          <select v-model="form.currency">
            <option v-for="currency in currencies" :key="currency">
              {{ currency }}
            </option>
          </select>
        </label>
        <label class="field">
          计费周期
          <select v-model="form.billingCycle">
            <option value="monthly">每月</option>
            <option value="quarterly">每季</option>
            <option value="yearly">每年</option>
            <option value="once">一次性</option>
          </select>
        </label>
      </div>
      <label v-if="form.category === 'subscription'" class="checkbox-field">
        <input v-model="form.autoRenew" type="checkbox" />
        <span>已开启自动续费</span>
        <small>仅作记录，仍会提醒你检查续费</small>
      </label>
      <label class="field">
        标签
        <input
          v-model="tags"
          maxlength="400"
          placeholder="用逗号分隔，例如：工作, 常用"
        />
      </label>
      <label class="field">
        公开备注
        <textarea
          v-model="form.description"
          rows="3"
          maxlength="1000"
          placeholder="记一点有用的信息……"
        />
      </label>
      <div class="inline-note">
        <AppIcon name="eye" :size="16" />
        <span>
          发布后所有人都能读取。银行卡仅记录名称和持有状态，请勿填写卡号、密码或验证码。
        </span>
      </div>
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <div class="modal-actions">
        <button
          class="button button-secondary"
          type="button"
          @click="emit('close')"
        >
          取消
        </button>
        <button class="button button-primary" type="submit">
          <AppIcon name="check" :size="16" />
          保存到草稿
        </button>
      </div>
    </form>
  </AppModal>
</template>
