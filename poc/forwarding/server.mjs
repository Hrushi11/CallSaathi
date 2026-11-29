// CallSaathi forwarding POC.
//
// Path under test:
//   caller → user's Indian mobile → operator conditional forwarding → Twilio number
//   → POST /twilio/voice (we log who called and who forwarded) → <Connect><Stream>
//   → WS /twilio/media ↔ OpenAI Realtime (μ-law in, μ-law out, no transcoding)
//
// What it proves (TECH_SPEC §24): the forwarded call arrives, carries the caller's number
// (From) and the diverting number (ForwardedFrom), and an agent answers and converses.
// What it does not prove: Indian latency (the media crosses to the US) or production cost.

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { buildInstructions, GREETING, TOOLS } from './agent.mjs';
import { loadGreeting } from './audio.mjs';

const PORT = Number(process.env.PORT || 8080);
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const MODEL = process.env.OPENAI_REALTIME_MODEL || 'gpt-realtime-2.1';
const VOICE = process.env.OPENAI_VOICE || 'marin';
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || ''; // optional: enables signature checks
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, ''); // needed for signature checks
const MAX_CALL_MS = 3 * 60 * 1000; // TECH_SPEC §6.2 hard limit
const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data/calls');

if (!OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}
fs.mkdirSync(DATA_DIR, { recursive: true });

// Pre-rendered greeting, played the instant the media stream attaches. If synthesis fails,
// the model speaks the greeting live instead (slower, but still correct).
let greetingAudio = null;
try {
  greetingAudio = await loadGreeting({ apiKey: OPENAI_API_KEY, text: GREETING, voice: VOICE, cacheDir: path.resolve('data/cache') });
  console.log(`greeting pre-rendered: ${(greetingAudio.length / 8000).toFixed(1)} s`);
} catch (e) {
  console.warn(`greeting pre-render failed, the model will speak it live: ${e.message}`);
}

// Per-call records, keyed by CallSid. Filled by the webhook, completed by the media stream.
const calls = new Map();

const log = (sid, ...args) =>
  console.log(new Date().toISOString().slice(11, 23), sid ? sid.slice(-6) : '------', ...args);

function newCallRecord(params) {
  return {
    callSid: params.CallSid,
    receivedAt: new Date().toISOString(),
    webhookAtMs: Date.now(),
    // The original caller, if the operator preserved the CLI through forwarding.
    from: params.From || null,
    // The Twilio number that received the call.
    to: params.To || null,
    // The number that diverted the call (SIP Diversion). Null means the operator dropped it.
    forwardedFrom: params.ForwardedFrom || null,
    callerName: params.CallerName || null,
    fromCountry: params.FromCountry || null,
    stirVerstat: params.StirVerstat || null,
    forwarded: Boolean(params.ForwardedFrom),
    agentAnswered: false,
    transcript: [],
    latency: { firstAudioMs: null, turnsMs: [] },
    outcome: null,
  };
}

function saveCall(rec) {
  fs.writeFileSync(path.join(DATA_DIR, `${rec.callSid}.json`), JSON.stringify(rec, null, 2));
}

// ---------------------------------------------------------------- HTTP

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

// https://www.twilio.com/docs/usage/security#validating-requests
function validTwilioSignature(req, params) {
  if (!TWILIO_AUTH_TOKEN) return true;
  if (!PUBLIC_URL) {
    console.warn('TWILIO_AUTH_TOKEN is set but PUBLIC_URL is not; skipping signature check');
    return true;
  }
  const url = PUBLIC_URL + req.url;
  const data = Object.keys(params)
    .sort()
    .reduce((s, k) => s + k + params[k], url);
  const expected = crypto.createHmac('sha1', TWILIO_AUTH_TOKEN).update(data).digest('base64');
  const got = req.headers['x-twilio-signature'] || '';
  return (
    got.length === expected.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected))
  );
}

const xml = (s) =>
  String(s ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);

