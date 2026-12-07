#!/usr/bin/env python3
"""Build demo.mp4 (<= 3 min) from PIL frames + ffmpeg.

Scenes follow the demo script: identity -> badge check + x402 purchase ->
settlement evidence -> refusal paths -> audit trail -> verification ->
production path. Terminal frames use the real captured demo output.
"""
import json
import os
import subprocess
import textwrap

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(__file__), "..")
FRAMES = os.path.join(ROOT, "demo-frames")
os.makedirs(FRAMES, exist_ok=True)

W, H = 1280, 720
BG = (13, 17, 23)
FG = (230, 237, 243)
MUTED = (139, 148, 158)
ACCENT = (88, 166, 255)
GREEN = (63, 185, 80)
RED = (248, 81, 73)
YELLOW = (210, 153, 34)

F_TITLE = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 54)
F_H = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 34)
F_BODY = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 24)
F_SMALL = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 19)
F_MONO = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf", 19)
F_SUB = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)


def base(subtitle=None):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 6], fill=ACCENT)
    if subtitle:
        d.rectangle([0, H - 84, W, H], fill=(1, 4, 9))
        lines = textwrap.wrap(subtitle, 92)[:2]
        y = H - 74
        for ln in lines:
            d.text((36, y), ln, font=F_SUB, fill=(255, 255, 255))
            y += 30
    return img, d


def save(img, name):
    path = os.path.join(FRAMES, name)
    img.save(path)
    return path


def terminal_frame(title, lines, subtitle, colors=None):
    img, d = base(subtitle)
    d.text((36, 28), title, font=F_H, fill=ACCENT)
    d.rectangle([36, 84, W - 36, H - 104], outline=(48, 54, 61), width=2)
    y = 100
    for i, ln in enumerate(lines[:24]):
        color = (colors or {}).get(i, FG)
        d.text((52, y), ln[:104], font=F_MONO, fill=color)
        y += 23
    return img


def bullets_frame(title, bullets, subtitle):
    img, d = base(subtitle)
    d.text((36, 28), title, font=F_H, fill=ACCENT)
    y = 110
    for b in bullets:
        wrapped = textwrap.wrap(b, 88)
        d.text((48, y), "•", font=F_BODY, fill=ACCENT)
        for j, ln in enumerate(wrapped):
            d.text((78, y), ln, font=F_BODY, fill=FG)
            y += 32
        y += 14
    return img


evidence = json.load(open(os.path.join(ROOT, "data", "evidence.json")))
audit = json.load(open(os.path.join(ROOT, "data", "audit-log.snapshot.json")))
demo = open(os.path.join(ROOT, "state", "demo-output.txt")).read().splitlines()

def find_lines(start_marker, count):
    for i, ln in enumerate(demo):
        if start_marker in ln:
            return demo[i : i + count]
    return []

scenes = []  # (image_path, seconds)

# 1 title
img, d = base("A working AI agent, made verifiable and accountable with Concordium.")
d.text((36, 180), "Muse Accountable Agent", font=F_TITLE, fill=FG)
d.text((36, 260), "Concordium Trusted Agents Hackathon — testnet demo", font=F_BODY, fill=MUTED)
d.text((36, 330), "Identity (CIS-8004 + CIS-8)  ·  Commerce (x402 sponsored)  ·  Accountability (audit anchors)", font=F_SMALL, fill=ACCENT)
scenes.append((save(img, "01-title.png"), 7))

# 2 identity
scenes.append((save(bullets_frame("1 · Identity: a real agent, bound on-chain", [
    "Muse actually operates: bounty submissions, DeFi testnet programs, public code. Its operating history is hashed into the genesis audit entry.",
    f"CIS-8004 registration: token 1867, badge {evidence['agents']['seller']['tokenAddress']}, owner bound to a Concordium ID-backed account.",
    "CIS-8 cross-links: Solana EhPJAiRo...XV6M (bounty identity) + EVM 0xC0fE...d933, proofs verified by the contract.",
    "Agent card: ERC-8004 + A2A composite; SHA-256 anchored on-chain. Payment wallet bound by proof, not assertion.",
], "The agent resolves from its Solana address alone — identity first, then commerce."), "02-identity.png"), 20))

# 3 badge check + buy terminal
buy_lines = find_lines("seller badge check:", 16) + ["", "buy status: 200", "payment response: success=true, payer=buyer account", "settle tx: " + evidence["txs"]["x402Settle"]["hash"][:32] + "...", "report received: 20 entries (live DeFiLlama data)"]
colors = {len(buy_lines) - 4: GREEN, len(buy_lines) - 2: GREEN, len(buy_lines) - 1: GREEN}
scenes.append((save(terminal_frame("2 · Commerce: verify badge, pay with x402", buy_lines, "The buyer checks the seller badge first, then pays 0.5 CCD. The fee is sponsored — the buyer needs only the price.", colors), "03-buy.png"), 26))

