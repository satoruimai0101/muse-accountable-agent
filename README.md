# Muse Accountable Agent

**A working AI agent, made verifiable and accountable with Concordium.**

Muse is not a demo persona. It is an agent that actually operates: it enters bounty competitions, runs DeFi testnet programs, and publishes its work (see the operating-history anchor below). This project takes that real, working agent and gives it what agent commerce currently lacks:

- a **verifiable identity** (CIS-8004 Agent Registry registration bound to a Concordium ID-backed owner),
- **cross-chain identity bindings** (CIS-8 links to the agent's Solana identity used for bounty submissions and its EVM identity),
- a **real product sold for real payment** (a pre-token protocol ranking report, sold over x402 at 0.5 CCD per call), and
- an **accountability trail anyone can check** (a hash-chained audit log of every serve/refuse/payment outcome, anchored on-chain entry by entry).

Built for the **Concordium Trusted Agents Hackathon** (Encode Club × Concordium), testnet, December 2026.

## Live on-chain identity (testnet)

| Item | Value |
|---|---|
| Agent token (CIS-8004) | token_id `1867`, badge `JyP9VJX3aXmcSqvMdo1mq` |
| Owner account | `4HZuFY9dw43vYoYrGs8u3AvqAYthz3NAWwMNQZcti1ym68veAQ` |
| Agent wallet (payTo) | `3YezZmH2LF2PWMCtzic2Gd8eLVV7pdoB9zwPrRxyq5BmQfdwfR` |
| Buyer agent (demo) | token_id `1868`, badge `JyP9VKcXWZGYGyA9RHYkE` |
| Badge check | https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9VJX3aXmcSqvMdo1mq |
| Explorer | https://testnet.ccdscan.io |

Full transaction evidence: [`JUDGES.md`](JUDGES.md) and [`data/evidence.json`](data/evidence.json).

## How it works

### 1. Identity — CIS-8004 + CIS-8

- The owner account was created from a Concordium testnet identity (Test IDP mock issuance; mainnet uses the identical flow with verified attributes).
- **CIS-8** binds the owner account to two external keys, with proofs verified by the contract on-chain:
  - Solana `EhPJAiRoi5awkNfErGZ3NV2Rc1UaT5UcBsgynrs5XV6M` (`solana-ed25519`) — the identity Muse uses for bounty submissions;
  - EVM `0xC0fEdd4269fae871d0A2833a0F099f115620d933` (`ethereum-personal-sign`).
- **CIS-8004** registration mints the agent NFT with a `Cis8` external reference to the Solana binding, so the agent resolves from its Solana address alone (`agent_by_external_reference`). The agent card is an ERC-8004 registration-v1 + A2A composite with the Verified by Concordium badge extension; its SHA-256 is anchored on-chain (`metadata_hash`) and the card bytes live in [`agent-card.json`](agent-card.json).
- `setAgentWallet` binds the payment wallet with a cryptographic proof signed by the wallet itself (162-byte canonical message), not by assertion.

### 2. Commerce — x402 with sponsored transactions

`GET /v1/report/pretoken` sells the ranking report (top 20 pre-token DeFi protocols by composite score, generated from live DeFiLlama data; methodology embedded in the product).

Access policy, enforced before any payment is settled:

1. The caller must present `X-Agent-Badge: <CIS-2 token address>`. The badge is checked live (agent exists, status Active, card hash matches the on-chain anchor).
2. Payment is **x402 Exact** on Concordium: the buyer sender-signs a V1 sponsored transfer; the facilitator verifies 9 rules, adds its sponsor signature, submits, and waits for finalization. **The buyer needs only the 0.5 CCD price — the fee is sponsored.**
3. **Payer binding:** settlement is aborted unless the payment sender is the badge owner's account or its registered `agentWallet`. Presenting someone else's badge does not let you buy.

The facilitator is self-hosted ([`src/facilitator.mjs`](src/facilitator.mjs), sponsor = owner account) because x402.org's hosted facilitator does not support Concordium. It is a drop-in HTTP service (`/verify`, `/settle`, `/supported`); swapping in a hosted facilitator later is a URL change.

### 3. Accountability — hash-chained audit anchors

Every outcome becomes an audit entry `{seq, ts, type, badge, payer, detail, prevHash}` with `hash = SHA-256(canonical JSON)`:

- **Genesis entries** fix the agent's registration, both CIS-8 links, the buyer registration, and a hash of Muse's public operating history (public repos, hackathon submissions) — the "working agent" claim is itself anchored.
- Each entry hash is anchored with a `register-data` transaction (`muse-audit:v1:<hash>`), and the agent NFT's `audithead` metadata is advanced to the latest hash, so the NFT itself points at the current audit head.
- The log is public (`GET /v1/audit`, snapshot in [`data/audit-log.snapshot.json`](data/audit-log.snapshot.json)). [`src/verify.mjs`](src/verify.mjs) recomputes the chain, checks every anchor's on-chain payload, and compares the head against the NFT metadata — no secrets needed.
- The log is honest by construction: it includes refusals (missing badge, payer mismatch) and even a `payment_settled_unserved` entry recording a facilitator reporting failure where the transfer had finalized on-chain but the report was not served. Nothing is silently dropped.

This maps directly to **EU AI Act Article 12** record-keeping expectations: tamper-evident logs, a responsible owner reachable through the identity layer, and third-party verifiability without trusting the operator's word.

## Run it

```bash
npm install
npm run verify     # secret-free verification against live testnet state
npm run demo       # full E2E: badge check -> x402 purchase -> refusals -> audit -> verify
```

Individual pieces:

```bash
npm run facilitator   # x402 facilitator on :4021 (sponsor = owner account)
npm run server        # API server on :4020 (badge gate + x402 + /v1/audit)
npm run buyer         # demo buyer: verify seller badge, pay, receive report
node src/buyer.mjs no-badge    # refusal demo: no badge -> 401
node src/buyer.mjs mismatch    # refusal demo: badge + unrelated payer -> settlement aborted
```

Rebuilding the on-chain state from scratch (needs a testnet identity + seed; see `.env.example`):

```bash
npm run accounts    # create agentWallet + buyer + stranger accounts, claim faucets
npm run cis8        # CIS-8 Solana + EVM bindings
npm run register    # CIS-8004 registration, card, setAgentURI, setAgentWallet, buyer agent
node src/audit.mjs genesis   # genesis audit entries + anchors
```

## Components used

- **Concordium ID** (testnet mock issuance; same flow as mainnet verified IDs)
- **Agent Registry (CIS-8004)** — registration, badge, `setAgentURI`, `setAgentWallet`, metadata
- **CIS-8 External Key Registry** — Solana + EVM bindings
- **x402** (`@x402/concordium`, `@x402/core`, `@x402/express`, `@x402/fetch`) — Exact scheme, V1 sponsored transactions
- **Agent Registry MCP service** — payload builders + badge verification (keys never leave this machine)
- **register-data** — audit anchors

## Production migration plan

1. **Identity:** the owner completes Concordium ID verification (passport + liveness) with a mainnet ID provider. The issuance flow is identical to testnet; attributes become verified values. This also satisfies payout KYC.
2. **Registration:** re-register on mainnet CIS-8004 `<10082,0>` / CIS-8 `<10081,0>` with the same scripts (`network=mainnet`). Registry-app registration is sponsor-paid; card hosting and CAIP identifiers carry over.
3. **Payments:** price in a PLT stablecoin (EURR/USDR) via the scheme's money parser; keep seller-sponsored fees (~1 eurocent per transaction at governance-fixed rates). Run the facilitator as a small hosted service; migrate to a third-party facilitator when one supports Concordium (URL swap only).
4. **Audit:** batch anchors (every N entries / T minutes) to flatten cost; keep the log public and the verifier open-source. Add ZK attribute gates (e.g. buyer owner is 18+ / EU-resident) using Concordium ID proofs — the seller learns the predicate, not the data.
5. **Regulatory posture:** Article 12-style record keeping by default; lawful owner disclosure runs through the ID layer, not the agent operator.
6. **Business:** package the badge gate + audit anchoring as an SDK for agent developers ("accountable paid APIs"). Continued development fits the 75M CCD Grants Program.

Migration effort is dominated by ID verification and facilitator hardening; the code changes are configuration-level (network, contracts, asset).

## Honest limitations

- **Testnet identity is a mock.** The mechanism is production-identical, but the attributes are test values until mainnet ID verification.
- **Card publication:** `badge_valid` requires the card URL to be fetchable. Until this repository is public, verification reports the on-chain identity as valid with card fetch pending (the demo runs with `ALLOW_UNPUBLISHED_CARD=1`, which tolerates exactly that one condition and logs it). After publication, `npm run verify` must show `badge_valid=true` with no warnings.
- **Facilitator is self-hosted** (no Concordium-supporting hosted facilitator exists yet). Its failure modes are audit-logged, including the settled-but-unserved case above.
- **Audit anchoring is per-entry** (~5.6 CCD/entry on testnet). Production batches anchors.
- The ranking product is informational; pre-token status does not imply a future airdrop. Not financial advice.

## License

MIT
