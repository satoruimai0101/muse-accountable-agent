// Self-hosted x402 facilitator for Concordium testnet.
// The facilitator is the transaction sponsor: it verifies the buyer's
// partially-signed V1 transaction (9 rules), adds its sponsor signature,
// submits, and waits for finalization. Sponsor = agent owner account #1,
// so the seller side bears the fee and buyers only need the price in CCD.
// (x402.org's hosted facilitator does not support Concordium; this service
// is the production-shaped replacement and can be swapped by URL.)
import './env.mjs';
import express from 'express';
import { x402Facilitator } from '@x402/core/facilitator';
import { ExactConcordiumScheme } from '@x402/concordium/exact/facilitator';
import { CONCORDIUM_TESTNET_CAIP2, getConcordiumGrpcUrl, parseGrpcUrl, toConcordiumFacilitatorSigner } from '@x402/concordium';
import { loadEvidence } from './config.mjs';
import { accountFor } from './chain.mjs';

const ev = loadEvidence();
const sponsor = accountFor(0, ev.accounts.owner.address);
const [host, port] = parseGrpcUrl(getConcordiumGrpcUrl(CONCORDIUM_TESTNET_CAIP2));
const signer = toConcordiumFacilitatorSigner(sponsor.address, sponsor.signingKeyHex, { host, port, useTls: true });

const facilitator = new x402Facilitator();
facilitator.register(CONCORDIUM_TESTNET_CAIP2, new ExactConcordiumScheme({
    signer,
    requireFinalization: true,
    finalizationTimeoutMs: 120000,
    maxExpiryOffsetSeconds: 600,
}));

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => res.json({ ok: true, sponsor: sponsor.address, network: CONCORDIUM_TESTNET_CAIP2 }));
app.get('/supported', (req, res) => res.json(facilitator.getSupported()));
app.post('/verify', async (req, res) => {
    try {
        const { paymentPayload, paymentRequirements } = req.body;
        res.json(await facilitator.verify(paymentPayload, paymentRequirements));
    } catch (e) {
        res.status(400).json({ isValid: false, invalidReason: 'facilitator_error', invalidMessage: e.message });
    }
});
app.post('/settle', async (req, res) => {
    try {
        const { paymentPayload, paymentRequirements } = req.body;
        res.json(await facilitator.settle(paymentPayload, paymentRequirements));
    } catch (e) {
        res.status(400).json({ success: false, errorReason: 'facilitator_error', errorMessage: e.message, transaction: '', network: CONCORDIUM_TESTNET_CAIP2 });
    }
});

const PORT = Number(process.env.FACILITATOR_PORT || 4021);
app.listen(PORT, () => console.log(`facilitator listening on :${PORT} sponsor=${sponsor.address}`));
