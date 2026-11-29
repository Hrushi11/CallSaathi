import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import React from 'react';
import {Share} from 'react-native';
import App from '../src/App';
import {Scenario, createMockClient} from '../src/api/mock';
import {
  DeleteAccountScreen,
  ExportScreen,
} from '../src/screens/settings/DataScreens';
import {
  ForwardingScreen,
  RhythmScreen,
} from '../src/screens/settings/ForwardingScreens';
import {LanguagesScreen} from '../src/screens/settings/LanguagesScreen';
import {PlanScreen} from '../src/screens/settings/PlanScreen';
import {PrivacyScreen} from '../src/screens/settings/PrivacyScreen';
import {palettes} from '../src/theme/tokens';
import {renderScreen} from '../test-utils/render';

const client = (s: Scenario = 'healthy') => createMockClient(s, 0);
const value = (id: string) => screen.getByTestId(id).props.value;

describe('LanguagesScreen (P-54)', () => {
  it('keeps "I speak" and "Callers may speak" as two settings', async () => {
    const c = client();
    const update = jest.spyOn(c, 'updateSettings');
    await renderScreen(<LanguagesScreen onBack={jest.fn()} />, c);
    expect(await screen.findByText('I speak to you in')).toBeTruthy();
    expect(screen.getByText('Callers may speak')).toBeTruthy();
    expect(value('caller-hi')).toBe(true);
    expect(screen.queryByTestId('caller-ta')).toBeNull();
    expect(screen.queryByTestId('caller-bn')).toBeNull();
    await fireEvent(screen.getByTestId('caller-en'), 'valueChange', false);
    expect(update).toHaveBeenCalledWith({
      callerLanguages: ['hi', 'hinglish'],
    });
    expect(update.mock.calls[0][0]).not.toHaveProperty('language');
  });

  it('lets me set the name callers hear', async () => {
    const c = client();
    const update = jest.spyOn(c, 'updateSettings');
    await renderScreen(<LanguagesScreen onBack={jest.fn()} />, c);
    await fireEvent.press(await screen.findByTestId('name-row'));
    await fireEvent.changeText(screen.getByTestId('name-input'), ' Neevesh ');
    await fireEvent.press(screen.getByTestId('name-save'));
    expect(update).toHaveBeenCalledWith({userName: 'Neevesh'});
  });

  it('will not let the last caller language be switched off', async () => {
    const c = client();
    await c.updateSettings({callerLanguages: ['en']});
    const update = jest.spyOn(c, 'updateSettings');
    await renderScreen(<LanguagesScreen onBack={jest.fn()} />, c);
    await fireEvent(
      await screen.findByTestId('caller-en'),
      'valueChange',
      false,
    );
    expect(update).not.toHaveBeenCalled();
    expect(
      screen.getByText('Callers need at least one language.'),
    ).toBeTruthy();
  });

  it('offers voices described in the words callers hear, with a fixed gender', async () => {
    const c = client();
    const update = jest.spyOn(c, 'updateSettings');
    await renderScreen(<LanguagesScreen onBack={jest.fn()} />, c);
    expect(await screen.findByText('Asha — a woman’s voice')).toBeTruthy();
    expect(screen.getByText('Vikram — a man’s voice')).toBeTruthy();
    expect(screen.getByText(/each voice has a fixed gender/)).toBeTruthy();
    expect(screen.queryByText(/clone|custom voice|speed|pitch/i)).toBeNull();
    await fireEvent.press(screen.getByTestId('voice-en-vikram'));
    expect(update).toHaveBeenCalledWith({voiceId: 'en-vikram'});
  });

  it('shows the greeting callers hear, and changes my language from a list', async () => {
    const c = client();
    const update = jest.spyOn(c, 'updateSettings');
    await renderScreen(<LanguagesScreen onBack={jest.fn()} />, c);
    expect(
      await screen.findByText(
        /^“Hello, I’m Rohan’s AI assistant on a recorded line/,
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('language-mine'));
    await fireEvent.press(screen.getByTestId('pick-hi'));
    expect(update).toHaveBeenCalledWith({language: 'hi', voiceId: 'hi-asha'});
  });
});

describe('PrivacyScreen (P-55)', () => {
  const show = async (c = client()) => {
    const onExport = jest.fn();
    const onDeleteAccount = jest.fn();
    await renderScreen(
      <PrivacyScreen
        onBack={jest.fn()}
        onExport={onExport}
        onDeleteAccount={onDeleteAccount}
      />,
      c,
    );
    return {c, onExport, onDeleteAccount};
  };

  it('the line under the chips changes with the choice', async () => {
    await show();
    expect(
      (await screen.findByTestId('audio-consequence')).props.children,
    ).toBe('I’ll delete each recording after 30 days.');
    await fireEvent.press(screen.getByTestId('audio-7'));
    await waitFor(() =>
      expect(screen.getByTestId('audio-consequence').props.children).toBe(
        'I’ll delete each recording after 7 days.',
      ),
    );
    expect(screen.queryByText(/recommended/i)).toBeNull();
  });

  it('says what is lost before it stops keeping recordings', async () => {
    const {c} = await show();
    const update = jest.spyOn(c, 'updateSettings');
    await fireEvent.press(await screen.findByTestId('audio-0'));
    expect(update).not.toHaveBeenCalled();
    expect(screen.getByText('Stop keeping recordings?')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('zero-confirm'));
    expect(update).toHaveBeenCalledWith({audioRetention: 0});
    await waitFor(() =>
      expect(screen.getByTestId('audio-consequence').props.children).toMatch(
        /You won’t be able to hear what anyone said\.$/,
      ),
    );
  });

  it('has the four consent choices with product improvement off', async () => {
    const {c} = await show();
    const update = jest.spyOn(c, 'updateSettings');
    expect(
      await screen.findByText('Use my calls to improve CallSaathi'),
    ).toBeTruthy();
    expect(value('choice-improve')).toBe(false);
    expect(value('choice-contacts')).toBe(true);
    await fireEvent(
      screen.getByTestId('choice-contacts'),
      'valueChange',
      false,
    );
    expect(update).toHaveBeenCalledWith({
      choices: {
        contacts: false,
        calendar: false,
        family: false,
        improve: false,
      },
    });
  });

  it('states that every access is logged, and how to reach us', async () => {
    await show();
    expect(
      await screen.findByText(/Every time someone does, it’s logged\./),
    ).toBeTruthy();
    expect(screen.getByText('We reply within 7 days.')).toBeTruthy();
  });

  it('leads to export and to account deletion; deleting recordings asks first', async () => {
    const {c, onExport, onDeleteAccount} = await show();
    const del = jest.spyOn(c, 'deleteRecordings');
    await fireEvent.press(await screen.findByTestId('privacy-export'));
    await fireEvent.press(screen.getByTestId('privacy-delete-account'));
    expect(onExport).toHaveBeenCalledTimes(1);
    expect(onDeleteAccount).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('privacy-delete-recordings'));
    expect(del).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('delete-recordings-confirm'));
    expect(del).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('All recordings deleted')).toBeTruthy();
  });
});

