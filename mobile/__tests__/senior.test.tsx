import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';
import {Linking} from 'react-native';
import App from '../src/App';
import {Scenario, createMockClient} from '../src/api/mock';
import {ApiProvider} from '../src/api/ApiProvider';
import {AudioProvider} from '../src/components/AudioProvider';
import {UndoProvider} from '../src/components/UndoBar';
import {MAX_QUIET_HOURS} from '../src/lib/quiet';
import {SeniorApp} from '../src/screens/senior/SeniorApp';
import {
  clockWords,
  nameList,
  seniorQuietChoices,
} from '../src/screens/senior/seniorTime';
import {ThemeProvider} from '../src/theme/ThemeProvider';
import {palettes, typeScales} from '../src/theme/tokens';

const show = async (scenario: Scenario, c = createMockClient(scenario, 0)) => {
  await render(
    <ThemeProvider scheme="light" scale="senior">
      <ApiProvider client={c}>
        <AudioProvider>
          <UndoProvider>
            <SeniorApp />
          </UndoProvider>
        </AudioProvider>
      </ApiProvider>
    </ThemeProvider>,
  );
  return c;
};
const json = () => JSON.stringify(screen.toJSON());
const noRed = () => {
  expect(json()).not.toContain(palettes.light.danger);
  expect(json()).not.toContain(palettes.light.dangerWash);
};

beforeEach(() => jest.clearAllMocks());

describe('senior time helpers', () => {
  it('says times in words on the hour', () => {
    expect(clockWords(new Date(2026, 2, 10, 17, 0).toISOString())).toBe(
      '5 o’clock',
    );
    expect(clockWords(new Date(2026, 2, 10, 0, 0).toISOString())).toBe(
      '12 o’clock',
    );
    expect(clockWords(new Date(2026, 2, 10, 17, 30).toISOString())).toBe(
      '5:30 pm',
    );
  });

  it('never offers a quiet period longer than 12 hours (DND-8)', () => {
    for (const hour of [9, 15, 17, 19, 23]) {
      const now = new Date(2026, 2, 10, hour, 0);
      for (const c of seniorQuietChoices(now)) {
        const hours = (c.until.getTime() - now.getTime()) / 3600000;
        expect(hours).toBeGreaterThan(0);
        expect(hours).toBeLessThanOrEqual(MAX_QUIET_HOURS);
      }
    }
  });

  it('drops "until this evening" once evening has come', () => {
    const keys = (h: number) =>
      seniorQuietChoices(new Date(2026, 2, 10, h, 0)).map(c => c.key);
    expect(keys(10)).toEqual(['hour', 'evening', 'morning']);
    expect(keys(19)).toEqual(['hour', 'morning']);
  });

  it('joins names in words', () => {
    expect(nameList(['Rohan', 'Dr Mehta'])).toBe('Rohan and Dr Mehta');
    expect(nameList(['Rohan'])).toBe('Rohan');
  });
});

describe('Senior home (P-47)', () => {
  it('is three buttons and a state line, and nothing else', async () => {
    await show('senior');
    expect(await screen.findByText('Saathi is answering')).toBeTruthy();
    expect(
      screen.getAllByRole('button').map(b => b.props.accessibilityLabel),
    ).toEqual(['Who called?', 'Don’t disturb', 'Call family']);
    expect(screen.queryByTestId('mic-button')).toBeNull();
    noRed();
  });

  it('uses the senior type scale', async () => {
    await show('senior');
    await screen.findByText('Saathi is answering');
    expect(json()).toContain(
      `"fontSize":${typeScales.senior.headline.fontSize}`,
    );
    expect(json()).not.toContain(
      `"fontSize":${typeScales.default.caption.fontSize},`,
    );
  });

  it('broken: says so and adds one "Fix this" button above the three', async () => {
    await show('seniorBroken');
    expect(await screen.findByText('Saathi is not answering')).toBeTruthy();
    expect(
      screen.getAllByRole('button').map(b => b.props.accessibilityLabel),
    ).toEqual(['Fix this', 'Who called?', 'Don’t disturb', 'Call family']);
  });
});

