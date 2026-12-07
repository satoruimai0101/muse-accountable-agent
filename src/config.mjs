// Shared configuration. Secrets are loaded from files outside the repository
// and are never printed or committed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const NETWORK = process.env.CONCORDIUM_NETWORK || 'testnet';
export const GRPC_HOST = process.env.CONCORDIUM_GRPC_HOST || 'grpc.testnet.concordium.com';
export const GRPC_PORT = Number(process.env.CONCORDIUM_GRPC_PORT || 20000);
export const MCP_URL = process.env.AGENT_REGISTRY_MCP_URL || 'https://agent-registry-mcp.concordium.com/mcp';
export const MCP_REST = process.env.AGENT_REGISTRY_REST_URL || 'https://agent-registry-mcp.concordium.com';
export const EXPLORER = process.env.CCD_EXPLORER || 'https://testnet.ccdscan.io';

export const CIS8004 = { index: 12802, subindex: 0 };
export const CIS8 = { index: 12801, subindex: 0 };
export const GENESIS_HASH = '4221332d34e1694168c2a0c0b3fd0f27';
export const CAIP2 = `ccd:${GENESIS_HASH}`;

// Public URL where the agent card is hosted (GitHub raw). The exact bytes in
// agent-card.json at the repository root are what gets hashed on-chain.
export const AGENT_CARD_URL =
    process.env.AGENT_CARD_URL ||
    'https://raw.githubusercontent.com/satoruimai0101/muse-accountable-agent/main/agent-card.json';
export const BUYER_CARD_URL =
    process.env.BUYER_CARD_URL ||
    'https://raw.githubusercontent.com/satoruimai0101/muse-accountable-agent/main/buyer-card.json';
export const REPO_URL = 'https://github.com/satoruimai0101/muse-accountable-agent';

const here = path.dirname(fileURLToPath(import.meta.url));
export const BUILD_DIR = path.resolve(here, '..');
export const STATE_DIR = path.join(BUILD_DIR, 'state');
export const DATA_DIR = path.join(BUILD_DIR, 'data');
fs.mkdirSync(STATE_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

// --- secrets (outside the repo; values never leave these loaders) ---
const concordiumDir = path.resolve(BUILD_DIR, '..');
export function loadSeedPhrase() {
    if (process.env.CONCORDIUM_SEED_PHRASE) return process.env.CONCORDIUM_SEED_PHRASE;
    const p = path.join(concordiumDir, 'secrets.json');
    return JSON.parse(fs.readFileSync(p, 'utf8')).seedPhrase;
}
export function loadIdentityObject() {
    const p = process.env.IDENTITY_OBJECT_PATH || path.join(concordiumDir, 'identity-object.json');
    return JSON.parse(fs.readFileSync(p, 'utf8')).value;
}
export function loadProjectWallets() {
    const p = process.env.PROJECT_WALLETS_PATH || path.resolve(concordiumDir, '..', 'wallet', 'wallets.secret.json');
    return JSON.parse(fs.readFileSync(p, 'utf8'));
}

// --- evidence ledger (public-safe: hashes, addresses, token ids only) ---
const evidencePath = path.join(STATE_DIR, 'evidence.json');
export function loadEvidence() {
    try {
        return JSON.parse(fs.readFileSync(evidencePath, 'utf8'));
    } catch {
        return { network: NETWORK, accounts: {}, txs: {}, agents: {}, cis8: {}, audit: { entries: [] }, x402: {} };
    }
}
export function saveEvidence(ev) {
    fs.writeFileSync(evidencePath, JSON.stringify(ev, null, 2));
}
export function explorerTx(hash) {
    return `${EXPLORER}/?dcount=1&dentity=transaction&dtransactionHash=${hash}`;
}
export function explorerAccount(addr) {
    return `${EXPLORER}/?dcount=1&dentity=account&daddress=${addr}`;
}
