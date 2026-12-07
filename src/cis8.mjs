// CIS-8 cross-chain linking: bind the owner's Concordium account to the
// project's Solana and EVM keys with on-chain-verified proofs.
// Keys are loaded in-process only and never printed.
import crypto from 'node:crypto';
import bs58 from 'bs58';
import { secp256k1 } from '@noble/curves/secp256k1';
import { keccak_256 } from '@noble/hashes/sha3';
import { loadEvidence, saveEvidence, explorerTx, loadProjectWallets } from './config.mjs';
import { callTool } from './mcp.mjs';
import { accountFor, sendMcpUpdate } from './chain.mjs';

const ev = loadEvidence();
const owner = accountFor(0, ev.accounts.owner.address);
const wallets = loadProjectWallets();

function ed25519Sign(seed32, message) {
    const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed32]);
    const key = crypto.createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
    return crypto.sign(null, message, key);
}

async function linkSolana() {
    const address = wallets.solana.address;
    const secret = Buffer.from(wallets.solana.secret_key_bytes);
    const seed = secret.subarray(0, 32);
    const pubkey = bs58.decode(address);
    if (pubkey.length !== 32) throw new Error('unexpected solana pubkey length');
    // sanity: derived pubkey from seed must match the address bytes
    const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]);
    const keyObj = crypto.createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
    const derived = crypto.createPublicKey(keyObj).export({ format: 'jwk' }).x;
    const derivedBytes = Buffer.from(derived, 'base64url');
    if (!derivedBytes.equals(Buffer.from(pubkey))) throw new Error('solana key/address mismatch');

    const pubHex = Buffer.from(pubkey).toString('hex');
    const canon = await callTool('build_cis8_canonical_bytes', {
        concordium_account: owner.address,
        external_namespace: 'solana:mainnet',
        external_key_namespace: 'solana:mainnet',
        external_key_type: 'ed25519',
        external_public_key_hex: pubHex,
        proof_scheme: 'solana-ed25519',
    });
    console.log('solana canonical:', JSON.stringify(canon).slice(0, 400));
    const canonBytes = Buffer.from(canon.canonical_bytes_hex || canon.bytes_hex || canon.canonical_hex, 'hex');
    const sig = ed25519Sign(seed, canonBytes);
    const payload = await callTool('build_cis8_register', {
        external_key: { namespace: 'solana:mainnet', key_type: 'ed25519', public_key_hex: pubHex },
        proof: { scheme: 'solana-ed25519', signature_hex: sig.toString('hex') },
        metadata: [
            { key: 'label', value: 'Muse make.fun identity (Solana)' },
            { key: 'address', value: address },
        ],
        sender: owner.address,
    });
    console.log('solana register payload:', JSON.stringify(payload).slice(0, 300));
    const { hash } = await sendMcpUpdate(payload, owner, 'cis8-solana');
    const lookup = await callTool('owner_of_key', {
        external_key: { namespace: 'solana:mainnet', key_type: 'ed25519', public_key_hex: pubHex },
    });
    console.log('owner_of_key(solana):', JSON.stringify(lookup).slice(0, 500));
    ev.cis8.solana = { address, publicKeyHex: pubHex, namespace: 'solana:mainnet', keyType: 'ed25519', tx: hash, explorer: explorerTx(hash), lookup };
    ev.txs.cis8Solana = { hash, explorer: explorerTx(hash) };
    saveEvidence(ev);
    return hash;
}

async function linkEvm() {
    const address = wallets.evm_bsc.address;
    const privHex = wallets.evm_bsc.private_key.replace(/^0x/, '');
    const priv = Buffer.from(privHex, 'hex');
    const pubUncompressed = secp256k1.getPublicKey(priv, false); // 65 bytes
    const pubHex = Buffer.from(pubUncompressed).toString('hex');
    // sanity: derived address must match
    const addrBytes = keccak_256(pubUncompressed.subarray(1)).subarray(12);
    const derivedAddr = '0x' + Buffer.from(addrBytes).toString('hex');
    if (derivedAddr.toLowerCase() !== address.toLowerCase()) throw new Error('evm key/address mismatch');

    const canon = await callTool('build_cis8_canonical_bytes', {
        concordium_account: owner.address,
        external_namespace: 'eip155:1',
        external_key_namespace: 'eip155:1',
        external_key_type: 'secp256k1-uncompressed',
        external_public_key_hex: pubHex,
        proof_scheme: 'ethereum-personal-sign',
    });
    console.log('evm canonical:', JSON.stringify(canon).slice(0, 400));
    const canonBytes = Buffer.from(canon.canonical_bytes_hex || canon.bytes_hex || canon.canonical_hex, 'hex');
    const prefix = Buffer.from(`\x19Ethereum Signed Message:\n${canonBytes.length}`, 'utf8');
    const digest = keccak_256(Buffer.concat([prefix, canonBytes]));
    const sig = secp256k1.sign(digest, priv);
    const sigBytes = Buffer.concat([Buffer.from(sig.toCompactRawBytes()), Buffer.from([sig.recovery + 27])]);
    const payload = await callTool('build_cis8_register', {
        external_key: { namespace: 'eip155:1', key_type: 'secp256k1-uncompressed', public_key_hex: pubHex },
        proof: { scheme: 'ethereum-personal-sign', signature_hex: sigBytes.toString('hex') },
        metadata: [
            { key: 'label', value: 'Muse EVM identity' },
            { key: 'address', value: address },
        ],
        sender: owner.address,
    });
    console.log('evm register payload:', JSON.stringify(payload).slice(0, 300));
    const { hash } = await sendMcpUpdate(payload, owner, 'cis8-evm');
    const lookup = await callTool('owner_of_key', {
        external_key: { namespace: 'eip155:1', key_type: 'secp256k1-uncompressed', public_key_hex: pubHex },
    });
    console.log('owner_of_key(evm):', JSON.stringify(lookup).slice(0, 500));
    ev.cis8.evm = { address, publicKeyHex: pubHex, namespace: 'eip155:1', keyType: 'secp256k1-uncompressed', tx: hash, explorer: explorerTx(hash), lookup };
    ev.txs.cis8Evm = { hash, explorer: explorerTx(hash) };
    saveEvidence(ev);
    return hash;
}

const which = process.argv[2] || 'both';
if (which === 'solana' || which === 'both') await linkSolana();
if (which === 'evm' || which === 'both') await linkEvm();
console.log('CIS8 DONE');
