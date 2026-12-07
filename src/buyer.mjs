// Demo buyer agent.
//   node src/buyer.mjs buy        - verify seller badge, pay 0.5 CCD via x402, receive report
//   node src/buyer.mjs no-badge   - call without a badge (expect 401 refusal, audit-logged)
//   node src/buyer.mjs mismatch   - present buyer badge but pay from an unrelated account (expect refusal)
import './env.mjs';
import { AccountAddress, buildBasicAccountSigner } from '@concordium/web-sdk';
import { x402Client, wrapFetchWithPayment, decodePaymentResponseHeader } from '@x402/fetch';
import { ExactConcordiumScheme } from '@x402/concordium/exact/client';
import { CONCORDIUM_TESTNET_CAIP2 } from '@x402/concordium';
import { loadEvidence, explorerTx } from './config.mjs';
import { callTool } from './mcp.mjs';
import { accountFor } from './chain.mjs';

const ev = loadEvidence();
const SERVER = process.env.SERVER_URL || 'http://localhost:4020';
const ALLOW_UNPUBLISHED = process.env.ALLOW_UNPUBLISHED_CARD === '1';
const mode = process.argv[2] || 'buy';

async function verifySellerBadge() {
    const verdict = await callTool('check_badge', { id: ev.agents.seller.tokenAddress });
    console.log('seller badge check:', JSON.stringify({
        tokenId: verdict.token_id,
        badgeValid: verdict.badge_valid,
        checks: verdict.checks,
        owner: verdict.on_chain?.owner_account,
        status: verdict.on_chain?.status,
    }, null, 1));
    const ok = verdict.checks?.on_chain_agent_found && verdict.checks?.status_active &&
        (verdict.badge_valid || (ALLOW_UNPUBLISHED && !verdict.checks?.card_fetched));
    if (!ok) throw new Error('seller badge verification failed; refusing to pay');
    if (!verdict.badge_valid) console.log('WARNING: seller card not yet fetchable (pre-publication demo mode); on-chain identity verified, card hash pending publication.');
    return verdict;
}

function paidFetch(credNumber, address) {
    const acc = accountFor(credNumber, address);
    const signer = { accountAddress: AccountAddress.fromBase58(address), signer: buildBasicAccountSigner(acc.signingKeyHex) };
    const client = new x402Client();
    client.setSpendControls({ allowedAssets: true });
    client.register(CONCORDIUM_TESTNET_CAIP2, new ExactConcordiumScheme(signer));
    return wrapFetchWithPayment(fetch, client);
}

if (mode === 'no-badge') {
    const res = await fetch(`${SERVER}/v1/report/pretoken`);
    console.log('no-badge status:', res.status, await res.text());
    process.exit(0);
}

await verifySellerBadge();
const buyerBadge = ev.agents.buyer.tokenAddress;

if (mode === 'buy') {
    const doFetch = paidFetch(2, ev.accounts.buyer.address);
    const res = await doFetch(`${SERVER}/v1/report/pretoken`, { headers: { 'X-Agent-Badge': buyerBadge } });
    console.log('buy status:', res.status);
    const payHeader = res.headers.get('payment-response') || res.headers.get('x-payment-response');
    if (payHeader) {
        const decoded = decodePaymentResponseHeader(payHeader);
        console.log('payment response:', JSON.stringify(decoded));
        if (decoded?.transaction) console.log('settle tx:', decoded.transaction, explorerTx(decoded.transaction));
    }
    const body = await res.json();
    if (res.status === 200) {
        console.log(`report received: generatedAt=${body.generatedAt} entries=${body.entries.length}`);
        for (const e of body.entries.slice(0, 5)) console.log(` #${e.rank} ${e.name} TVL=$${e.tvlUsd} 7d=${e.change7dPct}% score=${e.score}`);
    } else {
        console.log('body:', JSON.stringify(body).slice(0, 500));
    }
} else if (mode === 'mismatch') {
    const doFetch = paidFetch(3, ev.accounts.stranger.address);
    const res = await doFetch(`${SERVER}/v1/report/pretoken`, { headers: { 'X-Agent-Badge': buyerBadge } });
    console.log('mismatch status:', res.status);
    console.log('body:', (await res.text()).slice(0, 600));
} else {
    console.error('unknown mode:', mode);
    process.exit(1);
}