describe('Senior: who called (P-48)', () => {
  it('lists calls with the time in words and a play button each', async () => {
    await show('senior');
    await fireEvent.press(await screen.findByTestId('senior-who'));
    expect(screen.getByText('Who called')).toBeTruthy();
    expect(screen.getByText('This morning')).toBeTruthy();
    expect(screen.getByText('Dr Mehta’s clinic')).toBeTruthy();
    expect(screen.getByText('Your appointment is Tuesday at 11')).toBeTruthy();
    expect(screen.getByTestId('senior-play-sc1')).toBeTruthy();
    expect(screen.getByText('Hear all of them')).toBeTruthy();
  });

  it('a stopped scam is one calm line with no play button', async () => {
    await show('senior');
    await fireEvent.press(await screen.findByTestId('senior-who'));
    expect(
      screen.getByText('A caller pretending to be the police was stopped.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('senior-play-sc3')).toBeNull();
  });

  it('empty: "Nobody called today."', async () => {
    await show('seniorEmpty');
    await fireEvent.press(await screen.findByTestId('senior-who'));
    expect(screen.getByText('Nobody called today.')).toBeTruthy();
  });

  it('back returns to the three buttons', async () => {
    await show('senior');
    await fireEvent.press(await screen.findByTestId('senior-who'));
    await fireEvent.press(screen.getByTestId('senior-back'));
    expect(screen.getByTestId('senior-home')).toBeTruthy();
  });
});

describe('Senior: quiet and call family (P-49)', () => {
  it('says who can still reach her, then goes quiet until a time in words', async () => {
    const c = await show('senior');
    const start = jest.spyOn(c, 'seniorStartQuiet');
    await fireEvent.press(await screen.findByTestId('senior-quiet'));
    expect(
      screen.getByText(
        'Your phone will stay quiet. Rohan and Dr Mehta can still reach you.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('senior-quiet-hour'));
    expect(start).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/^Quiet until /)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('senior-quiet-off'));
    expect(await screen.findByTestId('senior-quiet-hour')).toBeTruthy();
  });

  it('calls a family member directly, with no number shown', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show('senior');
    await fireEvent.press(await screen.findByTestId('senior-family'));
    expect(screen.getByText('Rohan')).toBeTruthy();
    expect(screen.getByText('Sunita')).toBeTruthy();
    expect(json()).not.toMatch(/\+91|98765/);
    await fireEvent.press(screen.getByTestId('senior-family-sf1'));
    expect(open).toHaveBeenCalledWith('tel:+919876512345');
  });
});

describe('Senior scam alert (P-50)', () => {
  it('leads with the resolution, has no red and no decision to make', async () => {
    await show('seniorScam');
    expect(
      await screen.findByText(
        'A caller pretending to be the police was stopped.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(/You need not do anything\.\s+Rohan has been told\./),
    ).toBeTruthy();
    noRed();
    expect(
      screen.getAllByRole('button').map(b => b.props.accessibilityLabel),
    ).toEqual(['Hear this again', 'Call Rohan']);
    expect(screen.queryByText(/block|report|was this/i)).toBeNull();
  });

  it('calls the guardian in one tap', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show('seniorScam');
    await fireEvent.press(await screen.findByTestId('senior-call-guardian'));
    expect(open).toHaveBeenCalledWith('tel:+919876512345');
    expect(await screen.findByTestId('senior-home')).toBeTruthy();
  });
});

describe('Senior consent (P-46)', () => {
  it('asks one question with two equal buttons, and records the answer', async () => {
    const c = await show('seniorConsent');
    const answer = jest.spyOn(c, 'answerSeniorPrompt');
    expect(
      await screen.findByText(
        'Your son Rohan wants to help protect your phone from scam calls.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText('You can change your mind any time by telling me.'),
    ).toBeTruthy();
    const style = (id: string) =>
      JSON.stringify(screen.getByTestId(id).props.style);
    expect(style('consent-yes')).toContain('"minHeight":96');
    expect(style('consent-no')).toContain('"minHeight":96');
    await fireEvent.press(screen.getByTestId('consent-no'));
    expect(answer).toHaveBeenCalledWith('sp-consent', 'no');
    expect(await screen.findByTestId('senior-home')).toBeTruthy();
  });
});

describe('Senior: announce a caller (P-51)', () => {
  it('offers connect, not now, and a quieter "always" button', async () => {
    const c = await show('seniorAnnounce');
    const answer = jest.spyOn(c, 'answerSeniorPrompt');
    expect(
      await screen.findByText(
        'Someone from Dr Mehta’s clinic is calling about your appointment.',
      ),
    ).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(
      JSON.stringify(screen.getByTestId('announce-always').props.style),
    ).toContain('"minHeight":72');
    expect(json()).not.toMatch(/\+91/);
    await fireEvent.press(screen.getByTestId('announce-always'));
    expect(answer).toHaveBeenCalledWith('sp-announce', 'always');
  });
});

describe('Senior notice card (P-52)', () => {
  it.each([
    [
      'seniorNoticeChange',
      'Rohan added Dr Mehta to your important contacts.',
      'All right',
      'Undo this',
    ],
    [
      'seniorNoticeReminder',
      'Rohan can see when a scam call is stopped.',
      'All right',
      'Stop sharing with Rohan',
    ],
    [
      'seniorNoticeReport',
      'Rohan reported Tuesday’s scam call to the government.',
      'All right',
      null,
    ],
    [
      'seniorNoticeLeft',
      'Rohan’s account has closed.',
      'Not now',
      'Choose someone',
    ],
  ] as const)('%s', async (scenario, title, primary, secondary) => {
    await show(scenario);
    expect(await screen.findByText(title)).toBeTruthy();
    expect(screen.getByText(primary)).toBeTruthy();
    if (secondary) {
      expect(screen.getByText(secondary)).toBeTruthy();
    } else {
      expect(screen.queryByTestId('notice-secondary')).toBeNull();
    }
    expect(screen.getAllByRole('button').length).toBeLessThanOrEqual(2);
  });

  it('records which button was pressed and returns home', async () => {
    const c = await show('seniorNoticeReminder');
    const answer = jest.spyOn(c, 'answerSeniorPrompt');
    await fireEvent.press(await screen.findByTestId('notice-secondary'));
    expect(answer).toHaveBeenCalledWith('sp-n2', 'stop_sharing');
    await waitFor(() => expect(screen.getByTestId('senior-home')).toBeTruthy());
  });
});

describe('App in Senior mode', () => {
  it('shows the three-button app with no tab bar', async () => {
    await render(<App client={createMockClient('senior', 0)} senior />);
    expect(await screen.findByText('Saathi is answering')).toBeTruthy();
    for (const tab of ['Home', 'Calls', 'Rules', 'You']) {
      expect(screen.queryByText(tab)).toBeNull();
    }
  });
});