describe('ForwardingScreen (P-56)', () => {
  it('healthy: status, three conditions done, operator, number, and a test', async () => {
    await renderScreen(<ForwardingScreen onBack={jest.fn()} />, client());
    expect(await screen.findByText('Answering your calls')).toBeTruthy();
    expect(screen.getByText('Checked 20 minutes ago')).toBeTruthy();
    expect(screen.getAllByText('done')).toHaveLength(3);
    expect(screen.getByText('Jio')).toBeTruthy();
    expect(screen.getByText('+91 20485 65367')).toBeTruthy();
    expect(screen.queryByTestId('forwarding-repair')).toBeNull();
    await fireEvent.press(screen.getByTestId('forwarding-test'));
    expect(await screen.findByText('Forwarding is working')).toBeTruthy();
  });

  it('broken: names the failed condition and repairs only that one', async () => {
    const c = client('brokenForwarding');
    const activate = jest.spyOn(c.onboarding, 'activateForwarding');
    await renderScreen(<ForwardingScreen onBack={jest.fn()} />, c);
    expect(await screen.findByText('Not answering — tap to fix')).toBeTruthy();
    expect(screen.getByText('failed')).toBeTruthy();
    expect(
      JSON.stringify(screen.getByTestId('forwarding-status').props.style),
    ).toContain(palettes.light.attentionWash);
    await fireEvent.press(screen.getByTestId('forwarding-repair'));
    await waitFor(() => expect(screen.getAllByText('done')).toHaveLength(3));
    expect(activate.mock.calls.map(call => call[0])).toEqual(['no_answer']);
    expect(screen.queryByTestId('forwarding-repair')).toBeNull();
  });
});