function twiml(res, body) {
  res.writeHead(200, { 'Content-Type': 'text/xml' });
  res.end(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');

  if (req.method === 'GET' && url.pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('ok');
  }

  if (req.method === 'POST' && url.pathname.startsWith('/twilio/')) {
    const params = Object.fromEntries(new URLSearchParams(await readBody(req)));
    if (!validTwilioSignature(req, params)) {
      res.writeHead(403);
      return res.end('bad signature');
    }

    // Incoming call. This is the moment that answers spike item 3.
    if (url.pathname === '/twilio/voice') {
      const rec = newCallRecord(params);
      calls.set(rec.callSid, rec);
      saveCall(rec);
      log(rec.callSid, `INCOMING from=${rec.from} to=${rec.to} forwardedFrom=${rec.forwardedFrom ?? '(none)'} country=${rec.fromCountry}`);
      startAgent(rec); // warm the agent while Twilio sets up the stream

      const host = req.headers['x-forwarded-host'] || req.headers.host;
      return twiml(
        res,
        `<Connect action="/twilio/after"><Stream url="wss://${xml(host)}/twilio/media">` +
          `<Parameter name="callSid" value="${xml(rec.callSid)}"/>` +
          `</Stream></Connect>`,
      );
    }

    // The stream ended. Either the agent finished (hang up), or the agent never came up
    // (SCR-9: the caller must not hear dead air, so offer a voicemail).
    if (url.pathname === '/twilio/after') {
      const rec = calls.get(params.CallSid);
      const agentFailed = ['agent_unavailable', 'openai_error', 'openai_closed'].includes(rec?.endReason);
      if (rec && !rec.outcome && agentFailed) {
        log(params.CallSid, `agent failed (${rec.endReason}), falling back to voicemail`);
        return twiml(
          res,
          `<Say voice="Polly.Aditi" language="en-IN">Sorry, the assistant is not available right now. Please leave a message after the beep.</Say>` +
            `<Record maxLength="60" playBeep="true"/><Hangup/>`,
        );
      }
      return twiml(res, '<Hangup/>');
    }
  }

  res.writeHead(404);
  res.end();
});

// ---------------------------------------------------------------- agent session
//
// The agent session is opened at the webhook, not when Twilio's media stream connects.
// The TLS + WebSocket + session setup to OpenAI is most of the answer latency, and doing it
// in parallel with Twilio setting up the stream is what gets the greeting under a second
// (SCR-1). Greeting audio that arrives before the stream is attached is queued.

function startAgent(rec) {
  const s = {
    rec,
    openai: null,
    twilio: null,
    streamSid: null,
    queue: [], // Twilio messages produced before the stream attached
    inputQueue: [], // caller audio received before the OpenAI session was ready
    ready: false,
    greetingPlaying: false,
    closed: false,
    // Playback bookkeeping for barge-in (TECH_SPEC §6.4): how much of the current
    // assistant item the caller has actually heard.
    currentItemId: null,
    itemStartTs: 0, // media timestamp (ms) when the item's first chunk went out
    latestMediaTs: 0, // Twilio's clock for inbound audio
    pendingMarks: 0,
    speechStoppedAt: null,
    hangupAfterPlayback: false,
    responseHadAudio: false,
    closingRequested: false,
  };
  rec.session = s;

  const sendOpenAI = (msg) => s.openai.readyState === WebSocket.OPEN && s.openai.send(JSON.stringify(msg));
  // Caller audio that arrives while the session is still coming up is held, not dropped.
  s.appendAudio = (payload) => {
    if (s.ready) sendOpenAI({ type: 'input_audio_buffer.append', audio: payload });
    else s.inputQueue.push(payload);
  };
  s.sendOpenAI = sendOpenAI;
  s.sendTwilio = (msg) => {
    if (!s.twilio) return void s.queue.push(msg);
    if (s.twilio.readyState === WebSocket.OPEN) s.twilio.send(JSON.stringify({ ...msg, streamSid: s.streamSid }));
  };
  s.finish = (reason) => finish(s, reason);

  s.openai = new WebSocket(`wss://api.openai.com/v1/realtime?model=${encodeURIComponent(MODEL)}`, {
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
  });

  // If the agent session is not up within 4 s of the webhook, end the stream so
  // /twilio/after plays the voicemail fallback (SCR-9).
  s.upTimer = setTimeout(() => {
    if (!s.ready) {
      log(rec.callSid, 'agent session not ready within 4s');
      s.finish('agent_unavailable');
    }
  }, 4000);
  s.maxTimer = setTimeout(() => s.finish('max_duration'), MAX_CALL_MS);

  s.openai.on('open', () => {
    sendOpenAI({
      type: 'session.update',
      session: {
        type: 'realtime',
        model: MODEL,
        output_modalities: ['audio'],
        instructions: buildInstructions({ callerNumber: rec.from, greetingAlreadyPlayed: Boolean(greetingAudio) }),
        audio: {
          input: {
            format: { type: 'audio/pcmu' },
            transcription: { model: 'gpt-4o-mini-transcribe' },
            turn_detection: { type: 'server_vad', threshold: 0.5, prefix_padding_ms: 300, silence_duration_ms: 500 },
          },
          output: { format: { type: 'audio/pcmu' }, voice: VOICE },
        },
        tools: TOOLS,
        tool_choice: 'auto',
      },
    });
    if (greetingAudio) {
      // The cached greeting is (or will be) played by the bridge; record it in the
      // conversation so the model knows it was said.
      sendOpenAI({
        type: 'conversation.item.create',
        item: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: GREETING }] },
      });
    } else {
      sendOpenAI({ type: 'response.create' }); // the model speaks the greeting (SCR-2)
    }
    s.ready = true;
    clearTimeout(s.upTimer);
    log(rec.callSid, `agent session ready ${Date.now() - rec.webhookAtMs} ms after webhook`);
    for (const p of s.inputQueue.splice(0)) sendOpenAI({ type: 'input_audio_buffer.append', audio: p });
  });

  s.openai.on('message', (raw) => onOpenAIEvent(s, JSON.parse(raw)));
  s.openai.on('close', () => s.finish('openai_closed'));
  s.openai.on('error', (e) => {
    log(rec.callSid, 'OpenAI socket error:', e.message);
    s.finish('openai_error');
  });
  return s;
}

