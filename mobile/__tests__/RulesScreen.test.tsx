import {fireEvent, screen, waitFor} from '@testing-library/react-native';
import React from 'react';
import {Scenario, createMockClient} from '../src/api/mock';
import {ApiClient} from '../src/api/types';
import {RulesScreen} from '../src/screens/rules/RulesScreen';
import {palettes} from '../src/theme/tokens';
import {renderScreen} from '../test-utils/render';

async function show(scenario: Scenario, client?: ApiClient) {
  const onTellMe = jest.fn();
  const c = client ?? createMockClient(scenario, 0);
  await renderScreen(<RulesScreen onTellMe={onTellMe} />, c);
  return {onTellMe, client: c};
}

describe('RulesScreen', () => {
  it('lists rules by section with source lines (P-26)', async () => {
    await show('healthy');
    expect(await screen.findByText('Your hours')).toBeTruthy();
    for (const header of [
      'Who gets through',
      'What I decline',
      'What I say to people',
      'Who can book you',
    ]) {
      expect(screen.getByText(header)).toBeTruthy();
    }
    expect(screen.getByText('I’m at work 9 am to 5 pm')).toBeTruthy();
    expect(screen.getByText('Amma always rings')).toBeTruthy();
    expect(screen.getByText('The plumber, today only')).toBeTruthy();
    expect(screen.getByText('said at 9:04 am')).toBeTruthy();
    expect(screen.getAllByText('Expires at midnight').length).toBe(3);
    expect(screen.getByText(/^Closes \d+ \w+ · 3 days left$/)).toBeTruthy();
    expect(screen.getAllByText(/weekdays$/).length).toBe(1);
  });

  it('has no add button: rules are created by voice only', async () => {
    await show('healthy');
    await screen.findByText('Your hours');
    expect(screen.queryByText(/add/i)).toBeNull();
    expect(screen.queryByTestId('tell-me')).toBeNull();
  });

  it('draws paused, overridden and needs-permission cards', async () => {
    await show('healthy');
    expect(await screen.findByText('Paused')).toBeTruthy();
    expect(
      JSON.stringify(screen.getByTestId('rule-ru8').props.style),
    ).toContain('"opacity":0.6');
    expect(
      screen.getByText('A more specific rule applies to Sneha'),
    ).toBeTruthy();
    expect(screen.getByText('Paused — needs calendar permission')).toBeTruthy();
    expect(screen.getByText('Grant')).toBeTruthy();
    expect(
      JSON.stringify(screen.getByTestId('rule-ru6').props.style),
    ).toContain(palettes.light.attention);
  });

  it('switching a rule off pauses it and never deletes it', async () => {
    const client = createMockClient('healthy', 0);
    const set = jest.spyOn(client, 'setRuleActive');
    const del = jest.spyOn(client, 'deleteRule');
    await show('healthy', client);
    await screen.findByText('Amma always rings');
    await fireEvent(
      screen.getByTestId('rule-switch-ru2'),
      'valueChange',
      false,
    );
    expect(set).toHaveBeenCalledWith('ru2', false);
    expect(del).not.toHaveBeenCalled();
    expect(screen.getByText('Amma always rings')).toBeTruthy();
    expect(screen.getAllByText('Paused')).toHaveLength(2);
  });

  it('deletes on long-press after a confirmation, with Undo', async () => {
    const client = createMockClient('healthy', 0);
    const del = jest.spyOn(client, 'deleteRule');
    await show('healthy', client);
    await screen.findByText('Amma always rings');
    await fireEvent(screen.getByTestId('rule-ru2'), 'longPress');
    expect(screen.getByText('Delete this rule?')).toBeTruthy();
    expect(del).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('rule-delete-confirm'));
    expect(del).toHaveBeenCalledWith('ru2');
    expect(await screen.findByText('Rule deleted')).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByText('Amma always rings')).toBeNull(),
    );
    await fireEvent.press(screen.getByText('Undo'));
    expect(await screen.findByText('Amma always rings')).toBeTruthy();
  });

  it('keeps expired rules in a collapsed section', async () => {
    await show('healthy');
    const toggle = await screen.findByText('Expired (2)');
    expect(screen.queryByText('Tell clients “Back on Monday”')).toBeNull();
    await fireEvent.press(toggle);
    expect(screen.getByText('Tell clients “Back on Monday”')).toBeTruthy();
    expect(screen.queryByTestId('rule-switch-rx0')).toBeNull();
  });

  it('empty: an example to say and a "Tell me" button (P-27)', async () => {
    const {onTellMe} = await show('firstRun');
    expect(
      await screen.findByText('You haven’t told me anything yet.'),
    ).toBeTruthy();
    expect(
      screen.getByText(
        '“I’m at work 9 to 5. Always put Amma through. No loan calls.”',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tell-me'));
    expect(onTellMe).toHaveBeenCalledTimes(1);
  });

  it('load error: plain cause and a retry', async () => {
    await show('loadError');
    expect(await screen.findByTestId('rules-error')).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });
});
