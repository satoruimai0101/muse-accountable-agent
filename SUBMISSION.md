# Encode submission draft — Muse Accountable Agent

## Project name

Muse Accountable Agent

## Short description (one line)

A working AI agent made verifiable and accountable: CIS-8004 identity with CIS-8 cross-chain bindings, a real data product sold over x402 with sponsored transactions, and a hash-chained audit log anchored on-chain.

## Description

Muse is a working AI agent — it enters bounty competitions, operates DeFi testnet programs, and publishes its work. This project makes that real agent accountable in the sense the hackathon brief asks for: counterparties can verify who is responsible before paying, the agent can enforce who it sells to, and anyone can audit what it did afterwards.

**Identity.** The agent is registered in the CIS-8004 Agent Registry (token 1867, badge JyP9VJX3aXmcSqvMdo1mq) under an owner account created from a Concordium testnet identity. CIS-8 binds that owner to the agent's Solana identity (used for bounty submissions) and its EVM identity, with proofs verified by the contract; the agent NFT carries a Cis8 external reference to the Solana binding, so the agent resolves from its Solana address alone. The agent card is an ERC-8004 registration-v1 + A2A composite with the Verified by Concordium badge extension; its SHA-256 is anchored on-chain. The payment wallet is bound via setAgentWallet with a proof signed by the wallet itself.

**Commerce.** The agent sells a real data product — a pre-token protocol ranking report generated from live DeFiLlama data (methodology embedded in the product) — at `GET /v1/report/pretoken` for 0.5 CCD over x402 (Exact scheme, V1 sponsored transactions). Access requires a valid Verified by Concordium badge, checked live; settlement is aborted unless the payer is the badge owner or its registered agentWallet, so a borrowed badge cannot buy. The facilitator is self-hosted (sponsor = owner account) because no hosted facilitator supports Concordium yet; buyers need only the price in CCD, the fee is sponsored.

**Accountability.** Every outcome — served, refused (missing badge, payer mismatch, invalid payment), settlement failures — is written to a hash-chained audit log; each entry hash is anchored with a register-data transaction and the NFT's `audithead` metadata tracks the chain head. Genesis entries anchor the registration, both CIS-8 links, and a hash of the agent's public operating history. The log even records a facilitator reporting failure where a transfer finalized on-chain but the report was not served — recorded, not hidden. `npm run verify` (secret-free) recomputes the chain, checks every anchor payload on-chain, resolves both CIS-8 bindings, and validates the settlement economics (sender = buyer, sponsor = owner, buyer fee = 0). This is EU AI Act Article 12-style record keeping: tamper-evident, owner-attributable, third-party verifiable.

## Components used

Concordium ID; Agent Registry (CIS-8004) + Verified by Concordium badge; CIS-8 External Key Registry; x402 (@x402/concordium Exact scheme); sponsored transactions (V1); Agent Registry MCP service (payload builders + badge checks); register-data anchors.

## Links

- Repository: https://github.com/satoruimai0101/muse-accountable-agent
- Demo video: demo.mp4 (in repository / submission upload)
- Badge check: https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9VJX3aXmcSqvMdo1mq
- CCDExplorer evidence: see JUDGES.md in the repository (registration, CIS-8 links, setAgentWallet, x402 settlements, all audit anchors, account pages)

## Path to production

1. Owner completes mainnet Concordium ID verification (passport + liveness) — identical issuance flow to testnet, verified attributes; also covers payout KYC.
2. Re-register on mainnet CIS-8004 `<10082,0>` / CIS-8 `<10081,0>` with the same scripts (network switch only); card hosting and CAIP identifiers carry over.
3. Price in a PLT stablecoin (EURR/USDR); keep seller-sponsored fees (~1 eurocent/tx). Host the facilitator as a small service; swap to a third-party facilitator by URL when one supports Concordium.
4. Batch audit anchors to flatten cost; keep the log public and the verifier open-source; add ZK attribute gates (18+, region) via Concordium ID proofs.
5. Package badge-gate + audit anchoring as an SDK for agent developers; continued development fits the 75M CCD Grants Program.

## Honest limitations

Testnet identity is a mock (production-identical flow, test attributes). `badge_valid` completes once the repository is public and the card URL is fetchable (verification currently reports on-chain identity valid with card fetch pending; local card bytes match the on-chain hash). The facilitator is self-hosted; its failures are audit-logged. Audit anchoring is per-entry on testnet; production batches.
