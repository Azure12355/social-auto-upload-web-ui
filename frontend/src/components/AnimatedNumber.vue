<template>
  <span :aria-label="formattedTarget"><span aria-hidden="true">{{ displayed === null ? '—' : Math.round(displayed).toLocaleString('zh-CN') }}</span></span>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({ value: { type: Number, default: null } })
const displayed = ref(props.value === null ? null : 0)
const formattedTarget = computed(() => props.value === null ? '未取得数据' : props.value.toLocaleString('zh-CN', { maximumFractionDigits: 0 }))
let frame = 0
let mounted = false
let motionPreference

function updateNumber() {
  cancelAnimationFrame(frame)
  const target = props.value
  if (target === null || motionPreference?.matches) {
    displayed.value = target
    return
  }
  const from = displayed.value ?? 0
  if (from === target) return
  const started = performance.now()
  const tick = now => {
    const progress = Math.min((now - started) / 700, 1)
    displayed.value = from + (target - from) * (1 - Math.pow(1 - progress, 3))
    if (progress < 1) frame = requestAnimationFrame(tick)
    else displayed.value = target
  }
  frame = requestAnimationFrame(tick)
}

watch(() => props.value, () => { if (mounted) updateNumber() })
onMounted(() => {
  mounted = true
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  motionPreference.addEventListener('change', updateNumber)
  updateNumber()
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  motionPreference?.removeEventListener('change', updateNumber)
})
</script>