function onOpenAIEvent(s, ev) {
  const { rec } = s;
  switch (ev.type) {
    case 'response.output_audio.delta':
    case 'response.audio.delta': {
      if (!rec.agentAnswered) markAnswered(s, 'live greeting');
      s.responseHadAudio = true;
      if (s.speechStoppedAt) {
        const ms = Date.now() - s.speechStoppedAt;
        rec.latency.turnsMs.push(ms);
        log(rec.callSid, `turn latency ${ms} ms (caller stopped → first agent audio)`);
        s.speechStoppedAt = null;
      }
      if (ev.item_id !== s.currentItemId) {
        s.currentItemId = ev.item_id;
        s.itemStartTs = s.latestMediaTs;
      }
      s.sendTwilio({ event: 'media', media: { payload: ev.delta } });
      s.sendTwilio({ event: 'mark', mark: { name: 'chunk' } });
      s.pendingMarks++;
      break;
    }

    case 'input_audio_buffer.speech_started':
      if (s.greetingPlaying) {
        // The caller talks over the cached greeting: stop it and listen.
        s.sendTwilio({ event: 'clear' });
        s.greetingPlaying = false;
        log(rec.callSid, 'barge-in during greeting');
        break;
      }
      // Barge-in: the caller talks over the agent. Flush Twilio's buffer and tell the
      // model how much of its reply was actually heard.
      if (s.pendingMarks > 0 && s.currentItemId) {
        const heardMs = Math.max(0, s.latestMediaTs - s.itemStartTs);
        s.sendTwilio({ event: 'clear' });
        s.sendOpenAI({ type: 'conversation.item.truncate', item_id: s.currentItemId, content_index: 0, audio_end_ms: heardMs });
        log(rec.callSid, `barge-in after ${heardMs} ms of agent audio`);
        s.pendingMarks = 0;
        s.currentItemId = null;
      }
      break;

    case 'input_audio_buffer.speech_stopped':
      s.speechStoppedAt = Date.now();
      break;

    case 'conversation.item.input_audio_transcription.completed':
      rec.transcript.push({ who: 'caller', text: ev.transcript?.trim(), at: new Date().toISOString() });
      log(rec.callSid, `CALLER: ${ev.transcript?.trim()}`);
      break;

    case 'response.output_audio_transcript.done':
    case 'response.audio_transcript.done':
      rec.transcript.push({ who: 'agent', text: ev.transcript?.trim(), at: new Date().toISOString() });
      log(rec.callSid, `AGENT:  ${ev.transcript?.trim()}`);
      break;

    case 'response.function_call_arguments.done': {
      if (ev.name !== 'end_call') break;
      let args = {};
      try {
        args = JSON.parse(ev.arguments || '{}');
      } catch {}
      rec.outcome = args;
      log(rec.callSid, `OUTCOME ${JSON.stringify(args)}`);
      if (s.responseHadAudio || s.closingRequested) {
        s.hangupAfterPlayback = true;
      } else {
        // The model ended the call without a word to the caller. Never hang up in silence:
        // ask for the closing line, and hang up once that has played.
        s.closingRequested = true;
        s.sendOpenAI({
          type: 'conversation.item.create',
          item: { type: 'function_call_output', call_id: ev.call_id, output: JSON.stringify({ ok: true, note: 'Now say your one-sentence closing line to the caller. Do not call end_call again.' }) },
        });
        s.needsClosingResponse = true;
      }
      break;
    }

    case 'response.created':
      s.responseHadAudio = false;
      break;

    case 'response.done':
      if (s.needsClosingResponse) {
        s.needsClosingResponse = false;
        s.hangupAfterPlayback = true; // hang up after the closing response finishes
        s.sendOpenAI({ type: 'response.create', response: { tool_choice: 'none' } });
        break;
      }
      // Once the closing line is queued, a final mark tells us when it has finished playing.
      if (s.hangupAfterPlayback) s.sendTwilio({ event: 'mark', mark: { name: 'hangup' } });
      break;

    case 'error':
      log(rec.callSid, 'OpenAI error:', JSON.stringify(ev.error));
      break;
  }
}

