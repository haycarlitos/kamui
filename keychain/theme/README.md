# Kamui theme

Everything about how the keychain looks lives in this folder. The keychain's code never names a
colour, a font or a duration: `style.css` maps the page's elements to the tokens in
`tokens.css`, and that is the only file a designer needs to edit.

The colours and the typeface come from the Starknet Brand Guidelines 2023 (the brand book and
logo kit linked from starknet.io/media-kit): Infinite Blue `#0C0C4F` and White Flare `#FBFBFB`
as the two backgrounds, the Nebula gradient `#EC796B` to `#D672EF` as the accent, the Tier A and
Tier B supporting palette for lines, secondary text and status, and Inter as the typeface. The
Starknet symbol under every page is the official `SN-Symbol-Gradient` file from that kit, inlined
in `index.html`, unchanged, with more than the quarter-height clear space the book asks for.

## Files

| File | What it is |
|---|---|
| `tokens.css` | Design tokens as CSS custom properties: colours, type, radii, shadows, motion. Two themes, `dark` and `light`, and `auto` (the default, follows the device) |
| `tokens.json` | The same values as data, for design tools and documentation. Keep the two in step |
| `fonts/` | Inter (the Starknet brand typeface) and JetBrains Mono. Variable woff2, latin subset, SIL Open Font License. Served by the keychain itself: its Content Security Policy allows no other origin |

## Choosing a theme

The page carries `<html data-theme="auto">`. The server sets it from `KAMUI_THEME`
(`auto`, `dark` or `light`; anything else means `auto`). `auto` follows the device's light or
dark setting. An app can not choose the theme for the user: the keychain is the user's page,
not the app's.

## Adding or changing a theme

1. Copy the `[data-theme='light']` block in `tokens.css`, rename the selector, change the values.
2. Add the name to `THEMES` in `server.ts` so `KAMUI_THEME` accepts it.
3. Run the browser tests (`bun run test`): they check behaviour, not colours. Requests from
   apps open the keychain in a popup window, so the page is styled the same way whoever opens
   it; there are no layout rules a theme has to respect beyond keeping text readable
   (4.5:1 against its background in both themes).

## Motion

Durations and easings are tokens too (`--k-dur-fast`, `--k-dur`, `--k-dur-slow`, `--k-ease`,
`--k-spring`). `prefers-reduced-motion` sets the durations to zero and stops the backdrop and
the border beams.

## What is not in the theme

Copy, layout and the order of elements are the keychain's code. The Starknet symbol in the
footer is markup in `index.html`, not a token; do not recolour or redraw it. No Starknet
Foundation logo is used: the Foundation publishes no brand page, so add one only with its
approval and its files.
