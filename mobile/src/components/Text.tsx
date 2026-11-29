import React from 'react';
import {Text as RNText, TextProps, TextStyle} from 'react-native';
import {useTheme} from '../theme/ThemeProvider';
import {Palette, TypeVariant, maxFontScale} from '../theme/tokens';

type Props = TextProps & {
  variant?: TypeVariant;
  color?: keyof Palette;
  align?: TextStyle['textAlign'];
  /** Tabular figures for times, durations and logs. */
  tabular?: boolean;
};

export function Text({
  variant = 'body',
  color = 'ink',
  align,
  tabular,
  style,
  ...rest
}: Props) {
  const theme = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={maxFontScale}
      {...rest}
      style={[
        theme.type[variant],
        {color: theme.colors[color], textAlign: align},
        tabular ? {fontVariant: ['tabular-nums']} : null,
        style,
      ]}
    />
  );
}
