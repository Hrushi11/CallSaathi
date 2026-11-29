import {fireEvent, screen} from '@testing-library/react-native';
import React from 'react';
import {Linking} from 'react-native';
import {createMockClient} from '../src/api/mock';
import {ApiClient} from '../src/api/types';
import {CallDetailScreen} from '../src/screens/calls/CallDetailScreen';
import {palettes} from '../src/theme/tokens';
import {renderScreen} from '../test-utils/render';

async function show(callId: string, client?: ApiClient) {
  const onBack = jest.fn();
  const onChanged = jest.fn();
  const c = client ?? createMockClient('healthy', 0);
  await renderScreen(
    <CallDetailScreen callId={callId} onBack={onBack} onChanged={onChanged} />,
    c,
  );
  return {onBack, onChanged, client: c};
}

beforeEach(() => jest.clearAllMocks());

describe('CallDetailScreen: message (P-22)', () => {
  it('shows the four fields, omitting none that are present', async () => {
    await show('c1');
    expect(await screen.findByText('The message')).toBeTruthy();
    expect(screen.getByText('Rahul Mehta · +91 98765 43210')).toBeTruthy();
    expect(screen.getByText('Wants to meet at 7 pm')).toBeTruthy();
    expect(screen.getByText('Today, 7:00 pm')).toBeTruthy();
    expect(screen.getByText('Same number')).toBeTruthy();
    expect(screen.getByText('Today, 11:10 am · 0:31')).toBeTruthy();
    expect(screen.getByText('0:00 / 0:31')).toBeTruthy();
  });

  it('omits absent fields rather than showing them empty', async () => {
    await show('c9');
    await screen.findByText('The message');
    expect(screen.queryByText('When')).toBeNull();
  });

  it('keeps the transcript behind a disclosure and flags uncertain words', async () => {
    await show('c1');
    const row = await screen.findByTestId('see-transcript');
    expect(screen.queryByTestId('transcript')).toBeNull();
    await fireEvent.press(row);
    expect(screen.getByTestId('transcript')).toBeTruthy();
    expect(screen.getAllByText('Saathi').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rahul').length).toBeGreaterThan(0);
    expect(screen.queryByText('I may have misheard this')).toBeNull();
    await fireEvent.press(screen.getByText('7'));
    expect(screen.getByText('I may have misheard this')).toBeTruthy();
  });

  it('offers Call back, Reply and Remind me', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show('c1');
    await fireEvent.press(await screen.findByText('Call back'));
    expect(open).toHaveBeenCalledWith('tel:+919876543210');
    expect(screen.getByText('Reply')).toBeTruthy();
    expect(screen.getByText('Remind me')).toBeTruthy();
  });

  it('corrects the outcome from "This was wrong" (P-25)', async () => {
    const client = createMockClient('healthy', 0);
    const submit = jest.spyOn(client, 'submitCorrection');
    await show('c1', client);
    await fireEvent.press(await screen.findByTestId('detail-more'));
    await fireEvent.press(screen.getByText('This was wrong'));
    expect(screen.getByText('What should I have done?')).toBeTruthy();
    expect(screen.getByText('What I did')).toBeTruthy();
    expect(
      screen.getByTestId('correct-message').props.accessibilityState.disabled,
    ).toBe(true);
    expect(
      screen.getByTestId('correction-save').props.accessibilityState.disabled,
    ).toBe(true);
    await fireEvent.press(screen.getByTestId('correct-declined'));
    await fireEvent.press(screen.getByTestId('correction-save'));
    expect(submit).toHaveBeenCalledWith('c1', 'declined');
    expect(
      await screen.findByText('I’ll decline Rahul from now on'),
    ).toBeTruthy();
    expect(screen.getByText('Undo')).toBeTruthy();
  });

  it('deletes the call, goes back, and can undo', async () => {
    const client = createMockClient('healthy', 0);
    const del = jest.spyOn(client, 'deleteCall');
    const restore = jest.spyOn(client, 'restoreCall');
    const {onBack, onChanged} = await show('c1', client);
    await fireEvent.press(await screen.findByTestId('detail-more'));
    await fireEvent.press(screen.getByText('Delete this call'));
    expect(del).toHaveBeenCalledWith('c1');
    expect(await screen.findByText('Call deleted')).toBeTruthy();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onChanged).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('Undo'));
    expect(restore).toHaveBeenCalledWith('c1');
  });
});

