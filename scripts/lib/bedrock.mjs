// Claude on Amazon Bedrock (Converse API, Bearer API key). Pattern from techmuns/paramemo callClaude,
// with two fixes: no temperature/topP (current models reject sampling params), and inference-profile ids.
import { sleep } from './util.mjs';

export const DEFAULT_MODEL_CHAIN = [
  'global.anthropic.claude-opus-5-5',
  'us.anthropic.claude-opus-5-5',
  'global.anthropic.claude-sonnet-5-5',
  'us.anthropic.claude-sonnet-5',
  'us.anthropic.claude-sonnet-4-5-20250929-v1:0',
];

export function modelChain(env = process.env) {
  const raw = (env.BEDROCK_MODEL_IDS || '').trim();
  if (raw) {
    const list = raw.split(',').map((s) => s.trim()).filter(Boolean);
    if (list.length) return list;
  }
  return DEFAULT_MODEL_CHAIN;
}

export function bedrockConfigured(env = process.env) {
  return Boolean(env.BEDROCK_API_KEY && env.BEDROCK_API_KEY.trim());
}

/** Never let the key reach a log line. */
function scrub(s, env) {
  const k = env.BEDROCK_API_KEY;
  return k ? String(s).split(k).join('[redacted]') : String(s);
}

/**
 * Call Claude through the model chain. Returns { text, model }.
 * 429/5xx/network → retry the same id twice (1.5 s, 3 s). 400/403/404 → next id. Response bodies are logged.
 */
export async function callClaude({ system, user, maxTokens = 16000, models }, env = process.env) {
  if (!bedrockConfigured(env)) throw new Error('BEDROCK_API_KEY is not set');
  const region = (env.AWS_REGION || 'us-east-1').trim();
  const headers = { Authorization: `Bearer ${env.BEDROCK_API_KEY.trim()}`, 'Content-Type': 'application/json', Accept: 'application/json' };
  const body = JSON.stringify({
    system: [{ text: system }],
    messages: [{ role: 'user', content: [{ text: user }] }],
    inferenceConfig: { maxTokens },
  });
  const tried = [];
  for (const modelId of models ?? modelChain(env)) {
    const endpoint = `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(modelId)}/converse`;
    let lastErr = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await sleep(attempt === 1 ? 1500 : 3000);
      let res;
      try {
        res = await fetch(endpoint, { method: 'POST', headers, body, signal: AbortSignal.timeout(300_000) });
      } catch (e) {
        lastErr = `network error: ${e.message}`;
        console.warn(`  bedrock ${modelId}: ${scrub(lastErr, env)}`);
        continue;
      }
      const text = await res.text().catch(() => '');
      if (res.status === 200) {
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          lastErr = 'response was not JSON';
          console.warn(`  bedrock ${modelId}: ${lastErr}: ${scrub(text.slice(0, 300), env)}`);
          break;
        }
        const parts = data?.output?.message?.content;
        const out = Array.isArray(parts) ? parts.filter((p) => typeof p?.text === 'string').map((p) => p.text).join('') : '';
        console.log(`  bedrock ${modelId}: HTTP 200, ${out.length} chars, stop=${data?.stopReason ?? '?'}`);
        if (!out) {
          lastErr = 'empty answer';
          break;
        }
        return { text: out, model: modelId };
      }
      lastErr = `HTTP ${res.status}: ${text.slice(0, 400)}`;
      console.warn(`  bedrock ${modelId}: ${scrub(lastErr, env)}`);
      if (res.status === 429 || res.status >= 500) continue; // same id again
      break; // 400/403/404 and anything else → next id
    }
    tried.push(`${modelId} → ${scrub(lastErr, env)}`);
  }
  throw new Error(`No Bedrock model answered. Tried: ${tried.join(' | ')}`);
}
