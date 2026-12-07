// Muse Accountable Agent API server.
//
// Policy: the paid report is served only to callers presenting a valid
// Verified by Concordium badge (CIS-8004 agent NFT, Active, card hash
// verified when the card is fetchable) AND paying from the badge owner's
// account or its registered agentWallet. Payment is x402 (Exact scheme,
// sponsored V1 transactions): the buyer needs only the price in CCD; the
// facilitator sponsors the fee. Every outcome - served, refused, payment
// invalid, payer mismatch - is written to the hash-chained audit log and
// anchored on-chain.
//
// Demo note: ALLOW_UNPUBLISHED_CARD=1 tolerates a card URL that is not yet
// publicly fetchable (pre-publication). Production default refuses.
import './env.mjs';
import express from 'express';
import { paymentMiddleware, x402ResourceServer } from '@x402/express';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { ExactConcordiumScheme } from '@x402/concordium/exact/server';
import { CONCORDIUM_TESTNET_CAIP2 } from '@x402/concordium';
import { loadEvidence, saveEvidence, explorerTx, explorerAccount, REPO_URL, MCP_REST } from './config.mjs';
import { callTool } from './mcp.mjs';
import { accountFor } from './chain.mjs';
import { loadLog, saveLog, appendEntry, anchorEntry, setAuditHead, verifyChain } from './audit.mjs';
import { loadReport } from './report.mjs';

const ev = loadEvidence();
const owner = accountFor(0, ev.accounts.owner.address);
const SELLER_TOKEN_ID = ev.agents.seller.tokenId;
const SELLER_BADGE = ev.agents.seller.tokenAddress;
const PAY_TO = ev.accounts.agentWallet.address;
const PRICE_MICRO = '500000'; // 0.5 CCD
const FACILITATOR_URL = process.env.FACILITATOR_URL || 'http://localhost:4021';
const ALLOW_UNPUBLISHED = process.env.ALLOW_UNPUBLISHED_CARD === '1';

// ---------- audit (async anchoring queue) ----------
const log = loadLog();
let anchorChain = Promise.resolve();
function audit(type, { badge = null, payer = null, detail = {} } = {}) {
    const entry = appendEntry(log, { type, badge, payer, detail });
    anchorChain = anchorChain
        .then(async () => {
            await anchorEntry(entry, owner);
            saveLog(log);
            const headTx = await setAuditHead(SELLER_TOKEN_ID, entry.hash, owner);
            const e2 = loadEvidence();
            e2.audit.head = entry.hash;
            e2.audit.entries.push({ seq: entry.seq, type: entry.type, hash: entry.hash, anchorTx: entry.anchorTx, explorer: explorerTx(entry.anchorTx) });
            e2.audit.setAuditHeadTx = headTx;
            saveEvidence(e2);
            console.log(`audit #${entry.seq} ${entry.type} anchored ${entry.anchorTx}`);
        })
        .catch((e) => console.error(`audit anchor #${entry.seq} failed:`, e.message));
    return entry;
}

// ---------- badge verification ----------
const badgeCache = new Map(); // tokenAddress -> {info, at}
async function checkBadge(tokenAddress) {
    const hit = badgeCache.get(tokenAddress);
    if (hit && Date.now() - hit.at < 60000) return hit.info;
    const verdict = await callTool('check_badge', { id: tokenAddress });
    let agentWallet = null;
    if (verdict?.token_id != null) {
        const w = await callTool('get_agent_wallet', { token_id: String(verdict.token_id) }).catch(() => null);
        agentWallet = w?.agent_wallet || null;
    }
    const info = {
        tokenAddress,
        tokenId: verdict?.token_id != null ? String(verdict.token_id) : null,
        found: !!verdict?.checks?.on_chain_agent_found,
        active: !!verdict?.checks?.status_active,
        cardFetched: !!verdict?.checks?.card_fetched,
        hashMatches: !!verdict?.checks?.hash_matches_on_chain,
        badgePresent: !!verdict?.checks?.badge_present,
        badgeValid: !!verdict?.badge_valid,
        owner: verdict?.on_chain?.owner_account || null,
        agentWallet,
        status: verdict?.on_chain?.status || null,
    };
    badgeCache.set(tokenAddress, { info, at: Date.now() });
    return info;
}

function badgeGate(req, res, next) {
    (async () => {
        const badge = req.get('x-agent-badge');
        if (!badge) {
            audit('refused', { detail: { reason: 'badge_missing', path: req.path } });
            return res.status(401).json({ error: 'badge_required', hint: 'Send X-Agent-Badge: <CIS-2 token address of your CIS-8004 agent>' });
        }
        let info;
        try {
            info = await checkBadge(badge);
        } catch (e) {
            audit('refused', { badge, detail: { reason: 'badge_check_error', message: e.message } });
            return res.status(502).json({ error: 'badge_check_failed' });
        }
        if (!info.found) {
            audit('refused', { badge, detail: { reason: 'badge_not_found' } });
            return res.status(401).json({ error: 'badge_not_found' });
        }
        if (!info.active) {
            audit('refused', { badge, detail: { reason: 'badge_revoked', status: info.status } });
            return res.status(403).json({ error: 'badge_revoked' });
        }
        if (info.cardFetched && !info.hashMatches) {
            audit('refused', { badge, detail: { reason: 'card_hash_mismatch' } });
            return res.status(403).json({ error: 'card_hash_mismatch' });
        }
        if (!info.cardFetched && !ALLOW_UNPUBLISHED) {
            audit('refused', { badge, detail: { reason: 'card_unavailable' } });
            return res.status(403).json({ error: 'card_unavailable' });
        }
        res.locals.badgeInfo = { ...info, cardVerified: info.cardFetched && info.hashMatches && info.badgePresent };
        next();
    })().catch(next);
}