describe('RhythmScreen (P-56)', () => {
  it('shows the rhythm in words, with the two switches at their defaults', async () => {
    await renderScreen(<RhythmScreen onBack={jest.fn()} />, client());
    expect(
      await screen.findByText('Every two hours, 8 am to 10 pm'),
    ).toBeTruthy();
    expect(value('rhythm-autoplay')).toBe(false);
    expect(value('rhythm-hold')).toBe(true);
  });

  it('lists the six things that always interrupt, none of them switchable', async () => {
    await renderScreen(<RhythmScreen onBack={jest.fn()} />, client());
    expect(await screen.findByText('A scam alert')).toBeTruthy();
    expect(screen.getByText('A delivery at the door')).toBeTruthy();
    expect(
      screen.getByText('Scam alerts and urgent messages always reach you.'),
    ).toBeTruthy();
    expect(screen.queryByText(/mute|per-category/i)).toBeNull();
  });

  it('changes the rhythm from presets', async () => {
    const c = client();
    const update = jest.spyOn(c, 'updateSettings');
    await renderScreen(<RhythmScreen onBack={jest.fn()} />, c);
    await fireEvent.press(await screen.findByTestId('rhythm-current'));
    expect(screen.getByText('Tell me in your own words')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('rhythm-lunch_and_six'));
    expect(update).toHaveBeenCalledWith({
      rhythm: {preset: 'lunch_and_six', autoPlay: false, holdInMeetings: true},
    });
  });
});

