import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';
import {Linking} from 'react-native';
import {Scenario, createMockClient} from '../src/api/mock';
import {ApiClient} from '../src/api/types';
import {
  MAX_QUIET_HOURS,
  quietLonger,
  quietPresets,
  reachLine,
} from '../src/lib/quiet';
import {HomeScreen} from '../src/screens/home/HomeScreen';
import {IncomingHost} from '../src/screens/live/IncomingHost';
import {PutThroughScreen} from '../src/screens/live/PutThroughScreen';
import {ThemeProvider} from '../src/theme/ThemeProvider';
import {palettes} from '../src/theme/tokens';
import {renderScreen} from '../test-utils/render';

const home = async (scenario: Scenario, client?: ApiClient) => {
  const c = client ?? createMockClient(scenario, 0);
  await renderScreen(<HomeScreen />, c);
  return c;
};

describe('quiet presets (DND-8)', () => {
  it('always has an end, and never an open-ended choice', () => {
    const morning = new Date(2026, 2, 10, 10, 0);
    const labels = quietPresets(morning).map(p => p.label);
    expect(labels).toEqual(['1 hour', '2 hours', 'Until 5:00 pm']);
    for (const p of [...quietPresets(morning), ...quietLonger(morning)]) {
      const hours = (p.until.getTime() - morning.getTime()) / 3600000;
      expect(hours).toBeGreaterThan(0);
      expect(hours).toBeLessThanOrEqual(MAX_QUIET_HOURS);
    }
  });

  it('drops "Until 5 pm" once 5 pm has passed', () => {
    const evening = new Date(2026, 2, 10, 18, 0);
    expect(quietPresets(evening).map(p => p.key)).toEqual(['1h', '2h']);
  });

  it('names who can still get through', () => {
    expect(reachLine(['Amma', 'Priya'])).toBe(
      'Amma and 2 others can reach you',
    );
    expect(reachLine(['Amma'])).toBe('Amma and 1 other can reach you');
    expect(reachLine([])).toBe('Anyone who says it’s urgent can reach you');
  });
});

describe('Do Not Disturb on Home (P-32)', () => {
  it('shows who can still reach you before starting, then starts', async () => {
    const client = createMockClient('healthy', 0);
    const start = jest.spyOn(client, 'startQuiet');
    await home('healthy', client);
    await screen.findByText('Answering your calls');
    await fireEvent.press(screen.getByTestId('quiet-button'));
    expect(screen.getByText('How long should I keep it quiet?')).toBeTruthy();
    expect(screen.getByText('Who can still reach you')).toBeTruthy();
    expect(screen.getByText('Amma')).toBeTruthy();
    expect(screen.getByText('anyone who says it’s urgent')).toBeTruthy();
    expect(screen.queryByText(/turn it off/i)).toBeNull();
    expect(
      screen.getByTestId('quiet-start').props.accessibilityState.disabled,
    ).toBe(true);
    await fireEvent.press(screen.getByTestId('quiet-2h'));
    await fireEvent.press(screen.getByTestId('quiet-start'));
    expect(start).toHaveBeenCalledTimes(1);
    const until = new Date(start.mock.calls[0][0]).getTime();
    expect(Math.round((until - Date.now()) / 60000)).toBe(120);
    expect(
      await screen.findByText(
        /^Quiet until .+ · Amma and 3 others can reach you$/,
      ),
    ).toBeTruthy();
  });

  it('"Choose" reveals longer durations up to 12 hours', async () => {
    await home('healthy');
    await screen.findByText('Answering your calls');
    await fireEvent.press(screen.getByTestId('quiet-button'));
    expect(screen.queryByText('12 hours')).toBeNull();
    await fireEvent.press(screen.getByTestId('quiet-choose'));
    expect(screen.getByText('12 hours')).toBeTruthy();
  });

  it('active: accent state line; ending it brings the "While you were quiet" digest', async () => {
    const client = createMockClient('quiet', 0);
    const end = jest.spyOn(client, 'endQuiet');
    await home('quiet', client);
    const line = await screen.findByTestId('state-line');
    expect(line.props.accessibilityLabel).toMatch(/^Quiet until /);
    expect(JSON.stringify(screen.toJSON())).toContain(
      palettes.light.accentWash,
    );
    await fireEvent.press(line);
    await fireEvent.press(screen.getByTestId('quiet-end'));
    expect(end).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Answering your calls')).toBeTruthy();
    expect(screen.getByText('While you were quiet')).toBeTruthy();
  });

  it('offers the button only while answering normally', async () => {
    await home('quiet');
    await screen.findByTestId('state-line');
    expect(screen.queryByTestId('quiet-button')).toBeNull();
  });

  it('hides the button when forwarding is broken', async () => {
    await home('brokenForwarding');
    await screen.findByText('Not answering — tap to fix');
    expect(screen.queryByTestId('quiet-button')).toBeNull();
  });

  it('refuses a session longer than 12 hours', async () => {
    const client = createMockClient('healthy', 0);
    const tooLong = new Date(Date.now() + 13 * 3600000).toISOString();
    await expect(client.startQuiet(tooLong)).rejects.toThrow();
  });
});

