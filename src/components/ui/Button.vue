<script setup lang="ts">
import { Primitive } from 'reka-ui'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

withDefaults(defineProps<{ as?: string; variant?: 'default' | 'outline' | 'ghost'; size?: 'default' | 'icon'; class?: string }>(), {
  as: 'button', variant: 'outline', size: 'default',
})
const variants = cva('button', {
  variants: { variant: { default: 'button-primary', outline: '', ghost: 'button-ghost' }, size: { default: '', icon: 'button-icon' } },
})
</script>

<template>
  <Primitive :as="as" :class="cn(variants({ variant, size }), $props.class)"><slot /></Primitive>
</template>