describe('PlanScreen (P-57)', () => {
  it('shows the price, renewal, payment and who is paid for', async () => {
    await renderScreen(<PlanScreen onBack={jest.fn()} />, client());
    expect(await screen.findByText('₹299 a month')).toBeTruthy();
    expect(screen.getByText(/^Renews on \d+ \w+$/)).toBeTruthy();
    expect(screen.getByText('Paid with UPI ••••@okaxis')).toBeTruthy();
    expect(screen.getByText('Amma — ₹299')).toBeTruthy();
    expect(screen.queryByText(/most popular|discount/i)).toBeNull();
  });

  it('pauses for a chosen time, keeping the rules, and resumes', async () => {
    const c = client();
    await renderScreen(<PlanScreen onBack={jest.fn()} />, c);
    await fireEvent.press(await screen.findByTestId('plan-pause'));
    expect(
      screen.getByText(
        'I’ll turn forwarding off, and test it again when you come back.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByTestId('pause-start').props.accessibilityState.disabled,
    ).toBe(true);
    await fireEvent.press(screen.getByTestId('pause-7'));
    await fireEvent.press(screen.getByTestId('pause-start'));
    expect(await screen.findByText(/^Paused until \d+ \w+$/)).toBeTruthy();
    expect((await c.getRules()).length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByTestId('plan-resume'));
    await waitFor(() => expect(screen.queryByTestId('plan-paused')).toBeNull());
  });
});

describe('ExportScreen (P-58)', () => {
  it('prepares the data, then offers the file', async () => {
    let finish: () => void = () => {};
    const c = {
      ...client(),
      prepareExport: () => new Promise<void>(resolve => (finish = resolve)),
    };
    await renderScreen(<ExportScreen onBack={jest.fn()} />, c);
    expect(screen.getByText(/Your rules, your call history/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('export-prepare'));
    expect(screen.getByText('This can take a few minutes')).toBeTruthy();
    finish();
    expect(await screen.findByTestId('export-save')).toBeTruthy();
  });

  it('on real data, "Save the file" hands the export to the share sheet', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({action: 'sharedAction', activityType: undefined});
    const c = {
      ...client(),
      prepareExport: async () => {},
      exportFile: () => '{"calls":[]}',
    };
    await renderScreen(<ExportScreen onBack={jest.fn()} />, c);
    await fireEvent.press(screen.getByTestId('export-prepare'));
    await fireEvent.press(await screen.findByTestId('export-save'));
    expect(share).toHaveBeenCalledWith({
      title: 'CallSaathi export',
      message: '{"calls":[]}',
    });
  });
});

describe('DeleteAccountScreen (P-58)', () => {
  it('lists the consequences and needs DELETE typed, not a checkbox', async () => {
    const c = client();
    const del = jest.spyOn(c, 'deleteAccount');
    const onBack = jest.fn();
    await renderScreen(
      <DeleteAccountScreen
        onBack={onBack}
        parentName="Amma"
        onDeleted={jest.fn()}
      />,
      c,
    );
    expect(
      screen.getByText(
        'Your recordings, transcripts and summaries are deleted',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText('Amma’s link to you ends, and they’ll be told'),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Scam evidence under an open report is kept until the report closes',
      ),
    ).toBeTruthy();
    const disabled = () =>
      screen.getByTestId('delete-confirm').props.accessibilityState.disabled;
    expect(disabled()).toBe(true);
    await fireEvent.changeText(screen.getByTestId('delete-input'), 'delete');
    expect(disabled()).toBe(true);
    await fireEvent.changeText(screen.getByTestId('delete-input'), 'DELETE');
    expect(disabled()).toBe(false);
    expect(del).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('delete-keep'));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/sorry to see you go|discount/i)).toBeNull();
  });

  it('omits the family line when no parent is linked', async () => {
    await renderScreen(
      <DeleteAccountScreen onBack={jest.fn()} onDeleted={jest.fn()} />,
      client(),
    );
    expect(screen.queryByText(/link to you ends/)).toBeNull();
  });

  it('deletes, then turns all three forwarding conditions off', async () => {
    const c = client();
    const del = jest.spyOn(c, 'deleteAccount');
    const off = jest.spyOn(c, 'deactivateForwarding');
    const onDeleted = jest.fn();
    await renderScreen(
      <DeleteAccountScreen onBack={jest.fn()} onDeleted={onDeleted} />,
      c,
    );
    await fireEvent.changeText(screen.getByTestId('delete-input'), 'DELETE');
    await fireEvent.press(screen.getByTestId('delete-confirm'));
    expect(await screen.findByText('Turning call forwarding off')).toBeTruthy();
    expect(await screen.findByTestId('delete-close')).toBeTruthy();
    expect(del).toHaveBeenCalledTimes(1);
    expect(off.mock.calls.map(call => call[0])).toEqual([
      'busy',
      'no_answer',
      'unreachable',
    ]);
    expect(screen.getAllByText('off')).toHaveLength(3);
    await fireEvent.press(screen.getByTestId('delete-close'));
    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it('does not claim forwarding is off when the app could not switch it off', async () => {
    const c = {...client(), deactivateForwarding: async () => false};
    await renderScreen(
      <DeleteAccountScreen onBack={jest.fn()} onDeleted={jest.fn()} />,
      c,
    );
    await fireEvent.changeText(screen.getByTestId('delete-input'), 'DELETE');
    await fireEvent.press(screen.getByTestId('delete-confirm'));
    expect(await screen.findByTestId('forwarding-off-manual')).toBeTruthy();
    expect(screen.queryByText('off')).toBeNull();
    expect(screen.getAllByText('dial the code')).toHaveLength(3);
    expect(screen.getByText(/dial ##002# and press call/)).toBeTruthy();
    expect(screen.queryByText(/Your phone rings normally again/)).toBeNull();
    await fireEvent.press(screen.getByTestId('off-copy'));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('##002#');
    expect(await screen.findByText('Copied')).toBeTruthy();
  });
});

describe('Home leads to the repair screens', () => {
  it('"Turn it back on" opens Forwarding inside the You tab', async () => {
    await render(<App client={createMockClient('brokenForwarding', 0)} />);
    await fireEvent.press(await screen.findByText('Turn it back on'));
    expect(await screen.findByTestId('forwarding-screen')).toBeTruthy();
  });

  it('"Renew" opens Your plan', async () => {
    await render(<App client={createMockClient('paymentLapsed', 0)} />);
    await fireEvent.press(await screen.findByText('Renew'));
    expect(await screen.findByText('₹299 a month')).toBeTruthy();
  });
});
