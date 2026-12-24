<script setup lang="ts">
// The home page is a React tree (framer-motion for the tunnel). It mounts on the client only;
// the rest of the site is VitePress's default theme.
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import App from './App';
import './landing.css';

const host = ref<HTMLDivElement | null>(null);
let root: Root | null = null;

onMounted(() => {
  if (!host.value) return;
  root = createRoot(host.value);
  root.render(createElement(App));
});
onBeforeUnmount(() => {
  root?.unmount();
  root = null;
});
</script>

<template>
  <div ref="host" class="k-landing-host" />
</template>
