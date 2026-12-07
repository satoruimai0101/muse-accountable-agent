#!/usr/bin/env bash
# Deterministic end-to-end demo for Muse Accountable Agent.
# Starts the facilitator + API server, then runs: badge verification,
# a paid purchase (x402 sponsored settlement), and two refusal paths.
# Every outcome lands in the hash-chained audit log with on-chain anchors.
set -u
cd "$(dirname "$0")/.."
export NODE_USE_ENV_PROXY=1
export ALLOW_UNPUBLISHED_CARD=${ALLOW_UNPUBLISHED_CARD:-1}

cleanup() { kill $FAC_PID $SRV_PID 2>/dev/null; }
trap cleanup EXIT

echo "== starting facilitator (sponsor = agent owner) =="
node src/facilitator.mjs > state/facilitator.log 2>&1 &
FAC_PID=$!
echo "== starting API server (badge gate + x402) =="
node src/server.mjs > state/server.log 2>&1 &
SRV_PID=$!
for i in $(seq 1 30); do
  curl -s http://localhost:4020/health >/dev/null && curl -s http://localhost:4021/health >/dev/null && break
  sleep 1
done
curl -s http://localhost:4020/health; echo

echo
echo "== 1) buyer verifies seller badge, pays 0.5 CCD via x402 =="
node src/buyer.mjs buy

echo
echo "== 2) refusal: no badge =="
node src/buyer.mjs no-badge

echo
echo "== 3) refusal: badge presented but payer is an unrelated account =="
node src/buyer.mjs mismatch

echo
echo "== waiting for audit anchors to finalize =="
for i in $(seq 1 60); do
  PENDING=$(curl -s http://localhost:4020/v1/audit | node -e "
let d=''; process.stdin.on('data',c=>d+=c).on('end',()=>{
  const a=JSON.parse(d);
  console.log(a.entries.filter(e=>!e.anchorTx).length);
});")
  [ "$PENDING" = "0" ] && break
  sleep 3
done
sleep 20
echo "== audit log (public) =="
curl -s http://localhost:4020/v1/audit | node -e "
let d=''; process.stdin.on('data',c=>d+=c).on('end',()=>{
  const a=JSON.parse(d);
  console.log('chainValid:', a.chainValid, 'head:', a.head);
  for (const e of a.entries) console.log('#'+e.seq, e.type, e.detail?.reason||'', 'anchor='+(e.anchorTx||'PENDING'));
});"

echo
echo "== independent verification =="
node src/verify.mjs
