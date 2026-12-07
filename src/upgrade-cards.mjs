// Upgrade both cards to full ERC-8004 registration-v1 + A2A composites:
// add type/x402Support/active/services, re-inject the badge via
// build_agent_badge (keeps extension conformance), then pin the new hash
// with setAgentURI.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BUILD_DIR, loadEvidence, saveEvidence, explorerTx } from './config.mjs';
import { callTool } from './mcp.mjs';
import { accountFor, sendMcpUpdate } from './chain.mjs';

const ev = loadEvidence();

async function upgrade({ label, cardFile, tokenId, account, extra }) {
    const current = fs.readFileSync(path.join(BUILD_DIR, cardFile), 'utf8');
    const card = JSON.parse(current);
    Object.assign(card, extra);
    const merged = JSON.stringify(card, null, 2);
    const res = await callTool('build_agent_badge', {
        card_json: merged,
        owner_account: account.address,
        token_id: tokenId,
    });
    const json = res.agent_card_json || res.card_json || res.json;
    const hash = res.sha256_hex || res.sha256 || res.metadata_hash_hex;
    if (!json || !hash) throw new Error(`${label}: unexpected build_agent_badge response keys: ${Object.keys(res).join(', ')}`);
    const localHash = crypto.createHash('sha256').update(json, 'utf8').digest('hex');
    if (localHash !== hash.toLowerCase()) throw new Error(`${label}: hash mismatch builder=${hash} local=${localHash}`);
    fs.writeFileSync(path.join(BUILD_DIR, cardFile), json);
    console.log(`${label}: upgraded card sha256 ${localHash}, x402Support=${JSON.parse(json).x402Support}`);

    const payload = await callTool('build_set_agent_uri', {
        token_id: tokenId,
        metadata_hash_hex: localHash,
        sender: account.address,
    });
    const { hash: tx } = await sendMcpUpdate(payload, account, `${label}-setAgentURI-v2`);
    return { hash: localHash, tx };
}

const owner = accountFor(0, ev.accounts.owner.address);
const buyerOwner = accountFor(2, ev.accounts.buyer.address);

const sellerUp = await upgrade({
    label: 'seller',
    cardFile: 'agent-card.json',
    tokenId: ev.agents.seller.tokenId,
    account: owner,
    extra: {
        type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
        x402Support: true,
        active: true,
        services: [
            { name: 'pretoken-report', endpoint: 'GET /v1/report/pretoken', version: '1.0.0' },
            { name: 'audit-log', endpoint: 'GET /v1/audit', version: '1.0.0' },
            { name: 'badge-gate', endpoint: 'X-Agent-Badge header + x402 PAYMENT-SIGNATURE', version: '1.0.0' },
        ],
    },
});
ev.agents.seller.cardHash = sellerUp.hash;
ev.agents.seller.tokenAddress = ev.agents.seller.record.token_address;
ev.txs.setAgentUriSellerV2 = { hash: sellerUp.tx, explorer: explorerTx(sellerUp.tx) };

const buyerUp = await upgrade({
    label: 'buyer',
    cardFile: 'buyer-card.json',
    tokenId: ev.agents.buyer.tokenId,
    account: buyerOwner,
    extra: {
        type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
        x402Support: true,
        active: true,
        services: [{ name: 'badge-verify-pay', endpoint: 'x402 client with badge verification', version: '1.0.0' }],
    },
});
ev.agents.buyer.cardHash = buyerUp.hash;
ev.agents.buyer.tokenAddress = ev.agents.buyer.record.token_address;
ev.txs.setAgentUriBuyerV2 = { hash: buyerUp.tx, explorer: explorerTx(buyerUp.tx) };

saveEvidence(ev);
console.log('CARD UPGRADE DONE');
