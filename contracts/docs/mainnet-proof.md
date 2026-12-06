# Milestone 1 on Starknet mainnet

Every transaction below is on Starknet mainnet, sent by `scripts/mainnet-proof.ts` with amounts of a hundredth of a cent or less. Fees are what the account under test or the relayer paid.

## Classes

| Class | Hash |
|---|---|
| JwkRegistry | `0x49d0fdd509c9d813dd904b42a9225782c87e3cc2c361c8e85a14526e18d5506` |
| JwkRegistryAddress | `0x1c3441b8c7423ac425cb59155dd4a261ddfb7cb3ad96ff2f531c3019c5f8237` |
| StarkVerifier | `0x465100beb51ced9b80df4cb25b3a23daeaa2e216c842e69cae5aa5dd6f74f1` |
| WebAuthnP256Verifier | `0x40e71e4c847683ac7cc83c4d102b1406f323d1556db5bf2a2c84bb0d03b192b` |
| StarkSnip12Verifier | `0x24c6fbe6587a7bfef536884fe85df4f0b7fc58f2eb2bf163ca817820034d624` |
| DevAccount | `0x4060536105847336e0393ef03970993048a9a16b858bbbe24bffbb0fcad95c1` |
| KamuiAccount | `0xfb13343f87c1046ee600e76c346736fdae63b23ed3645b1d0c5208312b3eb9` |
| Target | `0x3580497313b50346c501b3c172e1e33c4b5cff85cc89c5a3fc11c90ac071a35` |

Account under test: `0x5dfd1daa10b20cd7a50b1d321b435451e7685abf95f0fc668418c265f72f787` (DevAccount: the production owner set, sessions, spending policies, registry and guardians, bootstrapped with a plain key because a KamuiAccount needs a login proof, a pepper service and a mainnet JwkRegistry to get its first owner).

## Transactions

