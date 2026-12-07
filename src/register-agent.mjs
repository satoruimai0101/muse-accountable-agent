// CIS-8004 agent registration: build card -> register -> regenerate card with
// token_id -> setAgentURI -> setAgentWallet (seller). Also registers the demo
// buyer agent. Card bytes are written verbatim to agent-card.json /
// buyer-card.json; the on-chain metadata_hash is the SHA-256 of those bytes.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BUILD_DIR, AGENT_CARD_URL, BUYER_CARD_URL, REPO_URL, MCP_REST, loadEvidence, saveEvidence, explorerTx } from './config.mjs';
import { callTool } from './mcp.mjs';
import { accountFor, sendMcpUpdate } from './chain.mjs';

const ev = loadEvidence();
const owner = accountFor(0, ev.accounts.owner.address);
const agentWalletAcc = accountFor(1, ev.accounts.agentWallet.address);
const buyerOwner = accountFor(2, ev.accounts.buyer.address);

function ed25519SignSeed(seedHex, message) {
    const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), Buffer.from(seedHex, 'hex')]);
    const key = crypto.createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
    return crypto.sign(null, message, key);
}

async function ownerTokenIds(address) {
    const res = await callTool('agents_by_owner', { owner_account: address });
    const agents = res.agents || res || [];
    return new Map(agents.map((a) => [String(a.token_id), a]));
}

async function buildCard(args) {
    const res = await callTool('build_agent_card', args);
    const json = res.agent_card_json || res.card_json || res.json || res.card;
    const hash = res.sha256_hex || res.sha256 || res.metadata_hash_hex || res.hash || res.agent_card_sha256;
    if (!json || !hash) throw new Error('unexpected build_agent_card response keys: ' + Object.keys(res).join(', '));
    const localHash = crypto.createHash('sha256').update(json, 'utf8').digest('hex');
    if (localHash !== hash.toLowerCase()) throw new Error(`card hash mismatch: builder ${hash} local ${localHash}`);
    return { json, hash: localHash };
}

async function registerAgent({ label, account, cardArgs, cardFile, chainExternalReference, walletAccount }) {
    const before = await ownerTokenIds(account.address);
    const v1 = await buildCard({ ...cardArgs, token_id: null });
    fs.writeFileSync(path.join(BUILD_DIR, cardFile), v1.json);
    console.log(`${label}: card v1 sha256 ${v1.hash}`);

    const regPayload = await callTool('build_register', {
        sender: account.address,
        agent_uri: cardArgs.agent_uri,
        metadata_hash_hex: v1.hash,
        external_reference: chainExternalReference || null,
        initial_metadata: [{ key: 'homepage', value_hex: Buffer.from(REPO_URL, 'utf8').toString('hex') }],
    });
    const { hash: regHash } = await sendMcpUpdate(regPayload, account, `${label}-register`);

    const after = await ownerTokenIds(account.address);
    let tokenId = null;
    for (const id of after.keys()) if (!before.has(id)) tokenId = id;
    if (!tokenId) {
        // fall back: match by agent_uri
        for (const [id, a] of after) if (a.agent_uri === cardArgs.agent_uri) tokenId = id;
    }
    if (!tokenId) throw new Error(`${label}: token_id not found after register`);
    console.log(`${label}: token_id ${tokenId}`);

    const finalCard = await buildCard({ ...cardArgs, token_id: tokenId });
    fs.writeFileSync(path.join(BUILD_DIR, cardFile), finalCard.json);
    console.log(`${label}: final card sha256 ${finalCard.hash}`);

    const uriPayload = await callTool('build_set_agent_uri', {
        token_id: tokenId,
        agent_uri: cardArgs.agent_uri,
        metadata_hash_hex: finalCard.hash,
        sender: account.address,
    });
    const { hash: uriHash } = await sendMcpUpdate(uriPayload, account, `${label}-setAgentURI`);

    let walletHash = null;
    if (walletAccount) {
        const deadline = Date.now() + 3600000;
        const canon = await callTool('set_agent_wallet_canonical_bytes', {
            token_id: tokenId,
            new_wallet: walletAccount.address,
            deadline_unix_ms: deadline,
        });
        const canonHex = canon.canonical_bytes_hex || canon.bytes_hex || canon.canonical_hex;
        const sig = ed25519SignSeed(walletAccount.signingKeyHex, Buffer.from(canonHex, 'hex'));
        const walletPayload = await callTool('build_set_agent_wallet', {
            token_id: tokenId,
            new_wallet: walletAccount.address,
            deadline_unix_ms: deadline,
            signature_hex: sig.toString('hex'),
            sender: account.address,
        });
        const r = await sendMcpUpdate(walletPayload, account, `${label}-setAgentWallet`);
        walletHash = r.hash;
    }

    const record = await callTool('agent_of', { token_id: tokenId });
    console.log(`${label}: agent_of:`, JSON.stringify(record).slice(0, 600));
    const tokenAddr = await callTool('token_address', { token_id: tokenId }).catch((e) => ({ error: e.message }));
    console.log(`${label}: token_address:`, JSON.stringify(tokenAddr).slice(0, 300));

    return { tokenId, regHash, uriHash, walletHash, cardHash: finalCard.hash, record, tokenAddr };
}

