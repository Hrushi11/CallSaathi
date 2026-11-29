import {
  VoiceBackend,
  VoiceReply,
  createLiveVoiceSession,
} from '../src/api/liveVoice';
import {VoiceState} from '../src/api/types';

const flush = async () => {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve();
  }
};

function setup(replies: VoiceReply[], heard = 'no loan calls') {
  jest.useFakeTimers();
  const log: string[] = [];
  let next = 0;
  const reply = async () => replies[Math.min(next++, replies.length - 1)];
  const backend: VoiceBackend = {
    transcribe: async uri => {
      log.push(`transcribe ${uri}`);
      return heard;
    },
    interpret: async text => {
      log.push(`interpret ${text}`);
      return reply();
    },
    choose: async (id, optionId) => {
      log.push(`choose ${id} ${optionId}`);
      return reply();
    },
    confirm: async id => {
      log.push(`confirm ${id}`);
      return 'Done.';
    },
    speak: text => {
      log.push(`say ${text}`);
      return () => log.push('hush');
    },
  };
  const recorder = {
    start: jest.fn(async () => true),
    stop: jest.fn(async (): Promise<string | null> => 'file:///say.m4a'),
    cancel: jest.fn(),
  };
  const session = createLiveVoiceSession({backend, recorder});
  const states: VoiceState[] = [];
  session.subscribe(s => states.push(s));
  const last = () => states[states.length - 1];
  const start = async () => {
    jest.advanceTimersByTime(0);
    await flush();
  };
  return {session, log, recorder, states, last, start};
}

const confirmReply: VoiceReply = {
  kind: 'confirm',
  id: 'p1',
  readBack: ['I’ll decline loan calls.'],
};

describe('live voice session', () => {
  afterEach(() => jest.useRealTimers());

  it('records, recognises, reads back, and applies only on a yes', async () => {
    const t = setup([confirmReply]);
    await t.start();
    expect(t.recorder.start).toHaveBeenCalledTimes(1);
    expect(t.last()).toEqual({phase: 'listening', transcript: ''});

    t.session.stopListening();
    await flush();
    expect(t.states).toContainEqual({
      phase: 'thinking',
      transcript: 'no loan calls',
    });
    expect(t.last()).toEqual({
      phase: 'confirming',
      readBack: ['I’ll decline loan calls.'],
    });
    expect(t.log).not.toContain('confirm p1');
    expect(t.log).toContain('say I’ll decline loan calls.');

    t.session.confirm(true);
    await flush();
    expect(t.log).toContain('confirm p1');
    expect(t.last()).toEqual({phase: 'speaking', text: 'Done.'});
    jest.advanceTimersByTime(2000);
    expect(t.last()).toEqual({phase: 'done'});
  });

  it('"No, change it" changes nothing and listens again', async () => {
    const t = setup([confirmReply]);
    await t.start();
    t.session.stopListening();
    await flush();
    t.session.confirm(false);
    await flush();
    expect(t.log.some(l => l.startsWith('confirm'))).toBe(false);
    expect(t.last()).toEqual({phase: 'listening', transcript: ''});
    expect(t.recorder.start).toHaveBeenCalledTimes(2);
  });

  it('a refusal is shown with its reason, and nothing can be confirmed', async () => {
    const t = setup([
      {
        kind: 'refusal',
        text: 'I won’t share OTPs.',
        reason: 'They are secret.',
      },
    ]);
    await t.start();
    t.session.stopListening();
    await flush();
    expect(t.last()).toEqual({
      phase: 'refusal',
      text: 'I won’t share OTPs.',
      reason: 'They are secret.',
    });
    t.session.confirm(true);
    await flush();
    expect(t.log.some(l => l.startsWith('confirm'))).toBe(false);
  });

  it('asks which person once, then reads back', async () => {
    const t = setup([
      {
        kind: 'choose',
        id: 'p2',
        question: 'Which Rahul?',
        options: [{id: 'c1', name: 'Rahul Mehta', number: '+91 98••• 3210'}],
      },
      {kind: 'confirm', id: 'p2', readBack: ['Rahul will always ring.']},
    ]);
    await t.start();
    t.session.stopListening();
    await flush();
    expect(t.last().phase).toBe('choosing');
    t.session.choose('c1');
    await flush();
    expect(t.log).toContain('choose p2 c1');
    expect(t.last()).toEqual({
      phase: 'confirming',
      readBack: ['Rahul will always ring.'],
    });
  });

  it('silence or a mishearing shows the error, then listens again by itself', async () => {
    const t = setup([{kind: 'unclear'}], '   ');
    await t.start();
    t.session.stopListening();
    await flush();
    expect(t.last()).toEqual({phase: 'error'});
    expect(t.log.some(l => l.startsWith('interpret'))).toBe(false);
    jest.advanceTimersByTime(1500);
    await flush();
    expect(t.last()).toEqual({phase: 'listening', transcript: ''});
  });

  it('typing works without a microphone and discards the recording', async () => {
    const t = setup([confirmReply]);
    t.recorder.start.mockResolvedValue(false);
    await t.start();
    t.session.sendText('  no loan calls  ');
    await flush();
    expect(t.recorder.cancel).toHaveBeenCalled();
    expect(t.log).toContain('interpret no loan calls');
    expect(t.log.some(l => l.startsWith('transcribe'))).toBe(false);
    expect(t.last().phase).toBe('confirming');
  });

  it('closing stops the microphone and the speech, and ignores late answers', async () => {
    const t = setup([confirmReply]);
    await t.start();
    t.session.stopListening();
    t.session.close();
    await flush();
    expect(t.recorder.cancel).toHaveBeenCalled();
    expect(t.states.some(s => s.phase === 'confirming')).toBe(false);
  });
});
