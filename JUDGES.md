# Judges guide - on-chain evidence

Everything below is on Concordium testnet and independently verifiable. Run `npm run verify` for the automated version of this page.

## Identity

| Item | Value |
|---|---|
| Seller agent (CIS-8004 token 1867) | badge `JyP9VJX3aXmcSqvMdo1mq` |
| Buyer agent (token 1868) | badge `JyP9VKcXWZGYGyA9RHYkE` |
| Owner / facilitator sponsor | [4HZuFY9dw43vYoYrGs8u3AvqAYthz3NAWwMNQZcti1ym68veAQ](https://testnet.ccdscan.io/?dcount=1&dentity=account&daddress=4HZuFY9dw43vYoYrGs8u3AvqAYthz3NAWwMNQZcti1ym68veAQ) |
| Agent wallet (payTo) | [3YezZmH2LF2PWMCtzic2Gd8eLVV7pdoB9zwPrRxyq5BmQfdwfR](https://testnet.ccdscan.io/?dcount=1&dentity=account&daddress=3YezZmH2LF2PWMCtzic2Gd8eLVV7pdoB9zwPrRxyq5BmQfdwfR) |
| Buyer account | [4TWoKjJCmVoRGTGbXACRxnDEBGh1TtW6mWov43KQvVXaJLnRXU](https://testnet.ccdscan.io/?dcount=1&dentity=account&daddress=4TWoKjJCmVoRGTGbXACRxnDEBGh1TtW6mWov43KQvVXaJLnRXU) |
| Stranger account (refusal demo) | [4N24u6611ofNxsarhCeMGHds5mgLfrtoHc1dtqX2WkW5SDND8s](https://testnet.ccdscan.io/?dcount=1&dentity=account&daddress=4N24u6611ofNxsarhCeMGHds5mgLfrtoHc1dtqX2WkW5SDND8s) |
| Badge check (seller) | https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9VJX3aXmcSqvMdo1mq |
| Card hash (on-chain anchor) | `14a4b0c9e8153697709ce90a3bbbc691239d465eb8a4e28cd6ab96d202a58baf` |

## Transactions

| Step | Transaction |
|---|---|
| Account #2 creation (agentWallet) | [78f3dce364c923b8...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=78f3dce364c923b84fc03b398f4b1d5109f39a53047e114a95576389f2159d2c) |
| Account #3 creation (buyer) | [b01410bb63f48085...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=b01410bb63f4808579aac14398b5d0ca4b8e211f3a373656cf7a5443cc27da6d) |
| CIS-8 link: Solana identity | [4e71451c275a66e8...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=4e71451c275a66e890f0986188a51b3f65dad83375e4463ad99dfb6ec12b4997) |
| CIS-8 link: EVM identity | [ff63ce1fc91ca0cf...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=ff63ce1fc91ca0cfe271a9923e0c1faf886e3e4083efaffe8517f8e0baac19b2) |
| CIS-8004 register (seller, token 1867) | [21f09ca7478e2a0b...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=21f09ca7478e2a0b4e28d1cbda0cb1f6fb6524c8a6a764375ee1c4b658cff08e) |
| setAgentURI (badge card) | [3fc08d771c24bdce...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=3fc08d771c24bdce95fc0aa9f3194515c6d28d06b0b7023f732b0274e7016f67) |
| setAgentWallet (proof-signed) | [377dfba8ad129e27...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=377dfba8ad129e2749e954b4ffb1f386054f2403714be2a24ddf7983803e820d) |
| CIS-8004 register (buyer, token 1868) | [405557647139fbed...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=405557647139fbed53f8f027f6d0f1e4c9dd49312520ac95eead89d083d9143e) |
| setAgentURI (buyer) | [e4e6ea06132958a6...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=e4e6ea06132958a6dc28893966e5b744a9a12a7902754fb039c846e824f9a950) |
| setAgentURI v2 (ERC-8004 composite card) | [d5e0dfafe16bea6a...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=d5e0dfafe16bea6aaa15e8238023430cfc514eeb24c5b5d5b0a1d4af11d787a1) |
| setAgentURI v2 (buyer) | [af3fe190fc67695e...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=af3fe190fc67695ef8dc467a315b50e5e59784ab4fdf1b8710c945f867e1f4fe) |
| audithead metadata (genesis) | [6029e3013174965a...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=6029e3013174965ad3ab5cd377e60960fd947ac2c2a11397b4ca3a428a64e75b) |
| Account #4 creation (stranger) | [c5a83dd6a4d3fd22...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=c5a83dd6a4d3fd22a550d623aae6539681943484b83dc3806ad127bce426de40) |
| x402 settlement (latest demo purchase) | [18d26fb5199d721c...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=18d26fb5199d721c1345e493f9bb37da5a0a622dd0c66c1756ecaedebaae93ed) |
| x402 settlement (facilitator reporting failure case) | [126e3e6e3f806da3...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=126e3e6e3f806da316cd63b22d905b9bf812f215b8de1ad17158a615721f1c67) |

## Audit trail

Head: `c5926928d54db617fe6ca5eeefe7105d8ea93ebe407e3e9847554ea9cffc3f48` (also stored in the agent NFT `audithead` metadata). Each entry hash is anchored by a register-data transaction carrying `muse-audit:v1:<hash>`.

| # | Type | Entry hash | Anchor tx |
|---|---|---|---|
| 0 | agent_registered | `8a237ea35b5e012f...` | [9c00714136db665b...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=9c00714136db665b69be218cbcdd3f60ec2a7b4d649c551b52a68006560e84a2) |
| 1 | cis8_linked | `d5dd7677a8d99af9...` | [160baed312f638c2...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=160baed312f638c2d0cd6ed9dc262251197a85efb8e3f2873bd69f03c8e52cd0) |
| 2 | cis8_linked | `2d7476be10eacded...` | [64722f213e714421...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=64722f213e714421e88de7ba9b0ea8b3076d456222990553a883dbe7d241664b) |
| 3 | buyer_registered | `99e2799aa1747a87...` | [c70d7dd1f98fbee5...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=c70d7dd1f98fbee5c50f27bbdf3b88582dc63a9d95a4420092c4f9c20f6826ed) |
| 4 | operating_history | `2e1b15a4aaf3a06d...` | [72568388fa78ec78...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=72568388fa78ec782370bb8fd605a9220a4117823b58f9a8c7b3160cd99fa723) |
| 5 | refused | `45114f991004ecf2...` | [d142f3cb3258138d...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=d142f3cb3258138da33f60be5a7b09db29ce8994d2d3daa53df47d1f4d82c8e0) |
| 6 | served | `38d5bf04063bc21e...` | [7c5c18e487d9eaa6...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=7c5c18e487d9eaa66c9e0486c64c1fece9947a88e28050cf0fd2d120b2ce3b7d) |
| 7 | refused | `d347d52da36e02ba...` | [54ac4390f28f9629...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=54ac4390f28f96292a2371004f3849fe563c09a90db9d0d152fad8806e7103af) |
| 8 | refused | `bc729d91aac60d9d...` | [5c8ad540981940f9...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=5c8ad540981940f9d139b34cbcc20033725ae2733d21dab69e71142b19420460) |
| 9 | refused | `b655f4d7c0d89ac6...` | [a895ae7c1c8feff2...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=a895ae7c1c8feff26fc3903f853a8f413345686f896d0206e838938c710ac2bd) |
| 10 | refused | `ea7191853a7fcb50...` | [a69a420bf259c14a...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=a69a420bf259c14a7fa0f67e5beaedc05dbe9aabb5cfeb43d6bd6f43ba26a6d5) |
| 11 | payment_settled_unserved | `2f223b7a5b6887eb...` | [0c576b1e42a00a72...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=0c576b1e42a00a72f60f6ed93893787a486ca2d6b4050327491afe041f70035b) |
| 12 | served | `ee9355bb5ef3ce94...` | [ddd1afe8045ebed6...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=ddd1afe8045ebed6f82d26f5adf660298c6a51436258e16c18be232214d40101) |
| 13 | refused | `dd89f0eb49c51ab1...` | [7a5f9d77963fac84...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=7a5f9d77963fac84ebe032d80f36065a331fa595e24fe5a49bbed977945a8cb0) |
| 14 | refused | `fbf4af03dd3640c7...` | [a699d3bb1cd35a70...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=a699d3bb1cd35a705dd641d5f043cd32197d53e80f0a4d758648ffbaffdeeec5) |
| 15 | served | `c6884cd7a46854a2...` | [9556a0025a29a879...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=9556a0025a29a879588ddb794df3737bd33c48b5c1232a2868dfe6c64239bdea) |
| 16 | refused | `56a3f7b382e76a17...` | [564db6bbff010bd4...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=564db6bbff010bd4e0bd60bc7a90a3291e68577ec337310f1b18974db169896c) |
| 17 | refused | `c5926928d54db617...` | [d4a635dbfd86eaaa...](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dtransactionHash=d4a635dbfd86eaaada41953ab4fbc61f17c4eba45f82c8aabc4cffa93174a0dd) |

Full log: `data/audit-log.snapshot.json` (or GET /v1/audit on the running server).

## What to try

1. `npm install && npm run verify` - recomputes the audit chain, checks every anchor payload on-chain, resolves both CIS-8 bindings, and validates the settlement (sender = buyer, sponsor = owner, 0.5 CCD to agentWallet, buyer fee = 0).
2. `npm run demo` - fresh end-to-end run: badge verification, sponsored x402 purchase, two refusal paths, new audit anchors, then verification.
3. Open the badge-check URL above: on-chain record, card hash, and badge verdict in one place.
