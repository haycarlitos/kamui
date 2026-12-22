---
layout: home
hero:
  name: Kamui
  text: The wallet your players never install
  tagline: Google sign-in, session keys the player can read, and transactions your game pays for. Open source, built with the Starknet Foundation.
  image:
    src: /starknet-symbol.svg
    alt: Starknet
  actions:
    - theme: brand
      text: Quickstart
      link: /guide/quickstart
    - theme: alt
      text: React example
      link: /examples/react
    - theme: alt
      text: Status
      link: /guide/limitations
features:
  - title: Social login
    details: Users sign in with Google. Their account is a Starknet smart account owned by a key on their device. No seed phrase, no extension.
  - title: Session keys
    details: Ask once for exactly what your app needs (contracts, functions, spending limits, expiry). Then sign calls yourself, with no more prompts.
  - title: Sponsored transactions
    details: Your app pays the fees through Kamui, so users never need STRK to start playing.
  - title: One keychain
    details: Every app sends users to the same keychain page, so a user who signed in once is recognised everywhere.
---

::: warning Unaudited, early on mainnet
Kamui runs on **Starknet mainnet** (since 15 December 2026) and **Sepolia**. It is **not audited**, a deployed account cannot change its class, and its APIs may change. Keep only what you can afford to lose on a Kamui account. See [Status and limitations](/guide/limitations) and [what a Kamui account trusts](/guide/limitations#what-a-kamui-account-trusts).
:::