describe('CallDetailScreen: scam (P-23)', () => {
  it('states the claim and the ask separately, and the block', async () => {
    await show('c5');
    expect(await screen.findByText('Ended as a scam')).toBeTruthy();
    expect(screen.getByText('They claimed')).toBeTruthy();
    expect(screen.getByText('To be a police officer')).toBeTruthy();
    expect(screen.getByText('They asked for')).toBeTruthy();
    expect(screen.getByText('A money transfer to avoid arrest')).toBeTruthy();
    expect(
      screen.getByText(/^This number is blocked until \d+ \w+$/),
    ).toBeTruthy();
    expect(
      JSON.stringify(screen.getByTestId('scam-card').props.style),
    ).toContain(palettes.light.dangerWash);
    expect(screen.getByText('Unknown number')).toBeTruthy();
  });

  it('offers Report and This was real, and can unblock', async () => {
    const client = createMockClient('healthy', 0);
    const unblock = jest.spyOn(client, 'unblockCaller');
    await show('c5', client);
    expect(await screen.findByTestId('detail-report')).toBeTruthy();
    expect(screen.getByTestId('detail-genuine')).toBeTruthy();
    await fireEvent.press(screen.getByText('Unblock'));
    expect(unblock).toHaveBeenCalledWith('c5');
    expect(
      await screen.findByText('This number is no longer blocked'),
    ).toBeTruthy();
    expect(screen.queryByText('Unblock')).toBeNull();
  });

  it('impersonation: attention not danger, ring the saved number', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show('c10');
    expect(
      await screen.findByText('Claimed to be family — not connected'),
    ).toBeTruthy();
    const style = JSON.stringify(screen.getByTestId('scam-card').props.style);
    expect(style).toContain(palettes.light.attention);
    expect(style).not.toContain(palettes.light.dangerWash);
    await fireEvent.press(screen.getByText('Ring their saved number'));
    expect(open).toHaveBeenCalledWith('tel:+919876500011');
  });

  it('genuine institution: attention, no report button', async () => {
    await show('c11');
    expect(
      await screen.findByText(
        'Asked them to call through their published number',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('detail-report')).toBeNull();
    expect(screen.getByTestId('detail-genuine')).toBeTruthy();
  });
});

describe('CallDetailScreen: languages (P-24)', () => {
  it('switches between the summary and the original words', async () => {
    await show('c9');
    expect(await screen.findByText('Summary (English)')).toBeTruthy();
    expect(
      screen.getByText('Asks if you can come at 10 tomorrow morning'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tab-original'));
    expect(
      screen.getByText('I’ve kept their own words and voice.'),
    ).toBeTruthy();
    expect(screen.getByText(/लक्ष्मी/)).toBeTruthy();
    expect(screen.queryByText('The message')).toBeNull();
  });

  it('unsupported language: says so, keeps the audio, shows nothing else', async () => {
    await show('c8');
    expect(
      await screen.findByText(
        'I don’t speak this language yet, so I recorded it for you.',
      ),
    ).toBeTruthy();
    expect(screen.getByTestId('player-c8')).toBeTruthy();
    expect(screen.queryByText('The message')).toBeNull();
    expect(screen.queryByTestId('see-transcript')).toBeNull();
    expect(screen.queryByTestId('tab-summary')).toBeNull();
  });
});

describe('CallDetailScreen: states', () => {
  it('load error: plain cause and a retry', async () => {
    let fail = true;
    const good = createMockClient('healthy', 0);
    const client: ApiClient = {
      ...good,
      getCall: id => (fail ? Promise.reject(new Error('x')) : good.getCall(id)),
    };
    await show('c1', client);
    expect(await screen.findByText('I couldn’t load this call.')).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('The message')).toBeTruthy();
  });
});