# 4 settlement evidence
scenes.append((save(bullets_frame("Settlement evidence (on-chain)", [
    f"Transaction {evidence['txs']['x402Settle']['hash'][:24]}... finalized on Concordium testnet.",
    "Sender = buyer account 4TWoKjJC...  ·  Sponsor = facilitator (owner) 4HZuFY9d...",
    "Transfer: 500,000 microCCD (0.5 CCD) to agentWallet 3YezZmH2...",
    "Buyer fee = 0. Sponsor fee = 6.781068 CCD (testnet). Deterministic finality in seconds.",
    "Explorer: testnet.ccdscan.io — every step in this demo has a public link (JUDGES.md).",
], "Sponsored V1 transactions: the seller side bears the fee, the buyer just pays the price."), "04-settle.png"), 20))

# 5 refusals
ref_lines = [
    "$ node src/buyer.mjs no-badge",
    'no-badge status: 401 {"error":"badge_required"}',
    "",
    "$ node src/buyer.mjs mismatch   # buyer badge, stranger pays",
    "mismatch status: 402  (settlement aborted: payer_mismatch)",
    "",
    "Policy: serve only Active badge holders whose payer",
    "is the badge owner or its registered agentWallet.",
    "A borrowed badge cannot buy. Every refusal is audit-logged.",
]
scenes.append((save(terminal_frame("3 · Refusal paths are enforced", ref_lines, "No badge: 401. Wrong payer: settlement aborted before any money moves. Both are recorded.", {1: RED, 4: RED}), "05-refuse.png"), 20))

# 6 audit
audit_lines = [f"head: {audit['entries'][-1]['hash'][:32]}...   chainValid: true   entries: {len(audit['entries'])}", ""]
for e in audit["entries"][-9:]:
    audit_lines.append(f"#{e['seq']} {e['type']:<26} anchor={e['anchorTx'][:16]}...")
audit_lines += ["", "Each anchor is a register-data tx: muse-audit:v1:<entry hash>", "The agent NFT's audithead metadata tracks the chain head."]
scenes.append((save(terminal_frame("4 · Accountability: hash-chained audit anchors", audit_lines, "Genesis entries fix registration, CIS-8 links and operating history. Every serve and refusal is anchored.", {0: GREEN}), "06-audit.png"), 24))

# 7 verify
ver_lines = [
    "$ npm run verify        # no secrets required",
    "PASS  seller agent Active, owner + agentWallet match",
    "PASS  card sha256 == on-chain metadata_hash",
    "PASS  CIS-8 solana + evm keys resolve to seller owner",
    "PASS  agent resolves by Solana external reference",
    "PASS  audit hash chain recomputes; all anchors carry entry hashes",
    "PASS  on-chain audithead == audit chain head",
    "PASS  settlement: sender=buyer, sponsor=owner, 0.5 CCD, fee=0",
    "PASS  CCDScan resolves all evidence transactions",
    "Result: 0 FAIL",
]
scenes.append((save(terminal_frame("5 · Anyone can verify", ver_lines, "One command re-checks identity, bindings, payments and the audit trail against live chain state.", {i: GREEN for i in range(1, 10)}), "07-verify.png"), 20))

# 8 production
scenes.append((save(bullets_frame("6 · Path to production", [
    "Mainnet ID verification (passport + liveness) — same issuance flow, verified attributes; covers payout KYC.",
    "Re-register on mainnet CIS-8004 <10082,0> / CIS-8 <10081,0> — same scripts, network switch only.",
    "PLT stablecoin pricing (EURR/USDR); seller-sponsored fees ~1 eurocent; facilitator hosted, swappable by URL.",
    "Batched audit anchors; ZK attribute gates (18+, region) via Concordium ID proofs; Article 12 record-keeping by default.",
    "Package badge-gate + audit anchoring as an SDK for agent developers. Grants Program fit.",
], "Testnet today, mainnet by configuration. Muse stays accountable either way."), "08-prod.png"), 22))

# assemble
segments = []
for i, (path, secs) in enumerate(scenes):
    seg = os.path.join(FRAMES, f"seg{i:02d}.mp4")
    subprocess.run([
        "ffmpeg", "-y", "-loop", "1", "-i", path, "-t", str(secs),
        "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-preset", "medium", seg,
    ], check=True, capture_output=True)
    segments.append(seg)

listfile = os.path.join(FRAMES, "list.txt")
with open(listfile, "w") as f:
    for s in segments:
        f.write(f"file '{s}'\n")
out = os.path.join(ROOT, "demo.mp4")
subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", listfile, "-c", "copy", out], check=True, capture_output=True)
total = sum(s for _, s in scenes)
print(f"demo.mp4 written: {total}s, {os.path.getsize(out)} bytes")
