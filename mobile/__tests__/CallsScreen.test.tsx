import {fireEvent, screen, waitFor} from '@testing-library/react-native';
import React from 'react';
import {Linking} from 'react-native';
import {Scenario, createMockClient} from '../src/api/mock';
import {ApiClient} from '../src/api/types';
import {CallsScreen} from '../src/screens/calls/CallsScreen';
import {palettes} from '../src/theme/tokens';
import {renderScreen} from '../test-utils/render';

const audio = jest.requireMock('expo-audio').__mockPlayer;

async function show(scenario: Scenario, client?: ApiClient) {
  const onOpenCall = jest.fn();
  const onDemoCall = jest.fn();
  const c = client ?? createMockClient(scenario, 0);
  await renderScreen(
    <CallsScreen onOpenCall={onOpenCall} onDemoCall={onDemoCall} />,
    c,
  );
  return {onOpenCall, onDemoCall, client: c};
}

beforeEach(() => jest.clearAllMocks());

describe('CallsScreen', () => {
  it('draws the P-20 cards grouped by day', async () => {
    await show('healthy');
    expect(await screen.findByText('Rahul Mehta')).toBeTruthy();
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getByText('Yesterday')).toBeTruthy();
    expect(screen.getAllByText('Message taken').length).toBeGreaterThan(0);
    expect(screen.getByText('“Wants to meet at 7 pm”')).toBeTruthy();
    expect(screen.getByText('11:10 am')).toBeTruthy();
    expect(screen.getByText('Put through')).toBeTruthy();
    expect(screen.getByText('2 sales calls declined')).toBeTruthy();
    expect(screen.getByText('Ended as a scam')).toBeTruthy();
    expect(
      screen.getByText('“Claimed to be police, asked for money”'),
    ).toBeTruthy();
    expect(screen.getByText('Suspicious — not connected')).toBeTruthy();
    expect(
      screen.getByText('Handled by voicemail — the service was down'),
    ).toBeTruthy();
    expect(screen.getByText('हिन्दी')).toBeTruthy();
    expect(screen.queryByTestId('calls-search')).toBeNull();
  });

  it('uses red only on the scam card', async () => {
    await show('healthy');
    const scam = await screen.findByTestId('call-c5');
    expect(JSON.stringify(scam.props.style)).toContain(
      palettes.light.dangerWash,
    );
    for (const id of ['c1', 'c2', 'c6', 'c7']) {
      const style = JSON.stringify(
        screen.getByTestId(`call-${id}`).props.style,
      );
      expect(style).not.toContain(palettes.light.danger);
      expect(style).not.toContain(palettes.light.dangerWash);
    }
  });

  it('expands the grouped sales calls into their own cards', async () => {
    await show('healthy');
    const group = await screen.findByTestId('sales-Today');
    expect(screen.queryByTestId('call-c3')).toBeNull();
    await fireEvent.press(group);
    expect(screen.getByTestId('call-c3')).toBeTruthy();
    expect(screen.getAllByText('Declined — sales')).toHaveLength(2);
    expect(screen.getByText('“Pre-approved personal loan”')).toBeTruthy();
  });

  it('opens a call when its card is pressed', async () => {
    const {onOpenCall} = await show('healthy');
    await fireEvent.press(await screen.findByTestId('call-c1'));
    expect(onOpenCall).toHaveBeenCalledWith('c1');
  });

  it('"Put through next time" creates a rule and offers Undo', async () => {
    const client = createMockClient('healthy', 0);
    const submit = jest.spyOn(client, 'submitCorrection');
    const undo = jest.spyOn(client, 'undoRule');
    await show('healthy', client);
    await screen.findByText('Rahul Mehta');
    await fireEvent.press(screen.getAllByText('Put through next time')[0]);
    expect(submit).toHaveBeenCalledWith('c1', 'put_through');
    expect(
      await screen.findByText('Rahul will ring your phone from now on'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByText('Undo'));
    expect(undo).toHaveBeenCalledWith('r1');
    expect(screen.queryByTestId('undo-bar')).toBeNull();
  });

  it('"Call back" dials the caller', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show('healthy');
    await screen.findByText('Rahul Mehta');
    await fireEvent.press(screen.getAllByText('Call back')[0]);
    expect(open).toHaveBeenCalledWith('tel:+919876543210');
  });

  it('"This was real" explains first, then allows the number', async () => {
    const client = createMockClient('healthy', 0);
    const genuine = jest.spyOn(client, 'markGenuine');
    await show('healthy', client);
    await screen.findByText('Ended as a scam');
    await fireEvent.press(screen.getByText('This was real'));
    expect(genuine).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('genuine-confirm'));
    expect(genuine).toHaveBeenCalledWith('c5');
    expect(await screen.findByTestId('undo-bar')).toBeTruthy();
  });

  it('"Report" shows the pre-filled details before leaving the app', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show('healthy');
    await screen.findByText('Ended as a scam');
    await fireEvent.press(screen.getByText('Report'));
    expect(screen.getByText('+91 97000 11122')).toBeTruthy();
    expect(screen.getByText(/1930/)).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('report-confirm'));
    expect(open).toHaveBeenCalledWith('https://sancharsaathi.gov.in');
  });

  it('plays a recording through the shared player', async () => {
    await show('healthy');
    await fireEvent.press(await screen.findByLabelText('Play, 0:31'));
    expect(audio.replace).toHaveBeenCalledTimes(1);
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it('first run: one line and the demo call (P-21)', async () => {
    const {onDemoCall} = await show('firstRun');
    expect(await screen.findByText('No calls handled yet.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try the demo call'));
    expect(onDemoCall).toHaveBeenCalledTimes(1);
  });

  it('history but nothing today: a quiet line with no action (P-21)', async () => {
    await show('quietToday');
    expect(await screen.findByText('Nothing today.')).toBeTruthy();
    expect(screen.queryByText('Try the demo call')).toBeNull();
    expect(screen.getByText('Yesterday')).toBeTruthy();
  });

  it('shows search only once 20 calls exist, and filters', async () => {
    await show('manyCalls');
    const search = await screen.findByTestId('calls-search');
    await fireEvent.changeText(search, 'Sunita');
    await waitFor(() => expect(screen.queryByText('Anil Kumar')).toBeNull());
    expect(screen.getAllByText('Sunita Rao').length).toBeGreaterThan(0);
    await fireEvent.changeText(search, 'nobody at all');
    expect(await screen.findByText('No calls match that.')).toBeTruthy();
  });

  it('load error: plain cause and a retry that recovers', async () => {
    let fail = true;
    const good = createMockClient('healthy', 0);
    const client: ApiClient = {
      ...good,
      getCalls: () => (fail ? Promise.reject(new Error('x')) : good.getCalls()),
    };
    await show('healthy', client);
    expect(await screen.findByTestId('calls-error')).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('Rahul Mehta')).toBeTruthy();
  });
});
