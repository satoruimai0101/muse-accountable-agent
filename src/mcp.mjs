// Minimal JSON-RPC client for the hosted Concordium Agent Registry MCP service.
// The service only builds sign-ready payloads and reads chain state; it never sees keys.
import { MCP_URL, NETWORK } from './config.mjs';

let nextId = 1;

async function rpc(method, params) {
    const res = await fetch(MCP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }),
    });
    const text = await res.text();
    // Responses may arrive as plain JSON or as an SSE frame.
    let payload;
    try {
        payload = JSON.parse(text);
    } catch {
        const line = text.split('\n').find((l) => l.startsWith('data:'));
        if (!line) throw new Error(`MCP ${method}: unparseable response: ${text.slice(0, 300)}`);
        payload = JSON.parse(line.slice(5));
    }
    if (payload.error) throw new Error(`MCP ${method} error: ${JSON.stringify(payload.error).slice(0, 500)}`);
    return payload.result;
}

export async function callTool(name, args = {}) {
    const result = await rpc('tools/call', { name, arguments: { network: NETWORK, ...args } });
    // Tool results come back as content blocks; the payload is JSON text.
    const block = result?.content?.find((c) => c.type === 'text');
    if (block) {
        try {
            return JSON.parse(block.text);
        } catch {
            return block.text;
        }
    }
    return result;
}
