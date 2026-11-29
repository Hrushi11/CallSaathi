// Audio helpers and the pre-rendered greeting (TECH_SPEC §6.3: "Greeting pre-render ...
// this alone is most of the sub-one-second answer").

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function linearToMulaw(sample) {
  const BIAS = 0x84;
  const CLIP = 32635;
  let s = sample;
  const sign = (s >> 8) & 0x80;
  if (sign) s = -s;
  if (s > CLIP) s = CLIP;
  s += BIAS;
  let exp = 7;
  for (let mask = 0x4000; (s & mask) === 0 && exp > 0; exp--, mask >>= 1);
  const mant = (s >> (exp + 3)) & 0x0f;
  return ~(sign | (exp << 4) | mant) & 0xff;
}

// OpenAI TTS "pcm" is 24 kHz, 16-bit little-endian mono. Twilio wants 8 kHz μ-law.
export function pcm24kToMulaw8k(buf) {
  const n = Math.floor(buf.length / 6);
  const out = Buffer.alloc(n);
  for (let i = 0; i < n; i++) {
    const a = buf.readInt16LE(i * 6);
    const b = buf.readInt16LE(i * 6 + 2);
    const c = buf.readInt16LE(i * 6 + 4);
    out[i] = linearToMulaw(Math.round((a + b + c) / 3));
  }
  return out;
}

export async function tts({ apiKey, text, voice, instructions }) {
  const r = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice, input: text, instructions, response_format: 'pcm' }),
  });
  if (!r.ok) throw new Error(`TTS ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return pcm24kToMulaw8k(Buffer.from(await r.arrayBuffer()));
}

// Rendered once per (text, voice) and cached on disk, so a call never waits on synthesis.
export async function loadGreeting({ apiKey, text, voice, cacheDir }) {
  const hash = crypto.createHash('sha1').update(`${voice}\n${text}`).digest('hex').slice(0, 12);
  const file = path.join(cacheDir, `greeting-${hash}.ulaw`);
  if (fs.existsSync(file)) return fs.readFileSync(file);
  const audio = await tts({
    apiKey,
    text,
    voice,
    instructions: 'Friendly Indian phone assistant. Brisk, natural conversational pace, no long pauses between sentences. Natural Hinglish pronunciation.',
  });
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(file, audio);
  return audio;
}
