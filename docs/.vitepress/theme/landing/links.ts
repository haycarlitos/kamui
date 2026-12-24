// Every link the landing uses. Docs links go through withBase so they work both at kamui.page
// (base /) and at starknet-innovation.github.io/kamui/ (base /kamui/).
import { withBase } from 'vitepress';

export const LINKS = {
  home: withBase('/'),
  docs: withBase('/guide/introduction'),
  quickstart: withBase('/guide/quickstart'),
  games: withBase('/guide/games'),
  sessions: withBase('/guide/sessions'),
  sponsorship: withBase('/guide/sponsorship'),
  owners: withBase('/guide/owners'),
  guardians: withBase('/guide/guardians'),
  presets: withBase('/guide/presets'),
  agents: withBase('/guide/agents'),
  limitations: withBase('/guide/limitations'),
  trust: withBase('/guide/limitations#what-a-kamui-account-trusts'),
  llms: withBase('/llms.txt'),
  llmsFull: withBase('/llms-full.txt'),
  privacy: withBase('/privacy/'),
  terms: withBase('/terms/'),
  github: 'https://github.com/starknet-innovation/kamui',
  skill: 'https://github.com/starknet-innovation/kamui/tree/main/skills/build-on-kamui',
  issues: 'https://github.com/starknet-innovation/kamui/issues',
  keychain: 'https://keychain.kamui.page',
  sepolia: 'https://sepolia.kamui.page',
  npm: 'https://www.npmjs.com/package/@starknetfoundation/kamui-sdk',
  starknet: 'https://www.starknet.io',
};
