<script setup lang="ts">
import DefaultTheme from 'vitepress/theme';
import { useData } from 'vitepress';
import Landing from './landing/Landing.vue';

const { frontmatter } = useData();
</script>

<template>
  <ClientOnly v-if="frontmatter.layout === 'landing'">
    <Landing />
  </ClientOnly>
  <DefaultTheme.Layout v-else />
</template>
