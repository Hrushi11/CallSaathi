import {fireEvent, screen, waitFor} from '@testing-library/react-native';
import React from 'react';
import {Linking} from 'react-native';
import {Scenario, createMockClient} from '../src/api/mock';
import {demoAlert} from '../src/api/mockFamily';
import {FamilyRulesScreen} from '../src/screens/family/FamilyRulesScreen';
import {FamilyScreen} from '../src/screens/family/FamilyScreen';
import {
  GuardianAlert,
  GuardianAlertHost,
} from '../src/screens/family/GuardianAlert';
import {palettes} from '../src/theme/tokens';
import {renderScreen} from '../test-utils/render';

const client = (s: Scenario) => createMockClient(s, 0);
const show = async (s: Scenario, c = client(s)) => {
  const onOpenRules = jest.fn();
  await renderScreen(
    <FamilyScreen onBack={jest.fn()} onOpenRules={onOpenRules} />,
    c,
  );
  return {c, onOpenRules};
};

beforeEach(() => jest.clearAllMocks());

describe('Family: empty and invite (P-40)', () => {
  it('says what you will and will not see before anything is set up', async () => {
    await show('healthy');
    expect(await screen.findByText('Protect a parent')).toBeTruthy();
    expect(screen.getByText('Scam alerts, straight away')).toBeTruthy();
    expect(screen.getByText('Who called them')).toBeTruthy();
    expect(screen.getByText('What anyone said')).toBeTruthy();
    expect(
      screen.getByText(
        'They’ll be asked for their permission in their own voice.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/without telling/i)).toBeNull();
  });

  it('texts the parent a link, then waits for their permission', async () => {
    const {c} = await show('healthy');
    const invite = jest.spyOn(c, 'inviteParent');
    await fireEvent.press(await screen.findByTestId('family-setup'));
    expect(
      screen.getByTestId('invite-send').props.accessibilityState.disabled,
    ).toBe(true);
    await fireEvent.changeText(screen.getByTestId('invite-name'), 'Amma');
    await fireEvent.changeText(
      screen.getByTestId('invite-number'),
      '9876500011',
    );
    await fireEvent.press(screen.getByTestId('invite-send'));
    expect(invite).toHaveBeenCalledWith('Amma', '+919876500011');
    expect(await screen.findByText('I’ve texted Amma a link')).toBeTruthy();
    expect(screen.getByText(/ask their permission/)).toBeTruthy();
    expect(screen.getByText('Send the link again')).toBeTruthy();
  });
});

describe('Family: setup mirror (P-41)', () => {
  it('shows which step the parent is on, and no call content', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show('familySetup');
    expect(await screen.findByText('Amma is setting up')).toBeTruthy();
    expect(screen.getByText('Chose a language — Hindi')).toBeTruthy();
    expect(screen.getByText('Gave permission')).toBeTruthy();
    expect(screen.getByText('Turning on call forwarding')).toBeTruthy();
    expect(
      screen.getByText('On Jio. This is the step people get stuck on.'),
    ).toBeTruthy();
    expect(screen.queryByText(/No progress/)).toBeNull();
    await fireEvent.press(screen.getByText('Call Amma and help'));
    expect(open).toHaveBeenCalledWith('tel:+919876500011');
  });

  it('flags a stalled step in attention', async () => {
    await show('familyStalled');
    expect(await screen.findByText('No progress for 20 minutes.')).toBeTruthy();
    expect(
      JSON.stringify(screen.getByTestId('mirror-forwarding').props.style),
    ).toContain(palettes.light.attention);
  });
});

describe('Family: dashboard (P-42, P-44)', () => {
  it('shows counts and flags, and lists what cannot be seen at equal weight', async () => {
    await show('guardian');
    expect(await screen.findByText('This week')).toBeTruthy();
    expect(screen.getByText('14 calls screened')).toBeTruthy();
    expect(screen.getByText('3 suspicious calls not connected')).toBeTruthy();
    for (const line of [
      'Scam alerts, straight away',
      'Daily counts of calls screened',
      'Who called Amma',
      'What anyone said',
      'Amma’s recordings or transcripts',
      'Where Amma is',
    ]) {
      expect(screen.getByText(line)).toBeTruthy();
    }
    expect(
      screen.getByText(/^Amma allowed this on \d+ \w+\. They can end it/),
    ).toBeTruthy();
    expect(screen.getByText('Linked family · 2 of 3')).toBeTruthy();
    expect(screen.getAllByText(/^added by Amma · /)).toHaveLength(2);
  });

  it('daily summary: counts and a claim, never who called', async () => {
    await show('guardian');
    expect(await screen.findByTestId('daily-card')).toBeTruthy();
    expect(screen.getByText('Put through to Amma')).toBeTruthy();
    expect(screen.getByText('Sales calls declined')).toBeTruthy();
    expect(
      screen.getByText('Someone said they were from the bank.'),
    ).toBeTruthy();
    const json = JSON.stringify(screen.toJSON());
    expect(json).not.toMatch(/Rahul|Priya|\+91 9/);
  });

  it('opens the scam alert from the week’s scam line', async () => {
    await show('guardian');
    await fireEvent.press(await screen.findByTestId('week-scam'));
    expect(screen.getByTestId('guardian-alert')).toBeTruthy();
  });

  it('opens the parent’s rules for remote editing', async () => {
    const {onOpenRules} = await show('guardian');
    await fireEvent.press(await screen.findByTestId('family-contacts'));
    expect(onOpenRules).toHaveBeenCalledWith('Amma');
  });
});

describe('GuardianAlert (P-43)', () => {
  it('states the claim and the ask, and that the parent is safe', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const onClose = jest.fn();
    await renderScreen(
      <GuardianAlert alert={demoAlert()} onClose={onClose} />,
      client('guardian'),
    );
    expect(screen.getByText('Scam call stopped')).toBeTruthy();
    expect(
      screen.getByText(/they were from the police and asked for money/),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Amma was not connected and has been told there is nothing to do.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/block/i)).toBeNull();
    await fireEvent.press(screen.getByTestId('alert-call'));
    expect(open).toHaveBeenCalledWith('tel:+919876500011');
    await fireEvent.press(screen.getByTestId('alert-said'));
    expect(screen.getByText('To be a police officer')).toBeTruthy();
    expect(screen.getByText('A money transfer to avoid arrest')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('alert-report'));
    expect(open).toHaveBeenLastCalledWith('https://sancharsaathi.gov.in');
  });

  it('puts "Call Amma" first in the order of actions', async () => {
    await renderScreen(
      <GuardianAlert alert={demoAlert()} onClose={jest.fn()} />,
      client('guardian'),
    );
    const json = JSON.stringify(screen.toJSON());
    expect(json.indexOf('alert-call')).toBeLessThan(json.indexOf('alert-hear'));
    expect(json.indexOf('alert-hear')).toBeLessThan(
      json.indexOf('alert-report'),
    );
  });

  it('the host raises an unseen alert and clears it when closed', async () => {
    const c = client('guardianAlert');
    const dismiss = jest.spyOn(c, 'dismissFamilyAlert');
    await renderScreen(<GuardianAlertHost />, c);
    expect(await screen.findByTestId('guardian-alert')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('alert-close'));
    expect(dismiss).toHaveBeenCalledWith('al1');
    await waitFor(() =>
      expect(screen.queryByTestId('guardian-alert')).toBeNull(),
    );
  });

  it('the host shows nothing when there is no alert', async () => {
    await renderScreen(<GuardianAlertHost />, client('guardian'));
    await waitFor(() =>
      expect(screen.queryByTestId('guardian-alert')).toBeNull(),
    );
  });
});

describe('Remote edit and ended (P-45)', () => {
  it('says the parent will be told, and tells them on every change', async () => {
    const c = client('guardian');
    const set = jest.spyOn(c, 'setFamilyRuleActive');
    await renderScreen(<FamilyRulesScreen name="Amma" onBack={jest.fn()} />, c);
    expect(
      await screen.findByText(
        'Amma will be told about any change you make here.',
      ),
    ).toBeTruthy();
    await fireEvent(
      screen.getByTestId('rule-switch-fr2'),
      'valueChange',
      false,
    );
    expect(set).toHaveBeenCalledWith('fr2', false);
    expect(
      await screen.findByText(
        'I’ve told Amma: “Rohan paused “Dr Mehta always rings”.”',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByText('Undo'));
    expect(set).toHaveBeenLastCalledWith('fr2', true);
  });

  it('ended: says so plainly, with no way to ask again', async () => {
    await show('familyEnded');
    expect(
      await screen.findByText(/^Amma ended this on \d+ \w+$/),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Amma is still protected. I no longer send you their alerts.',
      ),
    ).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(1);
    expect(screen.queryByText(/again|invite|ask/i)).toEqual(
      screen.queryByText(
        'If they want to, they can link you again from their own phone.',
      ),
    );
  });
});