describe('guardian Home (P-18)', () => {
  it('pins the family card with status, counts and flags only', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await home('guardian');
    expect(await screen.findByTestId('family-card')).toBeTruthy();
    expect(screen.getByText('Amma')).toBeTruthy();
    expect(screen.getByText('Protected')).toBeTruthy();
    expect(screen.getByText('14 calls screened this week')).toBeTruthy();
    expect(screen.getByText(/^1 scam stopped on \w+day$/)).toBeTruthy();
    expect(screen.getByText('See what I can see')).toBeTruthy();
    await fireEvent.press(screen.getByText('Call Amma'));
    expect(open).toHaveBeenCalledWith('tel:+919876500011');
    const json = JSON.stringify(screen.toJSON());
    expect(json.indexOf('family-card')).toBeLessThan(json.indexOf('digest-d3'));
  });

  it('says in words when the parent’s line is not answering', async () => {
    await home('guardianBroken');
    expect(
      await screen.findByText(/^Not answering since \w+day$/),
    ).toBeTruthy();
    expect(screen.getByText('Help Amma fix it')).toBeTruthy();
    expect(screen.queryByText('Protected')).toBeNull();
  });

  it('is absent for a user with no linked parent', async () => {
    await home('healthy');
    await screen.findByText('Answering your calls');
    expect(screen.queryByTestId('family-card')).toBeNull();
  });
});

describe('PutThroughScreen (P-34)', () => {
  const show = async (
    call: React.ComponentProps<typeof PutThroughScreen>['call'],
  ) => {
    const onAnswer = jest.fn();
    const onMessage = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <PutThroughScreen
          call={call}
          onAnswer={onAnswer}
          onMessage={onMessage}
        />
      </ThemeProvider>,
    );
    return {onAnswer, onMessage};
  };

  it('urgent: who and why, with the reason in attention', async () => {
    const {onAnswer, onMessage} = await show({
      id: 'x',
      name: 'Vikram',
      relationship: 'your cousin',
      reason: 'Says it’s urgent — your uncle is in hospital',
      urgent: true,
    });
    expect(screen.getByText('CallSaathi')).toBeTruthy();
    expect(screen.getByText('Vikram')).toBeTruthy();
    expect(screen.getByText('your cousin')).toBeTruthy();
    expect(
      JSON.stringify(screen.getByTestId('put-through-reason').props.style),
    ).toContain(palettes.light.attentionWash);
    await fireEvent.press(screen.getByTestId('put-through-answer'));
    await fireEvent.press(screen.getByTestId('put-through-message'));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onMessage).toHaveBeenCalledTimes(1);
  });

  it('ordinary: the reason sits on a plain surface, and nothing is red', async () => {
    await show({
      id: 'x',
      name: 'Courier',
      reason: 'Delivery at your gate, needs a signature',
    });
    const style = JSON.stringify(
      screen.getByTestId('put-through-reason').props.style,
    );
    expect(style).not.toContain(palettes.light.attentionWash);
    expect(JSON.stringify(screen.toJSON())).not.toContain(
      palettes.light.danger,
    );
    expect(screen.getByText('Message')).toBeTruthy();
  });

  it('connect mode: "is holding for you", no reason card', async () => {
    await show({id: 'x', name: 'Priya Sharma', holding: true});
    expect(screen.getByText('is holding for you')).toBeTruthy();
    expect(screen.queryByTestId('put-through-reason')).toBeNull();
  });
});

describe('IncomingHost', () => {
  it('raises the put-through screen and clears it once answered', async () => {
    const client = createMockClient('putThroughUrgent', 0);
    const answer = jest.spyOn(client, 'answerIncoming');
    await renderScreen(<IncomingHost />, client);
    expect(await screen.findByText('Vikram')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('put-through-message'));
    expect(answer).toHaveBeenCalledWith('pt1', 'message');
    await waitFor(() => expect(screen.queryByTestId('put-through')).toBeNull());
  });

  it('shows nothing when no call is being put through', async () => {
    await renderScreen(<IncomingHost />, createMockClient('healthy', 0));
    await waitFor(() => expect(screen.queryByTestId('put-through')).toBeNull());
  });
});