| Phase | What | Tx | Account writes | L2 gas | Fee (STRK) |
|---|---|---|---:|---:|---:|
| registry | declare JwkRegistry (class 0x49d0fdd509c9d813dd904b42a9225782c87e3cc2c361c8e85a14526e18d5506) | [0x1e7948db...](https://voyager.online/tx/0x1e7948db66851a99968c1ff2859bfbf869b7a1508c80e0931b1644544b16cb8) |  | 914665600 | 33.114005 |
| registry | deploy JwkRegistry at 0x1c3441b8c7423ac425cb59155dd4a261ddfb7cb3ad96ff2f531c3019c5f8237 (owner: the deployer; not initialized) | [0x57f66feb...](https://voyager.online/tx/0x57f66febbfb9097cf490833a91ebf67bae945f77d037e2c7e65a48699c3c19f) |  | 2839600 | 0.086382 |
| declare | declare StarkVerifier (class 0x465100beb51ced9b80df4cb25b3a23daeaa2e216c842e69cae5aa5dd6f74f1) | [0x517b8261...](https://voyager.online/tx/0x517b8261777f86d563d970f29a7e73cfb92d30f97206b5d3f21a83f9de16de5) |  | 76851840 | 2.336574 |
| declare | declare WebAuthnP256Verifier (class 0x40e71e4c847683ac7cc83c4d102b1406f323d1556db5bf2a2c84bb0d03b192b) | [0x12ee04b4...](https://voyager.online/tx/0x12ee04b4ed68bd9e78dcf438f8e31936c7a7457fd0f166cf84d23555925173) |  | 628069760 | 19.095462 |
| declare | declare StarkSnip12Verifier (class 0x24c6fbe6587a7bfef536884fe85df4f0b7fc58f2eb2bf163ca817820034d624) | [0x7dfd73ea...](https://voyager.online/tx/0x7dfd73ea87beeec2b8d441527d0c6811891e230010ab75a185d1d5799843035) |  | 107342720 | 3.263600 |
| declare | declare DevAccount (class 0x4060536105847336e0393ef03970993048a9a16b858bbbe24bffbb0fcad95c1) | [0x3740660d...](https://voyager.online/tx/0x3740660db4aa4dfb02ba5a62f505e017448859194026809e203681f442a9771) |  | 2664976000 | 81.024297 |
| declare | declare KamuiAccount (class 0xfb13343f87c1046ee600e76c346736fdae63b23ed3645b1d0c5208312b3eb9) | [0x7b814543...](https://voyager.online/tx/0x7b81454308f38249c56f7df5151ff0d362e34fc400bba2ee16f50ff9569d9db) |  | 4159278720 | 126.772418 |
| declare | declare Target (class 0x3580497313b50346c501b3c172e1e33c4b5cff85cc89c5a3fc11c90ac071a35) | [0xce9dc546...](https://voyager.online/tx/0xce9dc546907fb887c6485c0be354e65b9177c5f011ee71005023c78d35fc50) |  | 56766080 | 1.733875 |
| deploy | deploy Target (a contract to call) | [0x50cf5de1...](https://voyager.online/tx/0x50cf5de11f8e1370a071b2610faa57aeb1ab3094ca5a0c818f6a1a001586446) |  | 1172160 | 0.035824 |
| deploy | deploy DevAccount (production owners, sessions, guardians; plain-key bootstrap) | [0x71e29912...](https://voyager.online/tx/0x71e2991225dbee9649f2f6273d70304ba31d19fa9e157ceb90e68f3688f37f4) |  | 7816400 | 0.238884 |
| deploy | fund the account with 1 STRK | [0x380cff1c...](https://voyager.online/tx/0x380cff1c537bd08c8460a0a3b7987c62c861391c3fe4766bc9df9d6a62b71ba) |  | 1769040 | 0.054055 |
| owners | STARK owner: transfer 0.00001 STRK and ping | [0x3d1aa051...](https://voyager.online/tx/0x3d1aa051e4893f4351139b947323f9d927e18870562164ffd877c91bd931404) | 0 | 2066715 | 0.063159 |
| guardians-propose | propose guardian 1 (a STARK key, weight 1), 48h timelock | [0x488cc681...](https://voyager.online/tx/0x488cc6818d2fb014c2952923da3bf36f60bcd24f0d57fc15b43d9879d6190c7) | 0 | 5833197 | 0.178245 |
| guardians-propose | propose guardian 2 (the passkey, weight 1), 48h timelock | [0x5d43899e...](https://voyager.online/tx/0x5d43899e70f1609954e91232325a5dfa141fd17d0a31c1c8cc131ac6f84bb45) | 0 | 5817902 | 0.177775 |
| fund | fund the account with 20 STRK (passkey transactions cost about 3 STRK each at today's gas price) | [0x7cd81943...](https://voyager.online/tx/0x7cd8194319a272cf3c2ae12b9fdf715f7fc2de5d5b7de8ecfbf394799c2568d) |  | 1367040 | 0.041780 |
| owners | STARK owner: transfer 0.00001 STRK and ping | [0x2435150c...](https://voyager.online/tx/0x2435150ceb28181e17e403b5cad0934edd6a9d190b33482e2203a2def847a31) | 0 | 1664715 | 0.050885 |
| owners | STARK owner adds a passkey owner (slot 1) | [0x4a4d8ab8...](https://voyager.online/tx/0x4a4d8ab85494e7c5d51a6db78ab41b9e52d359897330cfdd3686184139be3f5) | 0 | 53422346 | 1.632082 |
| owners | passkey owner: transfer 0.00001 STRK and ping (self-paid) | [0x3a3e331a...](https://voyager.online/tx/0x3a3e331a3463aabf0a3d5dc289d5409d39556cdd8f96af92d52662621ba8662) | 0 | 48408072 | 1.478826 |
| owners | passkey owner: sponsored ping through execute_from_outside_v2 (relayer pays) | [0xe7e12fe1...](https://voyager.online/tx/0xe7e12fe1861480d469ef13ce682941fe11e157b7e79b2aca3de529362ebf7) | 0 | 89690960 | 2.739967 |
| owners | passkey owner adds a Starknet wallet co-owner (slot 2, STARK_SNIP12) | [0x2918ae8e...](https://voyager.online/tx/0x2918ae8e80bb1be432bb42b97ce13ccd06b6a7c1b0ff1825ea505cf732c0f4d) | 0 | 52448703 | 1.602317 |
| owners | Starknet wallet owner: ping (wallet_signTypedData approval) | [0x481f5b83...](https://voyager.online/tx/0x481f5b8311e95c46546ded261e9b436343eb3ac08b96571131f8cbee661a253) | 0 | 1498103 | 0.045790 |
| owners | passkey owner approves a scoped session (ping on Target, 20 calls, fee cap 1 STRK) | [0x34769e99...](https://voyager.online/tx/0x34769e994eb169eac1f8822dd511477b649bea477e2964bf002112e55d656f4) | 0 | 49425653 | 2.366217 |
| owners | session: first self-paid ping (1 storage write) | [0x142a11bd...](https://voyager.online/tx/0x142a11bdf98f5e72f015390807c8719a248321f8caf152f4fa04b353ab35a7b) | 0 | 1415468 | 0.043271 |
| sessions-rest | session: second self-paid ping (0 storage writes) | [0x3ccd12d8...](https://voyager.online/tx/0x3ccd12d893170751476f13d1431ac4fef26f8719d52744ad3e1b77ea15de402) | 0 | 1300248 | 0.039745 |
| sessions-rest | session: sponsored ping (relayer pays, 1 storage write: the SNIP-9 nonce) | [0x7e502b2f...](https://voyager.online/tx/0x7e502b2fcb6aa0c6a65447d546b5233cb369ec52a6d91ed949e7612342f5dc6) | 0 | 2219280 | 0.067836 |
| wallet-session | Starknet wallet co-owner approves a scoped session (wallet_signTypedData approval of the self-call) | [0x6416f976...](https://voyager.online/tx/0x6416f9762faac6d9c3fbcba894e00bde8b1ff9f01380daf394777bcfe595009) | 0 | 3156964 | 0.096481 |
| guardians-execute | execute: guardian 1 added | [0x3e05fa6a...](https://voyager.online/tx/0x3e05fa6acf492ba34453bf1c4bbd0cc045dd42ef58d5a127b1d9079a1f2bf3b) | 0 | 8078240 | 0.180128 |
| guardians-execute | execute: guardian 2 added (threshold becomes 1, set by the first guardian) | [0x69c898f3...](https://voyager.online/tx/0x69c898f3b2cb8d570bc9d98a2d00520bda7d8814a76ff17517cba87c27b846f) | 0 | 8718240 | 0.194425 |
| guardians-execute | propose threshold 2 of 2, 48h timelock | [0x699fdc01...](https://voyager.online/tx/0x699fdc01765ca46459c5a411e635e86ac79b075d787ce4d6aa1a0162562e0ac) | 0 | 5153173 | 0.114911 |
| recovery-start | recovery-start: two guardians approve a recovery onto a new device key (7-day delay) | [0x2c20d864...](https://voyager.online/tx/0x2c20d8649afc3e8548e7656561d075cfaad4e50666963fdde6b0e34281076e6) | 0 | 93085440 | 2.069133 |
| recovery-cancel | the owner cancels the pending recovery at once (veto) | [0x20e64e40...](https://voyager.online/tx/0x20e64e40499bffc17f574e65f11d69e307f68955d86b0189eb67efbbc4d8c26) | 0 | 1745165 | 0.045604 |
| recovery-restart | recovery-restart: two guardians approve a recovery onto a new device key (7-day delay) | [0x4eb2a9c5...](https://voyager.online/tx/0x4eb2a9c5b968b6641fcfb1e67a9740a45c4e984fc5e71690383aa45a4a1d42f) | 0 | 92281440 | 2.085692 |
| threshold-execute | execute: threshold 2 of 2 | [0x430dfa92...](https://voyager.online/tx/0x430dfa92f8fe5586b04f60c4a1f3ac6a0e8a8f091b2339edb43f8e252b3183c) | 0 | 4024400 | 0.053000 |
