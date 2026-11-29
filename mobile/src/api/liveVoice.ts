import {Recorder} from '../lib/recorder';
import {VoiceOption, VoiceSession, VoiceState} from './types';

/** What the server answers to an instruction. Nothing has changed yet. */
export type VoiceReply =
  | {kind: 'confirm'; id: string; readBack: string[]}
  | {kind: 'choose'; id: string; question: string; options: VoiceOption[]}
  | {kind: 'refusal'; text: string; reason: string}
  | {kind: 'unclear'};

export type VoiceBackend = {
  /** Sends a recording and resolves with what was said. */
  transcribe(uri: string): Promise<string>;
  interpret(text: string): Promise<VoiceReply>;
  choose(id: string, optionId: string): Promise<VoiceReply>;
  /** Applies a proposal the user said yes to. Resolves with what to say. */
  confirm(id: string): Promise<string>;
  /** Says a sentence aloud. Returns a function that stops it. */
  speak(text: string): () => void;
};

type Options = {
  backend: VoiceBackend;
  recorder: Recorder;
  /** How long "Done." stays up, and how long a mishearing shows. */
  doneMs?: number;
  errorMs?: number;
};

/**
 * One real exchange with the agent: record, recognise, understand, read
 * back, and apply only on a yes. It emits the same states as the scripted
 * session, so the overlay does not know which one it has.
 */
export function createLiveVoiceSession({
  backend,
  recorder,
  doneMs = 1600,
  errorMs = 1500,
}: Options): VoiceSession {
  const listeners = new Set<(s: VoiceState) => void>();
  let state: VoiceState = {phase: 'listening', transcript: ''};
  let closed = false;
  let pendingId: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let hush: () => void = () => {};
  // Each new step makes the answers to older ones irrelevant.
  let turn = 0;

  const emit = (next: VoiceState) => {
    if (closed) {
      return;
    }
    state = next;
    listeners.forEach(l => l(next));
  };
  const later = (ms: number, fn: () => void) => {
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(fn, ms);
  };
  const say = (text: string) => {
    hush();
    try {
      hush = backend.speak(text);
    } catch {
      hush = () => {};
    }
  };

  const listen = () => {
    turn += 1;
    pendingId = null;
    hush();
    emit({phase: 'listening', transcript: ''});
    // Without a microphone the overlay still works: "Type instead".
    recorder.start().catch(() => false);
  };

  const misheard = () => {
    emit({phase: 'error'});
    later(errorMs, listen);
  };

  const show = (reply: VoiceReply) => {
    switch (reply.kind) {
      case 'confirm':
        pendingId = reply.id;
        emit({phase: 'confirming', readBack: reply.readBack});
        say(reply.readBack.join(' '));
        break;
      case 'choose':
        pendingId = reply.id;
        emit({
          phase: 'choosing',
          question: reply.question,
          options: reply.options,
        });
        say(reply.question);
        break;
      case 'refusal':
        emit({phase: 'refusal', text: reply.text, reason: reply.reason});
        say(reply.text);
        break;
      case 'unclear':
        misheard();
        break;
    }
  };

  const understand = (text: string) => {
    const mine = (turn += 1);
    emit({phase: 'thinking', transcript: text});
    backend
      .interpret(text)
      .then(reply => {
        if (mine === turn) {
          show(reply);
        }
      })
      .catch(() => {
        if (mine === turn) {
          misheard();
        }
      });
  };

  // Start at once: a deferred start could undo a sentence typed straight away.
  listen();

  return {
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => {
        listeners.delete(listener);
      };
    },
    stopListening() {
      if (state.phase !== 'listening') {
        return;
      }
      const mine = (turn += 1);
      emit({phase: 'thinking', transcript: ''});
      recorder
        .stop()
        .then(uri => (uri ? backend.transcribe(uri) : ''))
        .then(text => {
          if (mine !== turn) {
            return;
          }
          if (text.trim()) {
            understand(text.trim());
          } else {
            misheard();
          }
        })
        .catch(() => {
          if (mine === turn) {
            misheard();
          }
        });
    },
    confirm(yes) {
      if (state.phase !== 'confirming' || !pendingId) {
        return;
      }
      if (!yes) {
        listen();
        return;
      }
      const id = pendingId;
      const mine = (turn += 1);
      pendingId = null;
      backend
        .confirm(id)
        .then(said => {
          if (mine !== turn) {
            return;
          }
          emit({phase: 'speaking', text: said});
          say(said);
          later(doneMs, () => emit({phase: 'done'}));
        })
        .catch(() => {
          if (mine === turn) {
            misheard();
          }
        });
    },
    retry() {
      listen();
    },
    choose(optionId) {
      if (state.phase !== 'choosing' || !pendingId) {
        return;
      }
      const mine = (turn += 1);
      backend
        .choose(pendingId, optionId)
        .then(reply => {
          if (mine === turn) {
            show(reply);
          }
        })
        .catch(() => {
          if (mine === turn) {
            misheard();
          }
        });
    },
    sendText(text) {
      if (!text.trim()) {
        return;
      }
      recorder.cancel();
      understand(text.trim());
    },
    close() {
      if (timer) {
        clearTimeout(timer);
      }
      turn += 1;
      closed = true;
      hush();
      recorder.cancel();
      listeners.clear();
    },
  };
}