// ---- seller (Muse) ----
const seller = await registerAgent({
    label: 'seller',
    account: owner,
    cardFile: 'agent-card.json',
    walletAccount: agentWalletAcc,
    chainExternalReference: {
        contract_address: { index: 12801, subindex: 0 },
        kind: 'Cis8',
        key: { namespace: 'solana:mainnet', key_type: 'ed25519', public_key_hex: ev.cis8.solana.publicKeyHex },
    },
    cardArgs: {
        name: 'Muse Accountable Agent',
        description:
            'Muse is a working AI agent: it enters bounty competitions, operates DeFi testnet programs, and publishes its work. This registration makes that agent verifiable and accountable. Its identity is bound to a Concordium ID-backed owner account and cross-linked via CIS-8 to its Solana identity (used for bounty submissions) and its EVM identity. It sells a real data product - a pre-token protocol ranking report - over x402 with sponsored transactions, only to buyers presenting a valid Verified by Concordium badge whose payer matches the badge owner or registered agent wallet. Every serve/refuse/payment outcome is written to a hash-chained audit log anchored on-chain with register-data transactions, so anyone can verify what the agent did.',
        agent_uri: AGENT_CARD_URL,
        owner_account: owner.address,
        agent_wallet: agentWalletAcc.address,
        version: '1.0.0',
        provider: { organization: 'Muse (working agent)', url: REPO_URL },
        documentation_url: REPO_URL,
        external_reference: { kind: 'Cis8', namespace: 'solana:mainnet', identifier: ev.cis8.solana.address },
        services: {
            reportApi: 'GET /v1/report/pretoken - x402 paid, 0.5 CCD, badge-gated',
            auditApi: 'GET /v1/audit - public hash-chained audit log with on-chain anchors',
            badgeCheck: `${MCP_REST}/v1/check-badge/<tokenAddress>`,
            repository: REPO_URL,
        },
        skills: [
            {
                id: 'pretoken-report',
                name: 'Pre-token protocol ranking report',
                description: 'Ranked report of pre-token DeFi protocols (TVL, 7d momentum, chains, signals), generated from live DeFiLlama data. Sold over x402 at 0.5 CCD per call to badge-verified agents.',
                tags: ['defi', 'data', 'x402', 'paid-api'],
            },
            {
                id: 'audit-verify',
                name: 'Audit trail verification',
                description: 'Publishes a hash-chained audit log of every serve/refuse/payment decision, each entry anchored on-chain. Anyone can recompute the chain and check the anchors with the open verification script.',
                tags: ['audit', 'accountability', 'transparency'],
            },
            {
                id: 'accountability-report',
                name: 'Agent accountability disclosure',
                description: 'Discloses on-chain identity bindings (CIS-8004 registration, CIS-8 Solana/EVM links, agent wallet) and operating history anchors so counterparties can assess who is responsible before paying.',
                tags: ['identity', 'trust', 'eu-ai-act'],
            },
        ],
    },
});
ev.agents.seller = {
    tokenId: seller.tokenId,
    owner: owner.address,
    agentWallet: agentWalletAcc.address,
    cardUrl: AGENT_CARD_URL,
    cardHash: seller.cardHash,
    tokenAddress: seller.tokenAddr?.token_address || seller.tokenAddr?.address || null,
    record: seller.record,
};
ev.txs.registerSeller = { hash: seller.regHash, explorer: explorerTx(seller.regHash) };
ev.txs.setAgentUriSeller = { hash: seller.uriHash, explorer: explorerTx(seller.uriHash) };
if (seller.walletHash) ev.txs.setAgentWallet = { hash: seller.walletHash, explorer: explorerTx(seller.walletHash) };
saveEvidence(ev);

// ---- buyer (demo) ----
const buyer = await registerAgent({
    label: 'buyer',
    account: buyerOwner,
    cardFile: 'buyer-card.json',
    walletAccount: null,
    chainExternalReference: null,
    cardArgs: {
        name: 'Muse Buyer Agent (demo)',
        description:
            'Demo buyer agent for the Muse Accountable Agent marketplace flow. It verifies the seller badge (Verified by Concordium) before paying, then purchases the pre-token protocol ranking report over x402 using a sponsored transaction: the buyer holds only the price in CCD while the facilitator sponsors the fee.',
        agent_uri: BUYER_CARD_URL,
        owner_account: buyerOwner.address,
        version: '1.0.0',
        provider: { organization: 'Muse (working agent)', url: REPO_URL },
        documentation_url: REPO_URL,
        skills: [
            {
                id: 'badge-verify-pay',
                name: 'Verify badge and pay',
                description: 'Checks a counterparty agent badge and card hash, then pays for API access over x402 with a sponsored transaction.',
                tags: ['x402', 'verification', 'buyer'],
            },
        ],
    },
});
ev.agents.buyer = {
    tokenId: buyer.tokenId,
    owner: buyerOwner.address,
    cardUrl: BUYER_CARD_URL,
    cardHash: buyer.cardHash,
    tokenAddress: buyer.tokenAddr?.token_address || buyer.tokenAddr?.address || null,
    record: buyer.record,
};
ev.txs.registerBuyer = { hash: buyer.regHash, explorer: explorerTx(buyer.regHash) };
ev.txs.setAgentUriBuyer = { hash: buyer.uriHash, explorer: explorerTx(buyer.uriHash) };
saveEvidence(ev);

console.log('REGISTER DONE', JSON.stringify({ sellerTokenId: seller.tokenId, buyerTokenId: buyer.tokenId }));
