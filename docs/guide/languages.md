# Languages

The keychain's screens are in English and Spanish today. This page says how your app asks for a language, and how to add one that is missing.

## In your app

Pass `lang`, your app's language as a BCP 47 tag, when you connect: see [Sessions](/guide/sessions#language). The keychain uses it when it has that language and the player's browser lists it too. Otherwise it follows the browser's languages, then English.

To know what a keychain speaks, read `locales` in its `/config.json`:

```sh
curl -s https://keychain.kamui.page/config.json | jq .locales
```

An app cannot bring its own translation: what a user reads before approving comes from the keychain only. Your own screens are yours; [the vocabulary](https://github.com/starknet-innovation/kamui/blob/main/skills/build-on-kamui/references/vocabulary.md) lists the words the keychain uses, so that both read as one product.

## Add a language

There is no setting that adds one. A language is a table of sentences in this repository, sent as a pull request, and it needs a native speaker to read it before it is served. Portuguese (`pt`) is the example here.

### 1. Write the table

In `keychain/src/i18n/`, copy `es.ts` to `pt.ts`, rename its export to `pt`, and translate every value. The type `Strings` refuses a table with a missing or an extra key.

- Keep every parameter of a value that is a function. It gets values already formatted. A counted one, `(count, n)`, gets the number to choose the plural with and `n`, its digits as the page writes them. `ar.ts` shows a language with more than two forms, with `Intl.PluralRules`.
- Translate the idea, not the word, and follow [the vocabulary](https://github.com/starknet-innovation/kamui/blob/main/skills/build-on-kamui/references/vocabulary.md): say what happened and then what to do, with no blame, no exclamation marks, and no em dash or en dash.

### 2. Register it as not reviewed

In `keychain/src/i18n/index.ts`, import the table and add it to `UNREVIEWED`:

```ts
const UNREVIEWED: Record<string, Strings> = { ar, pt };
```

The hosted keychains do not serve a table in that list. The tests check it from now on: every key, every value it is given, and no dashes.

Two cases need one more change:

- **A language written right to left**, other than Arabic, Hebrew, Persian and Urdu: add its base tag to `RIGHT_TO_LEFT` in the same file.
- **A script other than Latin, Arabic, Hebrew or Thai**: add a font for it to `--k-font-scripts` in `keychain/style.css`.

### 3. Check it

```sh
cd keychain
bun run typecheck
bun run test:unit
```

To see it on screen, start a keychain with `KAMUI_UNREVIEWED_LOCALES=pt` and open it in a browser that lists Portuguese first. [keychain/README.md](https://github.com/starknet-innovation/kamui/blob/main/keychain/README.md#run) says how to run one. The setting takes several tags separated by commas, and the keychain refuses to start with a tag that has no unreviewed table.

### 4. Have it reviewed

Open the pull request with the table in `UNREVIEWED`, and say who translated it and whether a native speaker has read all of it. These sentences are what a user reads before giving an app access to their account, so a machine translation nobody has read stays off.

Once it is reviewed, move it to `REVIEWED`. Two tests name the languages that are served, on purpose, and have to be changed with it: "the page uses only the tables the server serves" in `keychain/i18n.test.ts`, and the one about `/config.json` in `keychain/server-config.test.ts`. The hosted keychains speak it from their next release.
