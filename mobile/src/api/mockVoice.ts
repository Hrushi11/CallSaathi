import {TaskDraft, VoiceOption, VoiceSession, VoiceState} from './types';

/** What the scripted stand-in for the agent does in one session. */
export type VoiceScript =
  | {
      kind: 'action';
      utterance: string;
      readBack: string[];
      /** Read back as a retry task instead of plain sentences. */
      draft?: TaskDraft;
      /** Read back as outbound-booking chips instead of plain sentences. */
      chips?: string[];
      /** A clarifying question asked once before the read-back. */
      ask?: {question: string; options: VoiceOption[]};
      apply: () => void | Promise<void>;
      done: string;
    }
  | {kind: 'question'; utterance: string; answer: string}
  | {kind: 'refusal'; utterance: string; text: string; reason: string}
  /** Mishear once, then carry on with `then`. */
  | {kind: 'unclear'; then: VoiceScript};

function confirmation(
  script: Extract<VoiceScript, {kind: 'action'}>,
): VoiceState {
  if (script.draft) {
    return {phase: 'confirmingTask', draft: script.draft};
  }
  if (script.chips) {
    return {phase: 'confirmingBooking', chips: script.chips};
  }
  return {phase: 'confirming', readBack: script.readBack};
}

/**
 * A scripted voice session for UI-first development. No microphone, no
 * recognition, no speech: it plays a fixed exchange through the same states
 * the real agent will emit. `stepMs` of 0 makes every step immediate.
 */
export function createScriptedSession(
  script: VoiceScript,
  stepMs: number,
): VoiceSession {
  const listeners = new Set<(s: VoiceState) => void>();
  let state: VoiceState = {phase: 'listening', transcript: ''};
  let current = script;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;
  let asked = false;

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
    timer = setTimeout(fn, stepMs === 0 ? 0 : ms);
  };

  const respond = () => {
    if (current.kind === 'action') {
      if (current.ask && !asked) {
        asked = true;
        emit({phase: 'choosing', ...current.ask});
      } else {
        emit(confirmation(current));
      }
    } else if (current.kind === 'question') {
      emit({phase: 'speaking', text: current.answer});
      later(stepMs * 20, () => emit({phase: 'done'}));
    } else if (current.kind === 'refusal') {
      emit({phase: 'refusal', text: current.text, reason: current.reason});
    }
  };

  const think = (transcript: string) => {
    emit({phase: 'thinking', transcript});
    later(stepMs * 6, respond);
  };

  const listen = () => {
    if (current.kind === 'unclear') {
      const next = current.then;
      emit({phase: 'listening', transcript: ''});
      later(stepMs * 8, () => {
        emit({phase: 'error'});
        later(1500, () => {
          current = next;
          listen();
        });
      });
      return;
    }
    const words = current.utterance.split(' ');
    let shown = 0;
    emit({phase: 'listening', transcript: ''});
    const next = () => {
      shown += 1;
      emit({phase: 'listening', transcript: words.slice(0, shown).join(' ')});
      if (shown < words.length) {
        later(stepMs, next);
      } else {
        later(stepMs * 5, () => think(words.join(' ')));
      }
    };
    later(stepMs * 3, next);
  };

  later(0, listen);

  return {
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => {
        listeners.delete(listener);
      };
    },
    stopListening() {
      if (state.phase === 'listening' && current.kind !== 'unclear') {
        think(current.utterance);
      }
    },
    confirm(yes) {
      const confirming =
        state.phase === 'confirming' ||
        state.phase === 'confirmingTask' ||
        state.phase === 'confirmingBooking';
      if (!confirming || current.kind !== 'action') {
        return;
      }
      if (!yes) {
        listen();
        return;
      }
      const action = current;
      Promise.resolve(action.apply())
        .then(() => {
          emit({phase: 'speaking', text: action.done});
          later(stepMs * 14, () => emit({phase: 'done'}));
        })
        .catch(() => emit({phase: 'error'}));
    },
    retry() {
      asked = false;
      listen();
    },
    choose() {
      if (state.phase === 'choosing' && current.kind === 'action') {
        emit(confirmation(current));
      }
    },
    sendText(text) {
      if (current.kind !== 'unclear' && text.trim()) {
        think(text.trim());
      }
    },
    close() {
      if (timer) {
        clearTimeout(timer);
      }
      closed = true;
      listeners.clear();
    },
  };
}
