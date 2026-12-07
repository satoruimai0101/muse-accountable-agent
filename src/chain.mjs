// Concordium chain access: gRPC client, HD-wallet signers, contract updates
// from MCP-built payloads, register-data anchors, finalization waits.
import {
    AccountAddress,
    CcdAmount,
    ConcordiumHdWallet,
    ContractAddress,
    DataBlob,
    Energy,
    Parameter,
    ReceiveName,
    Transaction,
    TransactionExpiry,
    TransactionHash,
    buildBasicAccountSigner,
} from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';
import { GRPC_HOST, GRPC_PORT, loadSeedPhrase } from './config.mjs';

process.env.grpc_proxy = process.env.grpc_proxy || process.env.https_proxy || process.env.HTTPS_PROXY || '';

export const client = new ConcordiumGRPCNodeClient(GRPC_HOST, GRPC_PORT, credentials.createSsl(), {
    timeout: 120000,
});

let hdWallet = null;
export const IP_INDEX = 0;
export const IDENTITY_INDEX = 0;

function wallet() {
    if (!hdWallet) hdWallet = ConcordiumHdWallet.fromSeedPhrase(loadSeedPhrase(), 'Testnet');
    return hdWallet;
}

// credNumber -> { address, signer, signingKeyHex } (key stays in-process only)
const accountCache = new Map();
export function accountFor(credNumber, addressOverride) {
    if (!accountCache.has(credNumber)) {
        const signingKeyHex = wallet().getAccountSigningKey(IP_INDEX, IDENTITY_INDEX, credNumber).toString('hex');
        accountCache.set(credNumber, {
            credNumber,
            signer: buildBasicAccountSigner(signingKeyHex),
            signingKeyHex,
            address: addressOverride || null,
        });
    }
    const acc = accountCache.get(credNumber);
    if (addressOverride) acc.address = addressOverride;
    return acc;
}
export function hd() {
    return wallet();
}

export async function waitFinal(hashStr, label = 'tx', tries = 90) {
    const hash = TransactionHash.fromHexString(hashStr);
    for (let i = 0; i < tries; i++) {
        const st = await client.getBlockItemStatus(hash);
        if (st.status === 'finalized') {
            const summary = st.outcome?.summary;
            return { status: st, summaryType: summary?.type, summary };
        }
        await new Promise((r) => setTimeout(r, 4000));
    }
    throw new Error(`${label} ${hashStr} not finalized in time`);
}

export function outcomeOk(summary) {
    // Contract update summaries carry a `result` on success paths; reject reasons surface explicitly.
    if (!summary) return false;
    if (summary.type === 'transfer' || summary.type === 'registerData') return true;
    if (summary.type === 'update') return !summary.rejectReason;
    return !summary.rejectReason;
}

export function summaryEvents(summary) {
    return summary?.events || [];
}

async function nextNonce(address) {
    return (await client.getNextAccountNonce(AccountAddress.fromBase58(address))).nonce;
}

function expiry() {
    return TransactionExpiry.fromDate(new Date(Date.now() + 3600000));
}

// Send a contract update built by the MCP service:
// payload = { contract_address: {index, subindex}, receive_name, parameter_hex, suggested_energy }
export async function sendMcpUpdate(payload, account, label) {
    const contractAddress = ContractAddress.create(BigInt(payload.contract_address.index), BigInt(payload.contract_address.subindex));
    const tx = Transaction.updateContract(
        {
            amount: CcdAmount.zero(),
            address: contractAddress,
            receiveName: ReceiveName.fromString(payload.receive_name),
            message: Parameter.fromHexString(payload.parameter_hex),
        },
        Energy.create(BigInt(payload.suggested_energy || 30000))
    )
        .addMetadata({ sender: AccountAddress.fromBase58(account.address), nonce: await nextNonce(account.address), expiry: expiry() })
        .build();
    const signed = await Transaction.signAndFinalize(tx, account.signer);
    const hash = await client.sendTransaction(signed);
    const hashStr = hash.toString();
    console.log(`${label}: tx ${hashStr}`);
    const { summary, summaryType } = await waitFinal(hashStr, label);
    if (!outcomeOk(summary)) {
        throw new Error(`${label} rejected: ${JSON.stringify(summary?.rejectReason ?? summary, (k, v) => (typeof v === 'bigint' ? v.toString() : v)).slice(0, 600)}`);
    }
    console.log(`${label}: finalized (${summaryType})`);
    return { hash: hashStr, summary };
}

// register-data anchor; returns tx hash. Data is a UTF-8 string (<= 256 bytes).
export async function anchorData(account, dataStr, label = 'anchor') {
    const bytes = new TextEncoder().encode(dataStr);
    if (bytes.length > 256) throw new Error('anchor data too long');
    const tx = Transaction.registerData({ data: new DataBlob(bytes.buffer) })
        .addMetadata({ sender: AccountAddress.fromBase58(account.address), nonce: await nextNonce(account.address), expiry: expiry() })
        .build();
    const signed = await Transaction.signAndFinalize(tx, account.signer);
    const hash = await client.sendTransaction(signed);
    const hashStr = hash.toString();
    console.log(`${label}: tx ${hashStr}`);
    await waitFinal(hashStr, label);
    console.log(`${label}: finalized`);
    return hashStr;
}

export async function accountInfo(address) {
    const info = await client.getAccountInfo(AccountAddress.fromBase58(address));
    return {
        balanceMicroCcd: info.accountAmount.microCcdAmount.toString(),
        nonce: info.accountNonce.toString(),
    };
}

export async function faucet(address) {
    const res = await fetch(`https://wallet-proxy.testnet.concordium.com/v0/testnetGTUDrop/${address}`, { method: 'PUT' });
    const body = (await res.text()).slice(0, 300);
    console.log(`faucet ${address}: HTTP ${res.status} ${body}`);
    return res.status;
}

export async function waitBalance(address, minMicro = 1n, tries = 40) {
    for (let i = 0; i < tries; i++) {
        const info = await accountInfo(address);
        if (BigInt(info.balanceMicroCcd) >= minMicro) return info;
        await new Promise((r) => setTimeout(r, 4000));
    }
    throw new Error(`balance did not reach ${minMicro} for ${address}`);
}
