// The default VitePress theme with Kamui's tokens (custom.css) and one extra layout, `landing`,
// used by the home page: the same page as kamui.page, so the landing and the docs are one site.
import DefaultTheme from 'vitepress/theme';
import Layout from './Layout.vue';
import './custom.css';

export default {
  extends: DefaultTheme,
  Layout,
};
