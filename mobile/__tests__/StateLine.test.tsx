import {fireEvent, render, screen} from '@testing-library/react-native';
import React from 'react';
import {StateLine} from '../src/components/StateLine';
import {ThemeProvider} from '../src/theme/ThemeProvider';
import {palettes} from '../src/theme/tokens';

const wrap = (ui: React.ReactElement) =>
  render(<ThemeProvider scheme="light">{ui}</ThemeProvider>);

describe('StateLine', () => {
  it('is quiet and not tappable when ok', () => {
    wrap(<StateLine kind="ok" text="Answering your calls" />);
    expect(screen.getByText('Answering your calls')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is a tappable attention bar when broken', () => {
    const onPress = jest.fn();
    wrap(
      <StateLine
        kind="attention"
        text="Not answering — tap to fix"
        onPress={onPress}
      />,
    );
    fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('announces changes as a live region', () => {
    wrap(<StateLine kind="ok" text="Answering your calls" />);
    expect(screen.getByTestId('state-line').props.accessibilityLiveRegion).toBe(
      'polite',
    );
  });

  it('uses the attention wash, never danger, when broken', () => {
    wrap(<StateLine kind="attention" text="Saathi is having trouble" />);
    const json = JSON.stringify(screen.toJSON());
    expect(json).toContain(palettes.light.attentionWash);
    expect(json).not.toContain(palettes.light.danger);
  });
});
