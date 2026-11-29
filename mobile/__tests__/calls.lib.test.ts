import {demoCalls} from '../src/api/mockCalls';
import {CallSummary} from '../src/api/types';
import {filterCalls, presentCall, sectionCalls} from '../src/lib/calls';
import {extraLeading, fontFamily, scriptOf} from '../src/lib/script';

const byId = (id: string) => demoCalls().find(c => c.id === id) as CallSummary;

describe('presentCall', () => {
  it('message: muted, with call back and put through next time', () => {
    const p = presentCall(byId('c1'));
    expect(p).toMatchObject({
      title: 'Rahul Mehta',
      outcome: 'Message taken',
      tone: 'inkMuted',
      frame: 'plain',
      actions: ['call_back', 'put_through_next'],
    });
  });

  it('put through: ok tone, no actions', () => {
    expect(presentCall(byId('c2'))).toMatchObject({
      outcome: 'Put through',
      tone: 'ok',
      actions: [],
    });
  });

  it('declined sales: muted, never red, masked number', () => {
    const p = presentCall(byId('c3'));
    expect(p.title).toBe('+91 98••• 4471');
    expect(p.outcome).toBe('Declined — sales');
    expect(p.tone).toBe('inkMuted');
    expect(p.frame).toBe('plain');
    expect(p.actions).toEqual(['block', 'put_through_next']);
  });

  it('scam: the only danger frame, number hidden', () => {
    const p = presentCall(byId('c5'));
    expect(p).toMatchObject({
      title: 'Unknown number',
      outcome: 'Ended as a scam',
      tone: 'danger',
      frame: 'scam',
      actions: ['report', 'genuine'],
    });
    const others = demoCalls().filter(c => c.id !== 'c5');
    for (const c of others) {
      expect(presentCall(c).tone).not.toBe('danger');
      expect(presentCall(c).frame).not.toBe('scam');
    }
  });

  it('suspicious tiers are attention, not danger', () => {
    expect(presentCall(byId('c6')).outcome).toBe('Suspicious — not connected');
    expect(presentCall(byId('c10')).outcome).toBe(
      'Claimed to be family — not connected',
    );
    expect(presentCall(byId('c11')).outcome).toBe(
      'Asked them to call through their published number',
    );
    for (const id of ['c6', 'c10', 'c11']) {
      expect(presentCall(byId(id))).toMatchObject({
        tone: 'attention',
        frame: 'suspicious',
      });
    }
  });

  it('badges degraded and unsupported-language calls in words', () => {
    expect(presentCall(byId('c7')).chips).toEqual([
      'Handled by voicemail — the service was down',
    ]);
    expect(presentCall(byId('c8')).chips).toEqual([
      'Language not supported — recorded for you',
    ]);
  });
});

describe('sectionCalls', () => {
  const now = new Date();

  it('groups by day, newest first, and collapses sales declines', () => {
    const sections = sectionCalls(demoCalls(), now);
    expect(sections.map(s => s.title).slice(0, 2)).toEqual([
      'Today',
      'Yesterday',
    ]);
    const today = sections[0].data;
    expect(today.map(r => (r.kind === 'call' ? r.call.id : r.kind))).toEqual([
      'c1',
      'c2',
      'salesGroup',
      'c9',
    ]);
    const group = today[2];
    expect(group.kind === 'salesGroup' && group.calls.length).toBe(2);
  });

  it('leaves a single sales decline as its own card', () => {
    const sections = sectionCalls([byId('c3')], now);
    expect(sections[0].data[0].kind).toBe('call');
  });

  it('adds a quiet Today section when there is only older history', () => {
    const sections = sectionCalls([byId('c5')], now);
    expect(sections[0]).toEqual({
      title: 'Today',
      data: [{kind: 'emptyToday', id: 'empty-today'}],
    });
    expect(sections[1].title).toBe('Yesterday');
  });

  it('returns nothing for no calls', () => {
    expect(sectionCalls([], now)).toEqual([]);
  });
});

describe('filterCalls', () => {
  it('matches caller names and gists, case-insensitively', () => {
    const calls = demoCalls();
    expect(filterCalls(calls, 'rahul').map(c => c.id)).toEqual(['c1']);
    expect(filterCalls(calls, 'LOAN').map(c => c.id)).toEqual(['c3']);
    expect(filterCalls(calls, '  ')).toHaveLength(calls.length);
    expect(filterCalls(calls, 'zzz')).toEqual([]);
  });
});

describe('script', () => {
  it('detects the script of a string', () => {
    expect(scriptOf('Original (Tamil)')).toBe('latin');
    expect(scriptOf('தமிழ்')).toBe('tamil');
    expect(scriptOf('हिन्दी')).toBe('devanagari');
    expect(scriptOf('বাংলা')).toBe('bengali');
    expect(scriptOf('நான் AI உதவியாளர்')).toBe('tamil');
  });

  it('gives Indian scripts their Noto family and 2dp more leading', () => {
    expect(fontFamily('latin', '600')).toBe('Inter_600SemiBold');
    expect(fontFamily('tamil', '400')).toBe('NotoSansTamil_400Regular');
    expect(extraLeading('latin')).toBe(0);
    expect(extraLeading('devanagari')).toBe(2);
  });
});
