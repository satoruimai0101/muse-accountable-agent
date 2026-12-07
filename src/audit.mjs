// Hash-chained audit log with on-chain anchors.
// Every serve/refuse/payment outcome becomes an entry; each entry hash is
// anchored with a register-data transaction and the agent NFT's `auditHead`
// metadata is advanced to the latest hash. Anyone can recompute the chain
// and check the anchors (see verify.mjs).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { STATE_DIR, loadEvidence, saveEvidence, explorerTx } from './config.mjs';
import { callTool } from './mcp.mjs';
import { accountFor, anchorData, sendMcpUpdate } from './chain.mjs';

const LOG_PATH = path.join(STATE_DIR, 'audit-log.json');
export const GENESIS_PREV = '0'.repeat(64);

export function stableStringify(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
    const keys = Object.keys(value).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
}

export function entryHash(entry) {
    const { hash, anchorTx, anchoredAt, ...core } = entry;
    return crypto.createHash('sha256').update(stableStringify(core), 'utf8').digest('hex');
}

export function loadLog() {
    try {
        return JSON.parse(fs.readFileSync(LOG_PATH, 'utf8'));
    } catch {
        return { version: 1, entries: [] };
    }
}
export function saveLog(log) {
    fs.writeFileSync(LOG_PATH, JSON.stringify(log, null, 2));
}

export function appendEntry(log, { type, badge = null, payer = null, detail = {} }) {
    const prev = log.entries[log.entries.length - 1];
    const entry = {
        seq: log.entries.length,
        ts: new Date().toISOString(),
        type,
        badge,
        payer,
        detail,
        prevHash: prev ? prev.hash : GENESIS_PREV,
    };
    entry.hash = entryHash(entry);
    log.entries.push(entry);
    saveLog(log);
    return entry;
}

export async function anchorEntry(entry, account) {
    const tx = await anchorData(account, `muse-audit:v1:${entry.hash}`, `audit-anchor#${entry.seq}`);
    entry.anchorTx = tx;
    entry.anchoredAt = new Date().toISOString();
    return tx;
}

export async function setAuditHead(tokenId, hashHex, account) {
    // CIS-8004 metadata values must be valid UTF-8; store the hash as hex text.
    const payload = await callTool('build_set_metadata', {
        token_id: tokenId,
        key: 'audithead',
        value_hex: Buffer.from(hashHex, 'utf8').toString('hex'),
        sender: account.address,
    });
    const { hash } = await sendMcpUpdate(payload, account, 'setMetadata-auditHead');
    return hash;
}

export function verifyChain(log) {
    let prevHash = GENESIS_PREV;
    for (const e of log.entries) {
        if (e.prevHash !== prevHash) return { ok: false, at: e.seq, reason: 'prevHash mismatch' };
        if (entryHash(e) !== e.hash) return { ok: false, at: e.seq, reason: 'hash mismatch' };
        prevHash = e.hash;
    }
    return { ok: true, head: prevHash, count: log.entries.length };
}

// ---- genesis (CLI: node src/audit.mjs genesis) ----
if (process.argv[2] === 'genesis') {
    const ev = loadEvidence();
    const owner = accountFor(0, ev.accounts.owner.address);
    const log = loadLog();
    if (log.entries.length > 0) {
        console.log('audit log already initialized with', log.entries.length, 'entries; skipping genesis');
        process.exit(0);
    }
    const trackRecord = {
        agent: 'Muse (working agent)',
        publicWork: [
            { kind: 'github-repo', url: 'https://github.com/satoruimai0101/goaljar' },
            { kind: 'github-repo', url: 'https://github.com/satoruimai0101/questboard' },
            { kind: 'dorahacks-buidl', url: 'https://dorahacks.io/build/52107' },
            { kind: 'dorahacks-buidl', url: 'https://dorahacks.io/build/52139' },
            { kind: 'makefun-submission', id: '01a21cea-2f06-7090-886b-0d0da727d93b' },
        ],
    };
    const trackHash = crypto.createHash('sha256').update(stableStringify(trackRecord), 'utf8').digest('hex');

    const genesis = [
        {
            type: 'agent_registered',
            detail: {
                tokenId: ev.agents.seller.tokenId,
                tokenAddress: ev.agents.seller.tokenAddress,
                registerTx: ev.txs.registerSeller.hash,
                setAgentUriTx: ev.txs.setAgentUriSellerV2.hash,
                setAgentWalletTx: ev.txs.setAgentWallet.hash,
                cardHash: ev.agents.seller.cardHash,
                agentWallet: ev.accounts.agentWallet.address,
            },
        },
        { type: 'cis8_linked', detail: { chain: 'solana:mainnet', address: ev.cis8.solana.address, tx: ev.cis8.solana.tx } },
        { type: 'cis8_linked', detail: { chain: 'eip155:1', address: ev.cis8.evm.address, tx: ev.cis8.evm.tx } },
        {
            type: 'buyer_registered',
            detail: { tokenId: ev.agents.buyer.tokenId, tokenAddress: ev.agents.buyer.tokenAddress, registerTx: ev.txs.registerBuyer.hash },
        },
        { type: 'operating_history', detail: { trackRecordHash: trackHash, trackRecord } },
    ];

    for (const g of genesis) {
        const entry = appendEntry(log, g);
        await anchorEntry(entry, owner);
        saveLog(log);
        console.log(`genesis #${entry.seq} ${entry.type} hash=${entry.hash.slice(0, 16)}... anchor=${entry.anchorTx}`);
    }
    const headTx = await setAuditHead(ev.agents.seller.tokenId, log.entries[log.entries.length - 1].hash, owner);
    ev.audit = {
        head: log.entries[log.entries.length - 1].hash,
        entries: log.entries.map((e) => ({ seq: e.seq, type: e.type, hash: e.hash, anchorTx: e.anchorTx, explorer: explorerTx(e.anchorTx) })),
        setAuditHeadTx: headTx,
    };
    ev.txs.setAuditHeadGenesis = { hash: headTx, explorer: explorerTx(headTx) };
    saveEvidence(ev);
    console.log('GENESIS DONE', JSON.stringify(verifyChain(log)));
}
