# Build a game on Kamui

A game is the case Kamui's sessions were made for: many small transactions, each one signed by a key the player's account allowed for a while, none of them interrupting play. This page follows the [game starter](https://github.com/haycarlitos/kamui-game-starter), a [Dojo](https://dojoengine.org) world with one action and a web client on the SDK, and says what each part does for the player.

## What the player goes through

1. Opens the game and clicks "Play with Kamui". The page sends the keychain a connect request that names the game's [preset](/guide/presets).
2. Signs in at the keychain, with a passkey or a Google account, the first time on this device.
3. Approves the session. The screen names the game's contract and its one function in words ("Move: moves your piece one square"), marked as reviewed, with the addresses still visible, and says how many calls the session may make and until when.
4. Is back in the game. Every move is a session call: the page signs it with the session key, the game's server asks `/sponsor` to pay for it, and the account checks on chain that the key is allowed to call that function. The player confirms nothing and pays nothing.
5. Can see and end the session from the keychain's account page, where it is listed by the same names.

## The world

The starter's world is deliberately small, so the Kamui part is easy to see:

- One model, `Position`, keyed by the player's address: `x`, `y` and a `moves` counter.
- One action, `move(direction)`, that steps the caller's piece one square and stays on the board at the edges. The caller is the account that executes the call, so a session key moving for an account moves that account's piece, and no key is a player.
- One view, `position(player)`, so the client can read a square with a plain `call` and no indexer.

Nothing in the world knows about Kamui. A Kamui account calls it like any other account.

## The client

The client is one page on the SDK, served by a small server that also proxies `/sponsor` with the game's credentials, so the browser never holds them.

The connect request names the preset and, for a keychain released before presets, the same scope as plain calls:

```ts
beginConnect(
  {
    keychainUrl,
    redirectUri: `${location.origin}/`,
    appName: 'Kamui game starter',
    validUntil: Math.floor(Date.now() / 1000) + 2 * 3600,
    maxCalls: 200,
    preset: 'game-starter',
    calls: [{ to: actions, entrypoint: 'move' }],
  },
  sessionStorage,
);
```

Each move is a session call, paid through the game's sponsor route:

```ts
const prepared = await sessionCall(connection, [{ contractAddress: actions, entrypoint: 'move', calldata: ['1'] }], provider);
const transaction = await sponsor('/api/sponsor', prepared.call);
await provider.waitForTransaction(transaction);
```

`sessionCall` returns `null` when the session has used all its calls; the game then asks the player to connect again, which is a new approval. For a game that needs more moves than one approval covers, [renew](/guide/sessions#renewing-a-session) the session before it runs out.

## The preset

The game's `preset.json` names the actions contract on each network, the one function, and marks it sponsored:

```json
{
  "id": "game-starter",
  "name": "Kamui game starter",
  "origins": ["https://game.example"],
  "chains": {
    "SN_MAIN": {
      "contracts": [
        {
          "address": "0x...",
          "name": "Game board",
          "methods": [
            { "entrypoint": "move", "name": "Move", "description": "Moves your piece one square: left, right, up or down.", "sponsored": true }
          ]
        }
      ]
    }
  }
}
```

Submitting it is a pull request to the Kamui repository; the review and what it checks are in [Presets](/guide/presets#submitting-a-preset). Two effects follow from the merge: the approval screen shows the names above instead of a selector, and `/sponsor` pays only for `move`, whoever holds the game's credential.

## Sponsorship

The game pays for its players' moves. Its entry in Kamui's funding policy names its preset and sets how much it is willing to pay per hour and per player; [Sponsorship](/guide/sponsorship) has the fields. A game that wants to charge for some actions marks them `"sponsored": false` in the preset and lets the player's own account pay for those, or leaves them out of the session altogether so the player approves each one.

## Adding to the game

Every function a session may call gets a line in the preset with a name and a description, and the sponsor flag that says who pays. The scope of one session is at most 64 functions; a game that outgrows that gives different parts of play different sessions. The keychain shows a token transfer or approval with its amount and a spending limit, so a game with an in-game currency asks for a limit in the preset's `limits` and the player sees exactly how much the session may move.
