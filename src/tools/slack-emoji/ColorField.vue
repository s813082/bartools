<script setup lang="ts">
defineProps<{ label: string; modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const hex = /^#[0-9a-f]{6}$/i
</script>
<template>
  <label>{{ label }}
    <span class="emoji-color">
      <input type="color" :aria-label="label + '色票'" :value="hex.test(modelValue) ? modelValue : '#000000'" @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)" />
      <input type="text" :aria-label="label + ' HEX'" maxlength="7" spellcheck="false" :value="modelValue" :aria-invalid="!hex.test(modelValue)" @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)" />
    </span>
  </label>
</template>
