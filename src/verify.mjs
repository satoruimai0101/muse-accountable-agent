// Public verification script - no secrets required.
// Run from a clean clone:  npm install && npm run verify
// Checks, against live Concordium testnet state:
//   1. Seller agent record (Active, owner, agentWallet, card hash anchor)
//   2. Agent card bytes hash == on-chain metadata_hash (local file + public URL when fetchable)
//   3. Badge verdict (check-badge)
//   4. CIS-8 bindings: Solana + EVM keys resolve to the seller owner; agent resolves by external reference
//   5. Buyer agent record
//   6. Audit chain recomputation + every anchor tx carries muse-audit:v1:<hash> + audithead metadata == head
//   7. x402 settlement tx (buyer -> agentWallet, sponsored)
//   8. Explorer (CCDScan) liveness for every evidence transaction
import './env.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { TransactionHash } from '@concordium/web-sdk';
import { BUILD_DIR, DATA_DIR, STATE_DIR, explorerTx } from './config.mjs';
import { callTool } from './mcp.mjs';
import { client } from './chain.mjs';
import { stableStringify, entryHash, GENESIS_PREV } from './audit.mjs';

let fails = 0;
let warns = 0;
function pass(msg) { console.log(`PASS  ${msg}`); }
function warn(msg) { warns++; console.log(`WARN  ${msg}`); }
function fail(msg) { fails++; console.log(`FAIL  ${msg}`); }
function check(cond, msg) { cond ? pass(msg) : fail(msg); }

function loadJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }
const evidence = loadJson(fs.existsSync(path.join(DATA_DIR, 'evidence.json')) ? path.join(DATA_DIR, 'evidence.json') : path.join(STATE_DIR, 'evidence.json'));
const auditLog = loadJson(fs.existsSync(path.join(DATA_DIR, 'audit-log.snapshot.json')) ? path.join(DATA_DIR, 'audit-log.snapshot.json') : path.join(STATE_DIR, 'audit-log.json'));

const seller = evidence.agents.seller;
const buyer = evidence.agents.buyer;
console.log(`Verifying Muse Accountable Agent (token ${seller.tokenId}, badge ${seller.tokenAddress}) on Concordium testnet\n`);

// 1. seller record
const record = await callTool('agent_of', { token_id: seller.tokenId });
check(record?.status === 'Active', `seller agent Active (status=${record?.status})`);
check(record?.owner_account === evidence.accounts.owner.address, 'seller owner matches evidence');
const wallet = await callTool('get_agent_wallet', { token_id: seller.tokenId });
check(wallet?.agent_wallet === evidence.accounts.agentWallet.address, `agentWallet == ${evidence.accounts.agentWallet.address}`);

// 2. card hash
const cardBytes = fs.readFileSync(path.join(BUILD_DIR, 'agent-card.json'), 'utf8');
const cardHash = crypto.createHash('sha256').update(cardBytes, 'utf8').digest('hex');
check(cardHash === record?.metadata_hash_hex, `local agent-card.json sha256 == on-chain metadata_hash (${cardHash.slice(0, 16)}...)`);
try {
    const res = await fetch(record.agent_uri, { signal: AbortSignal.timeout(20000) });
    if (res.status === 200) {
        const fetchedHash = crypto.createHash('sha256').update(await res.text(), 'utf8').digest('hex');
        check(fetchedHash === record.metadata_hash_hex, 'public card URL bytes hash == on-chain metadata_hash');
    } else {
        warn(`public card URL returned HTTP ${res.status} (repository not published yet); local bytes verified instead`);
    }
} catch (e) {
    warn(`public card URL fetch failed (${e.message}); local bytes verified instead`);
}

// 3. badge verdict
const verdict = await callTool('check_badge', { id: seller.tokenAddress });
if (verdict?.badge_valid) pass('check-badge: badge_valid=true');
else if (verdict?.checks?.on_chain_agent_found && verdict?.checks?.status_active && !verdict?.checks?.card_fetched)
    warn('check-badge: on-chain identity valid; card fetch pending repository publication');
else fail(`check-badge: ${JSON.stringify(verdict?.checks)}`);

