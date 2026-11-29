import {act, render} from '@testing-library/react-native';
import React from 'react';
import {ApiProvider} from '../src/api/ApiProvider';
import {createMockClient} from '../src/api/mock';
import {ApiClient, CallSummary} from '../src/api/types';
import {CallWatcher} from '../src/notifications/CallWatcher';
import {callHandled} from '../src/notifications/content';

const call = (id: string, more: Partial<CallSummary> = {}): CallSummary => ({
  id,
  at: '2026-11-29T10:00:00Z',
  outcome: 'message',
  durationSec: 20,
  flags: [],
  ...more,
});

async function watch(live: boolean, lists: CallSummary[][]) {
  jest.useFakeTimers();
  const notify = jest.fn(async () => true);
  let turn = 0;
  const client: ApiClient = {
    ...createMockClient('firstRun', 0),
    live,
    getCalls: async () => lists[Math.min(turn++, lists.length - 1)],
  };
  await render(
    <ApiProvider client={client}>
      <CallWatcher everyMs={1000} notify={notify} />
    </ApiProvider>,
  );
  const tick = () => act(async () => jest.advanceTimersByTime(1000));
  return {notify, tick};
}

describe('CallWatcher', () => {
  afterEach(() => jest.useRealTimers());

  it('does not announce the calls already there when the app opens', async () => {
    const {notify, tick} = await watch(true, [[call('a')], [call('a')]]);
    await tick();
    expect(notify).not.toHaveBeenCalled();
  });

  it('announces each new call once, by name or masked number', async () => {
    const {notify, tick} = await watch(true, [
      [call('a')],
      [
        call('c', {callerNumber: '+919876544471', gist: 'About the invoice'}),
        call('b', {callerName: 'Amma'}),
        call('a'),
      ],
    ]);
    await tick();
    await tick();
    expect(notify.mock.calls.map(c => (c as unknown[])[0])).toEqual([
      callHandled({id: 'b', who: 'Amma', outcome: 'message'}),
      callHandled({
        id: 'c',
        who: '+91 98••• 4471',
        outcome: 'message',
        gist: 'About the invoice',
      }),
    ]);
  });

  it('does nothing on demo data', async () => {
    const {notify, tick} = await watch(false, [[], [call('a')]]);
    await tick();
    expect(notify).not.toHaveBeenCalled();
  });
});

describe('callHandled', () => {
  it('puts a stopped scam on the scam channel', () => {
    const n = callHandled({id: 'x', outcome: 'scam'});
    expect(n.channel).toBe('scam');
    expect(n.title).toBe('Scam call stopped');
  });

  it('says what happened in the title', () => {
    expect(callHandled({id: 'x', who: 'Amma', outcome: 'message'}).title).toBe(
      'Amma left a message',
    );
    expect(callHandled({id: 'x', outcome: 'declined'}).title).toBe(
      'I declined a call',
    );
  });
});
