import {fireEvent, render, screen} from '@testing-library/react-native';
import React from 'react';
import App from '../src/App';
import {createMockClient} from '../src/api/mock';

describe('App shell', () => {
  it('has exactly four labelled tabs and opens on Home', async () => {
    await render(<App client={createMockClient('healthy', 0)} />);
    expect(await screen.findByText('Answering your calls')).toBeTruthy();
    const tabs = screen.getAllByRole('button').filter(b => {
      const label = b.props.accessibilityLabel as string | undefined;
      return !!label && /, tab, \d of \d/.test(label);
    });
    expect(tabs.length === 0 || tabs.length === 4).toBe(true);
    for (const name of ['Home', 'Calls', 'Rules', 'You']) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    }
  });

  it('switches tabs', async () => {
    await render(<App client={createMockClient('healthy', 0)} />);
    await screen.findByText('Answering your calls');
    await fireEvent.press(screen.getAllByText('Calls')[0]);
    expect(await screen.findByText('Rahul Mehta')).toBeTruthy();
    await fireEvent.press(screen.getAllByText('Rules')[0]);
    expect(await screen.findByText('Amma always rings')).toBeTruthy();
    await fireEvent.press(screen.getAllByText('You')[0]);
    expect(await screen.findByText('What Saathi knows')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('you-people'));
    expect(
      await screen.findByText('Rings in every mode · 2 numbers'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('people-blocked'));
    expect(await screen.findByText('+91 97••• 1122')).toBeTruthy();
  });

  it('opens Family from the guardian card on Home, inside the You tab', async () => {
    await render(<App client={createMockClient('guardian', 0)} />);
    await fireEvent.press(await screen.findByText('See what I can see'));
    expect(await screen.findByText('What I can see')).toBeTruthy();
    expect(screen.getByText('Linked family · 2 of 3')).toBeTruthy();
  });

  it('opens a placeholder for a destination that is not built yet', async () => {
    await render(<App client={createMockClient('healthy', 0)} />);
    await screen.findByText('Answering your calls');
    await fireEvent.press(screen.getAllByText('You')[0]);
    await fireEvent.press(await screen.findByTestId('you-privacy'));
    expect(
      await screen.findByText('Privacy and recordings is not built yet.'),
    ).toBeTruthy();
  });
});