// ---------- x402 resource server ----------
const facilitatorClient = new HTTPFacilitatorClient({ url: FACILITATOR_URL });
const resourceServer = new x402ResourceServer(facilitatorClient);
resourceServer.register(CONCORDIUM_TESTNET_CAIP2, new ExactConcordiumScheme());

function extractSender(ctx) {
    const p = ctx.paymentPayload?.payload;
    const candidates = [
        p?.sender,
        p?.signedTransaction?.header?.sender,
        p?.signedTransaction?.header?.sender?.account,
        p?.payload?.sender,
        ctx.result?.payer,
    ];
    for (const c of candidates) if (typeof c === 'string' && c.length > 20) return c;
    console.log('extractSender: no sender found; payload keys:', p ? Object.keys(p) : null, 'signedTx header keys:', p?.signedTransaction?.header ? Object.keys(p.signedTransaction.header) : null);
    return null;
}

resourceServer.onBeforeSettle(async (ctx) => {
    const badge = ctx.transportContext?.request?.adapter?.getHeader?.('x-agent-badge');
    const sender = extractSender(ctx);
    const info = badge ? badgeCache.get(badge)?.info : null;
    const allowed = info ? [info.owner, info.agentWallet].filter(Boolean) : [];
    if (!info || !allowed.includes(sender)) {
        audit('refused', { badge: badge || null, payer: sender || null, detail: { reason: 'payer_mismatch', allowedPayers: allowed } });
        return { abort: true, reason: 'payer_mismatch: payment sender is not the badge owner or its registered agentWallet' };
    }
    return undefined;
});
resourceServer.onAfterSettle(async (ctx) => {
    const badge = ctx.transportContext?.request?.adapter?.getHeader?.('x-agent-badge') || null;
    const result = ctx.result || {};
    audit('served', {
        badge,
        payer: result.payer || extractSender(ctx),
        detail: {
            product: 'pretoken-protocol-ranking',
            priceMicroCcd: PRICE_MICRO,
            settleTx: result.transaction || null,
            settleExplorer: result.transaction ? explorerTx(result.transaction) : null,
        },
    });
    const e2 = loadEvidence();
    if (result.transaction) {
        e2.x402.lastSettleTx = result.transaction;
        e2.txs.x402Settle = { hash: result.transaction, explorer: explorerTx(result.transaction) };
        saveEvidence(e2);
    }
});
resourceServer.onSettleFailure(async (ctx) => {
    const badge = ctx.transportContext?.request?.adapter?.getHeader?.('x-agent-badge') || null;
    audit('refused', {
        badge,
        payer: extractSender(ctx),
        detail: { reason: 'settle_failed', error: ctx.error?.message || String(ctx.error || 'unknown') },
    });
});
resourceServer.onAfterVerify(async (ctx) => {
    if (ctx.result && ctx.result.isValid === false) {
        const badge = ctx.transportContext?.request?.adapter?.getHeader?.('x-agent-badge') || null;
        audit('refused', {
            badge,
            payer: extractSender(ctx),
            detail: { reason: 'payment_invalid', invalidReason: ctx.result.invalidReason || null },
        });
    }
});

const routes = {
    'GET /v1/report/pretoken': {
        accepts: [
            {
                scheme: 'exact',
                network: CONCORDIUM_TESTNET_CAIP2,
                payTo: PAY_TO,
                price: { amount: PRICE_MICRO, asset: 'CCD' },
                maxTimeoutSeconds: 300,
            },
        ],
        description: 'Pre-token protocol ranking report (top 20 by composite score). Badge-gated: X-Agent-Badge header required; payer must be badge owner or agentWallet.',
        mimeType: 'application/json',
    },
};

// ---------- HTTP API ----------
const app = express();
app.use(express.json());

app.get('/health', (req, res) => res.json({ ok: true, agent: 'Muse Accountable Agent', tokenId: SELLER_TOKEN_ID, badge: SELLER_BADGE }));
app.get('/', (req, res) =>
    res.json({
        agent: 'Muse Accountable Agent',
        tokenId: SELLER_TOKEN_ID,
        badge: SELLER_BADGE,
        owner: owner.address,
        agentWallet: PAY_TO,
        badgeCheck: `${MCP_REST}/v1/check-badge/${SELLER_BADGE}`,
        endpoints: {
            report: 'GET /v1/report/pretoken (x402, 0.5 CCD, X-Agent-Badge required)',
            audit: 'GET /v1/audit (public)',
        },
        policy: 'Served only to Active CIS-8004 badge holders whose payer matches the badge owner or registered agentWallet. All outcomes are audit-logged and anchored on-chain.',
        repository: REPO_URL,
        explorer: { owner: explorerAccount(owner.address), agentWallet: explorerAccount(PAY_TO) },
    })
);
app.get('/v1/audit', (req, res) => {
    const verification = verifyChain(log);
    res.json({
        agent: { tokenId: SELLER_TOKEN_ID, badge: SELLER_BADGE },
        head: verification.head,
        chainValid: verification.ok,
        entries: log.entries.map((e) => ({
            ...e,
            anchorExplorer: e.anchorTx ? explorerTx(e.anchorTx) : null,
        })),
    });
});

app.get('/v1/report/pretoken', badgeGate, paymentMiddleware(routes, resourceServer), (req, res) => {
    res.json(loadReport());
});

const PORT = Number(process.env.SERVER_PORT || 4020);
app.listen(PORT, () => console.log(`server listening on :${PORT} payTo=${PAY_TO} facilitator=${FACILITATOR_URL} allowUnpublished=${ALLOW_UNPUBLISHED}`));
