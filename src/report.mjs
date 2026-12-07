// Pre-token protocol ranking report: the real data product sold over x402.
// Generated from live DeFiLlama data (public API), with a local snapshot
// fallback. Methodology is embedded in the report so buyers can audit it.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.mjs';

const REPORT_PATH = path.join(DATA_DIR, 'pretoken-report.json');
const SNAPSHOT_PATH = path.resolve(DATA_DIR, '..', '..', 'defillama', 'snapshot.json');

function isPretoken(p) {
    const noSymbol = !p.symbol || p.symbol === '-' || p.symbol === 'null';
    const noGecko = !p.gecko_id;
    return noSymbol && noGecko;
}

function score(p, maxTvl) {
    const tvlPart = Math.log10(Math.max(p.tvl, 1)) / Math.log10(maxTvl);
    const mom = Math.max(-50, Math.min(100, p.change_7d ?? 0));
    const momPart = (mom + 50) / 150;
    return Math.round(1000 * (0.7 * tvlPart + 0.3 * momPart)) / 10;
}

export async function generateReport() {
    let protocols = null;
    let source = 'defillama-live';
    try {
        const res = await fetch('https://api.llama.fi/protocols', { signal: AbortSignal.timeout(60000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        protocols = await res.json();
    } catch (e) {
        console.log(`live DeFiLlama fetch failed (${e.message}); falling back to local snapshot`);
        const snap = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
        protocols = snap.protocols;
        source = `local-snapshot@${snap.takenAt}`;
    }
    const EXCLUDED_CATEGORIES = new Set(['CEX', 'Chain']);
    const pretoken = protocols.filter((p) => isPretoken(p) && (p.tvl ?? 0) >= 1_000_000 && !EXCLUDED_CATEGORIES.has(p.category));
    const maxTvl = Math.max(...pretoken.map((p) => p.tvl));
    const ranked = pretoken
        .map((p) => ({
            name: p.name,
            slug: p.slug,
            category: p.category || 'Unknown',
            chains: p.chains || [],
            tvlUsd: Math.round(p.tvl),
            change7dPct: p.change_7d != null ? Math.round(p.change_7d * 100) / 100 : null,
            listedAt: p.listedAt ? new Date(p.listedAt * 1000).toISOString().slice(0, 10) : null,
            url: p.url || null,
            score: score(p, maxTvl),
            signals: [
                ...(p.tvl >= 100_000_000 ? ['large-tvl'] : []),
                ...((p.change_7d ?? 0) >= 10 ? ['momentum-7d'] : []),
                ...((p.chains || []).length >= 3 ? ['multi-chain'] : []),
            ],
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 20)
        .map((e, i) => ({ rank: i + 1, ...e }));

    const report = {
        product: 'pretoken-protocol-ranking',
        version: '1.0.0',
        generatedAt: new Date().toISOString(),
        source,
        universe: { protocolsScanned: protocols.length, pretokenAbove1mUsd: pretoken.length },
        methodology:
            'Pre-token = no token symbol and no CoinGecko id in DeFiLlama. Universe filtered to TVL >= $1M, excluding CEX and Chain categories. ' +
            'Score = 100 * (0.7 * log10(TVL)/log10(max TVL in universe) + 0.3 * (clamp(change_7d, -50, 100) + 50)/150). ' +
            'Signals: large-tvl (TVL >= $100M), momentum-7d (7d change >= +10%), multi-chain (>= 3 chains).',
        disclaimer: 'Informational ranking only. Pre-token status does not imply a future airdrop or token launch. Not financial advice.',
        entries: ranked,
    };
    fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
    console.log(`report generated: ${ranked.length} entries from ${pretoken.length} pretoken protocols (source: ${source})`);
    return report;
}

export function loadReport() {
    return JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8'));
}

if (process.argv[2] === 'generate') {
    await generateReport();
}