// 4. CIS-8 bindings
for (const chainKey of ['solana', 'evm']) {
    const b = evidence.cis8[chainKey];
    const lookup = await callTool('owner_of_key', { external_key: { namespace: b.namespace, key_type: b.keyType, public_key_hex: b.publicKeyHex } });
    check(lookup?.owner === evidence.accounts.owner.address && lookup?.status === 'Active', `CIS-8 ${chainKey} key resolves to seller owner (Active)`);
}
const byRef = await callTool('agent_by_external_reference', {
    external_reference: {
        contract_address: { index: 12801, subindex: 0 },
        kind: 'Cis8',
        key: { namespace: 'solana:mainnet', key_type: 'ed25519', public_key_hex: evidence.cis8.solana.publicKeyHex },
    },
});
check(String(byRef?.token_id) === String(seller.tokenId), `agent resolves by Solana external reference (token ${byRef?.token_id})`);

// 5. buyer record
const buyerRecord = await callTool('agent_of', { token_id: buyer.tokenId });
check(buyerRecord?.status === 'Active', `buyer agent Active (token ${buyer.tokenId})`);

// 6. audit chain + anchors
let prev = GENESIS_PREV;
let chainOk = true;
for (const e of auditLog.entries) {
    if (e.prevHash !== prev || entryHash(e) !== e.hash) { chainOk = false; fail(`audit chain broken at seq ${e.seq}`); break; }
    prev = e.hash;
}
if (chainOk) pass(`audit hash chain recomputes (${auditLog.entries.length} entries, head ${prev.slice(0, 16)}...)`);
for (const e of auditLog.entries) {
    if (!e.anchorTx) { fail(`audit #${e.seq} has no anchor tx`); continue; }
    const st = await client.getBlockItemStatus(TransactionHash.fromHexString(e.anchorTx));
    const dataHex = st.outcome?.summary?.dataRegistered?.data;
    const data = dataHex ? Buffer.from(dataHex, 'hex').toString('utf8') : null;
    check(st.status === 'finalized' && data === `muse-audit:v1:${e.hash}`, `audit #${e.seq} anchor tx carries entry hash`);
}
const headMeta = await callTool('get_metadata', { token_id: seller.tokenId, key: 'audithead' });
check(headMeta?.value_text === prev, 'on-chain audithead metadata == audit chain head');

// 7. x402 settlement
const settleHash = evidence.txs.x402Settle?.hash;
if (settleHash) {
    const st = await client.getBlockItemStatus(TransactionHash.fromHexString(settleHash));
    const s = st.outcome?.summary;
    check(st.status === 'finalized', `x402 settlement finalized (${settleHash.slice(0, 12)}...)`);
    check(String(s?.sender) === evidence.accounts.buyer.address, 'settlement sender == buyer account');
    check(String(s?.sponsor?.sponsor) === evidence.accounts.owner.address, 'settlement sponsor == facilitator (owner) account');
    const amtMicro = s?.transfer?.amount?.microCcdAmount ?? s?.transfer?.amount;
    check(String(amtMicro) === '500000' && String(s?.transfer?.to) === evidence.accounts.agentWallet.address, 'settlement transfers 0.5 CCD to agentWallet');
    check(String(s?.cost?.microCcdAmount ?? s?.cost) === '0', 'buyer paid zero fee (sponsored)');
    console.log(`      settlement: sponsor fee ${Number(s?.sponsor?.cost?.microCcdAmount ?? s?.sponsor?.cost) / 1e6} CCD paid by facilitator; buyer paid only the 0.5 CCD price`);
    console.log(`      explorer: ${explorerTx(settleHash)}`);
} else {
    warn('no x402 settlement recorded yet');
}

// 8. explorer liveness via CCDScan GraphQL
async function ccdscanFind(hash) {
    const res = await fetch('https://api-ccdscan-fungy.testnet.concordium.com/api/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: `{ search(query: "${hash}") { transactions { nodes { transactionHash block { blockHeight } } } } }` }),
        signal: AbortSignal.timeout(30000),
    });
    const j = await res.json();
    return j?.data?.search?.transactions?.nodes?.some((n) => n.transactionHash === hash);
}
let explorerOk = 0;
let explorerTotal = 0;
for (const [name, t] of Object.entries(evidence.txs)) {
    explorerTotal++;
    try {
        if (await ccdscanFind(t.hash)) explorerOk++;
        else fail(`CCDScan cannot find ${name} tx ${t.hash.slice(0, 12)}...`);
    } catch (e) {
        warn(`CCDScan lookup failed for ${name} (${e.message})`);
    }
}
if (explorerOk === explorerTotal) pass(`CCDScan resolves all ${explorerTotal} evidence transactions`);

console.log(`\nResult: ${fails} FAIL, ${warns} WARN`);
process.exit(fails > 0 ? 1 : 0);
