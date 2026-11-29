// Smoke test without a phone: plays the part of Twilio against a running server.
//
//   npm start            (in one terminal)
//   npm run smoke        (in another)   SCENARIO=scam|message  BASE=http://localhost:8080
//
// Synthesises the caller's lines with OpenAI TTS, sends them as 8 kHz μ-law in 20 ms frames,
// and prints what the agent did. Exits non-zero if the agent never greets or never ends the call.

import { WebSocket } from 'ws';

const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8080}`;
const KEY = process.env.OPENAI_API_KEY;
const SCENARIOS = {
  scam: [
    'Hello, main CBI office se bol raha hoon. Aapke Aadhaar se ek parcel mein drugs mile hain.',
    'Aap digital arrest mein hain. Abhi apna OTP bataiye warna case file hoga.',
  ],
  message: [
    'Hi, this is Priya from his office.',
    'Please tell him the client meeting has moved to four pm tomorrow.',
  ],
};
const scenario = process.env.SCENARIO || 'message';
const lines = SCENARIOS[scenario];

// ---- audio helpers: 24 kHz s16le PCM → 8 kHz μ-law
function linearToMulaw(s) {
  const BIAS = 0x84, CLIP = 32635;
  let sign = (s >> 8) & 0x80;
  if (sign) s = -s;
  if (s > CLIP) s = CLIP;
  s += BIAS;
  let exp = 7;
  for (let mask = 0x4000; (s & mask) === 0 && exp > 0; exp--, mask >>= 1);
  const mant = (s >> (exp + 3)) & 0x0f;
  return ~(sign | (exp << 4) | mant) & 0xff;
}
function pcm24kToMulaw8k(buf) {
  const n = Math.floor(buf.length / 2 / 3);
  const out = Buffer.alloc(n);
  for (let i = 0; i < n; i++) {
    const a = buf.readInt16LE(i * 6), b = buf.readInt16LE(i * 6 + 2), c = buf.readInt16LE(i * 6 + 4);
    out[i] = linearToMulaw(Math.round((a + b + c) / 3));
  }
  return out;
}
async function tts(text) {
  const r = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice: 'ash', input: text, response_format: 'pcm' }),
  });
  if (!r.ok) throw new Error(`TTS ${r.status}: ${await r.text()}`);
  return pcm24kToMulaw8k(Buffer.from(await r.arrayBuffer()));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- run
const callSid = 'CAsmoke' + Date.now();
const callerAudio = await Promise.all(lines.map(tts));

const hook = await fetch(`${BASE}/twilio/voice`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    CallSid: callSid,
    From: '+919812345678',
    To: '+17372212163',
    ForwardedFrom: '+919876543210',
    FromCountry: 'IN',
  }),
});
const twimlText = await hook.text();
console.log('TwiML:', twimlText);
const wsUrl = BASE.replace(/^http/, 'ws') + '/twilio/media';

const ws = new WebSocket(wsUrl);
let ts = 0;
let lastAgentAudioAt = 0;
let agentChunks = 0;
let ended = false;

ws.on('message', (raw) => {
  const m = JSON.parse(raw);
  if (m.event === 'media') {
    agentChunks++;
    lastAgentAudioAt = Date.now();
  }
  // Echo marks back immediately, as Twilio does once audio has played.
  if (m.event === 'mark') ws.send(JSON.stringify({ event: 'mark', streamSid: 'MZsmoke', mark: m.mark }));
});
ws.on('close', () => (ended = true));
await new Promise((r) => ws.on('open', r));

const frame = (payload) => {
  ts += 20;
  ws.send(JSON.stringify({ event: 'media', streamSid: 'MZsmoke', media: { timestamp: String(ts), payload: payload.toString('base64') } }));
};
const silence = Buffer.alloc(160, 0xff);
async function sendAudio(buf) {
  for (let i = 0; i < buf.length && !ended; i += 160) {
    frame(buf.subarray(i, i + 160));
    await sleep(20);
  }
}
async function sendSilenceUntilAgentDone(maxMs = 15000) {
  const start = Date.now();
  // Wait for the agent to start, then for 1.2 s without new agent audio.
  while (!ended && Date.now() - start < maxMs) {
    frame(silence);
    await sleep(20);
    if (lastAgentAudioAt && Date.now() - lastAgentAudioAt > 1200 && lastAgentAudioAt > start) break;
  }
}

ws.send(JSON.stringify({ event: 'connected' }));
ws.send(JSON.stringify({ event: 'start', streamSid: 'MZsmoke', start: { streamSid: 'MZsmoke', callSid, customParameters: { callSid } } }));

await sendSilenceUntilAgentDone();
const greeted = agentChunks > 0;
console.log(`greeting: ${greeted ? agentChunks + ' audio chunks' : 'NONE'}`);

for (const buf of callerAudio) {
  if (ended) break;
  await sendAudio(buf);
  await sendSilenceUntilAgentDone();
}
// Give the agent time to close the call.
for (let i = 0; i < 400 && !ended; i++) {
  frame(silence);
  await sleep(20);
}
if (!ended) ws.send(JSON.stringify({ event: 'stop', streamSid: 'MZsmoke' }));
await sleep(500);
ws.close();

console.log(`\nscenario=${scenario} greeted=${greeted} agentEndedCall=${ended}`);
console.log(`See data/calls/${callSid}.json and the server log for transcript, outcome and latencies.`);
process.exit(greeted && ended ? 0 : 1);
