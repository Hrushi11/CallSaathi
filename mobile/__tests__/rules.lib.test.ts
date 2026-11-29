import {demoRules} from '../src/api/mockRules';
import {createMockClient} from '../src/api/mock';
import {Rule} from '../src/api/types';
import {expiryLine, groupRules, sourceLine} from '../src/lib/rules';

const now = new Date(2026, 2, 28, 10, 0);
const iso = (y: number, m: number, d: number, h = 9, min = 0) =>
  new Date(y, m, d, h, min).toISOString();
const rule = (over: Partial<Rule>): Rule => ({
  id: 'x',
  section: 'who',
  sentence: 's',
  source: 'said',
  sourceAt: iso(2026, 2, 12),
  state: 'active',
  ...over,
});

describe('sourceLine', () => {
  it('says when a rule was said, by date or by time today', () => {
    expect(sourceLine(rule({}), now)).toBe('said on 12 Mar');
    expect(sourceLine(rule({detail: 'weekdays'}), now)).toBe(
      'said on 12 Mar · weekdays',
    );
    expect(sourceLine(rule({sourceAt: iso(2026, 2, 28, 9, 4)}), now)).toBe(
      'said at 9:04 am',
    );
  });

  it('names the other sources in words', () => {
    expect(sourceLine(rule({source: 'calendar'}), now)).toBe(
      'from your calendar',
    );
    expect(sourceLine(rule({source: 'noticed'}), now)).toBe(
      'noticed, you agreed',
    );
    expect(sourceLine(rule({source: 'call'}), now)).toBe('changed from a call');
  });
});

describe('expiryLine', () => {
  it('reads "Expires at midnight" for a rule ending tonight', () => {
    expect(expiryLine(rule({expiresAt: iso(2026, 2, 29, 0, 0)}), now)).toBe(
      'Expires at midnight',
    );
  });

  it('gives the date for a later expiry', () => {
    expect(expiryLine(rule({expiresAt: iso(2026, 3, 2, 0, 0)}), now)).toBe(
      'Expires 2 Apr',
    );
  });

  it('counts down an interest that closes', () => {
    const closes = (d: number) =>
      expiryLine(
        rule({expiresAt: iso(2026, 2, d, 23, 59), expiryKind: 'closes'}),
        now,
      );
    expect(closes(31)).toBe('Closes 31 Mar · 3 days left');
    expect(closes(29)).toBe('Closes 29 Mar · 1 day left');
    expect(closes(28)).toBe('Closes 28 Mar · today');
  });

  it('says nothing for rules without an expiry or already expired', () => {
    expect(expiryLine(rule({}), now)).toBeNull();
    expect(
      expiryLine(rule({state: 'expired', expiresAt: iso(2026, 2, 1)}), now),
    ).toBeNull();
  });
});

describe('groupRules', () => {
  it('orders sections and keeps expired rules apart', () => {
    const g = groupRules(demoRules());
    expect(g.sections.map(s => s.section)).toEqual([
      'hours',
      'who',
      'decline',
      'say',
      'book',
    ]);
    expect(g.expired).toHaveLength(2);
    expect(
      g.sections.flatMap(s => s.rules).every(r => r.state !== 'expired'),
    ).toBe(true);
  });
});

describe('mock client: one store across screens', () => {
  it('a correction made on a call shows up as a rule, and undo removes it', async () => {
    const api = createMockClient('healthy', 0);
    const before = (await api.getRules()).length;
    const {ruleId, sentence} = await api.submitCorrection('c1', 'put_through');
    const rules = await api.getRules();
    expect(rules).toHaveLength(before + 1);
    expect(rules[0]).toMatchObject({id: ruleId, sentence, section: 'who'});
    await api.undoRule(ruleId);
    expect(await api.getRules()).toHaveLength(before);
  });

  it('accepting a suggestion creates a "noticed" rule', async () => {
    const api = createMockClient('healthy', 0);
    const receipt = await api.answerSuggestion('s1', true);
    const made = (await api.getRules()).find(r => r.id === receipt?.ruleId);
    expect(made).toMatchObject({source: 'noticed', section: 'decline'});
    expect((await api.getKnowledge()).suggestions).toEqual([]);
  });

  it('declining a suggestion creates nothing', async () => {
    const api = createMockClient('healthy', 0);
    const before = (await api.getRules()).length;
    expect(await api.answerSuggestion('s1', false)).toBeNull();
    expect(await api.getRules()).toHaveLength(before);
  });
});