function markAnswered(s, how) {
  const { rec } = s;
  rec.agentAnswered = true;
  rec.latency.firstAudioMs = Date.now() - rec.webhookAtMs;
  log(rec.callSid, `answered (${how}) ${rec.latency.firstAudioMs} ms after webhook`);
}

function finish(s, reason) {
  if (s.closed) return;
  s.closed = true;
  clearTimeout(s.upTimer);
  clearTimeout(s.maxTimer);
  const { rec } = s;
  rec.endedAt = new Date().toISOString();
  rec.endReason = reason;
  const { session, ...toSave } = rec;
  saveCall(toSave);
  log(rec.callSid, `ENDED (${reason}) outcome=${rec.outcome?.outcome ?? 'none'}`);
  s.openai?.close();
  // Closing the stream makes Twilio fetch <Connect action>, which hangs up or plays voicemail.
  if (s.twilio?.readyState === WebSocket.OPEN) s.twilio.close();
  setTimeout(() => calls.delete(rec.callSid), 60_000);
}

// ---------------------------------------------------------------- media stream

const wss = new WebSocketServer({ server, path: '/twilio/media' });

wss.on('connection', (twilio) => {
  let s = null;

  twilio.on('message', (raw) => {
    const msg = JSON.parse(raw);
    switch (msg.event) {
      case 'start': {
        const sid = msg.start.customParameters?.callSid || msg.start.callSid;
        let rec = calls.get(sid);
        if (!rec) {
          // Stream without a webhook we saw (e.g. server restarted mid-call).
          rec = newCallRecord({ CallSid: sid });
          calls.set(sid, rec);
        }
        s = rec.session || startAgent(rec);
        if (s.closed) return twilio.close();
        s.twilio = twilio;
        s.streamSid = msg.start.streamSid;
        log(sid, `media stream attached ${Date.now() - rec.webhookAtMs} ms after webhook, ${s.queue.length} queued messages`);
        if (greetingAudio && !rec.agentAnswered) {
          // Play the cached greeting immediately: no model round trip on the answer path.
          s.sendTwilio({ event: 'media', media: { payload: greetingAudio.toString('base64') } });
          s.sendTwilio({ event: 'mark', mark: { name: 'greeting' } });
          s.greetingPlaying = true;
          markAnswered(s, 'cached greeting');
        }
        for (const m of s.queue.splice(0)) s.sendTwilio(m);
        break;
      }
      case 'media':
        if (!s) return;
        s.latestMediaTs = Number(msg.media.timestamp);
        s.appendAudio(msg.media.payload);
        break;
      case 'mark':
        if (!s) return;
        if (msg.mark?.name === 'hangup') return s.finish('agent_ended');
        if (msg.mark?.name === 'greeting') return void (s.greetingPlaying = false);
        if (s.pendingMarks > 0) s.pendingMarks--;
        break;
      case 'stop':
        s?.finish('caller_hung_up');
        break;
    }
  });

  twilio.on('close', () => s?.finish('twilio_closed'));
});

server.listen(PORT, () => {
  console.log(`CallSaathi forwarding POC on :${PORT}  model=${MODEL} voice=${VOICE}`);
  console.log(`Twilio "A call comes in" webhook → POST <public-url>/twilio/voice`);
});
