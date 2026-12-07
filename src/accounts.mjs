// Create accounts #2 (agentWallet, credNumber 1) and #3 (buyer, credNumber 2)
// from the existing testnet identity, then claim the faucet for each.
// Idempotent: existing accounts are detected on-chain and skipped.
import {
    AttributesKeys,
    TransactionExpiry,
    createCredentialPayloadNoSeed,
    getAccountAddress,
    serializeCredentialDeploymentPayload,
    signCredentialTransaction,
} from '@concordium/web-sdk';
import { loadEvidence, saveEvidence, explorerAccount, explorerTx, loadIdentityObject } from './config.mjs';
import { client, hd, IP_INDEX, IDENTITY_INDEX, accountFor, faucet, waitBalance, waitFinal, accountInfo } from './chain.mjs';

const OWNER_ADDRESS = '4HZuFY9dw43vYoYrGs8u3AvqAYthz3NAWwMNQZcti1ym68veAQ';

async function accountExists(address) {
    try {
        const info = await accountInfo(address);
        return info;
    } catch {
        return null;
    }
}

async function createAccount(credNumber, role) {
    const wallet = hd();
    const globalContext = await client.getCryptographicParameters();
    const providers = await (await fetch('https://wallet-proxy.testnet.concordium.com/v1/ip_info')).json();
    const provider = providers.find((p) => p.ipInfo.ipIdentity === IP_INDEX);
    const identity = loadIdentityObject();

    const publicKey = wallet.getAccountPublicKey(IP_INDEX, IDENTITY_INDEX, credNumber).toString('hex');
    const credentialPublicKeys = { keys: { 0: { schemeId: 'Ed25519', verifyKey: publicKey } }, threshold: 1 };
    const attributeRandomness = {};
    for (const k of Object.keys(AttributesKeys)) {
        if (isNaN(Number(k))) {
            attributeRandomness[k] = wallet.getAttributeCommitmentRandomness(IP_INDEX, IDENTITY_INDEX, credNumber, AttributesKeys[k]).toString('hex');
        }
    }
    const credentialInput = {
        revealedAttributes: [],
        idObject: identity,
        globalContext,
        credNumber,
        ipInfo: provider.ipInfo,
        arsInfos: provider.arsInfos,
        attributeRandomness,
        credentialPublicKeys,
        idCredSec: wallet.getIdCredSec(IP_INDEX, IDENTITY_INDEX).toString('hex'),
        prfKey: wallet.getPrfKey(IP_INDEX, IDENTITY_INDEX).toString('hex'),
        sigRetrievelRandomness: wallet.getSignatureBlindingRandomness(IP_INDEX, IDENTITY_INDEX).toString('hex'),
    };
    const expiry = TransactionExpiry.fromDate(new Date(Date.now() + 3600000));
    const payload = createCredentialPayloadNoSeed(credentialInput, expiry);
    const address = getAccountAddress(payload.unsignedCdi.credId).toString();
    console.log(`${role} (credNumber ${credNumber}) address: ${address}`);

    const existing = await accountExists(address);
    let credTx = null;
    if (existing) {
        console.log(`${role}: account already exists, balance ${existing.balanceMicroCcd} microCCD`);
    } else {
        const signingKey = wallet.getAccountSigningKey(IP_INDEX, IDENTITY_INDEX, credNumber).toString('hex');
        const signature = await signCredentialTransaction(payload, signingKey);
        const serialized = serializeCredentialDeploymentPayload([signature], payload);
        const hash = await client.sendCredentialDeploymentTransaction(serialized, payload.expiry);
        credTx = hash.toString();
        console.log(`${role}: credential deployment tx ${credTx}`);
        await waitFinal(credTx, `${role} credential`);
        console.log(`${role}: credential finalized`);
    }

    let info = await accountInfo(address);
    if (BigInt(info.balanceMicroCcd) === 0n) {
        await faucet(address);
        info = await waitBalance(address);
    }
    console.log(`${role}: balance ${info.balanceMicroCcd} microCCD`);
    accountFor(credNumber, address);
    return { address, credTx, balanceMicroCcd: info.balanceMicroCcd };
}

const ev = loadEvidence();
ev.accounts.owner = { address: OWNER_ADDRESS, credNumber: 0, role: 'owner+facilitator sponsor', explorer: explorerAccount(OWNER_ADDRESS) };
accountFor(0, OWNER_ADDRESS);
const ownerInfo = await accountInfo(OWNER_ADDRESS);
console.log(`owner balance: ${ownerInfo.balanceMicroCcd} microCCD`);

const agentWallet = await createAccount(1, 'agentWallet');
ev.accounts.agentWallet = { ...agentWallet, credNumber: 1, role: 'agentWallet (payTo)', explorer: explorerAccount(agentWallet.address) };
if (agentWallet.credTx) ev.txs.agentWalletCredential = { hash: agentWallet.credTx, explorer: explorerTx(agentWallet.credTx) };

const buyer = await createAccount(2, 'buyer');
ev.accounts.buyer = { ...buyer, credNumber: 2, role: 'buyer agent owner', explorer: explorerAccount(buyer.address) };
if (buyer.credTx) ev.txs.buyerCredential = { hash: buyer.credTx, explorer: explorerTx(buyer.credTx) };

const stranger = await createAccount(3, 'stranger');
ev.accounts.stranger = { ...stranger, credNumber: 3, role: 'unrelated payer (refusal demo)', explorer: explorerAccount(stranger.address) };
if (stranger.credTx) ev.txs.strangerCredential = { hash: stranger.credTx, explorer: explorerTx(stranger.credTx) };

saveEvidence(ev);
console.log('ACCOUNTS DONE', JSON.stringify({ owner: OWNER_ADDRESS, agentWallet: agentWallet.address, buyer: buyer.address, stranger: stranger.address }));
