import React from 'react';
import {Text as RNText, TextProps, TextStyle} from 'react-native';
import {Weight, extraLeading, fontFamily, scriptOf} from '../lib/script';
import {useTheme} from '../theme/ThemeProvider';
import {Palette, TypeVariant, maxFontScale} from '../theme/tokens';

type Props = TextProps & {
  variant?: TypeVariant;
  color?: keyof Palette;
  align?: TextStyle['textAlign'];
  /** Overrides the variant's weight. Use this, never `style.fontWeight`. */
  weight?: Weight;
  /** Tabular figures for times, durations and logs. */
  tabular?: boolean;
};

function plainText(children: React.ReactNode): string {
  if (typeof children === 'string') {
    return children;
  }
  if (Array.isArray(children)) {
    return children.filter(c => typeof c === 'string').join('');
  }
  return '';
}

/**
 * All text goes through here: it picks the type style, the font family for
 * the script being shown, and the extra leading Indian scripts need.
 */
export function Text({
  variant = 'body',
  color = 'ink',
  align,
  weight,
  tabular,
  style,
  children,
  ...rest
}: Props) {
  const theme = useTheme();
  const type = theme.type[variant];
  const script = scriptOf(plainText(children));
  return (
    <RNText
      maxFontSizeMultiplier={maxFontScale}
      {...rest}
      style={[
        {
          fontSize: type.fontSize,
          lineHeight: type.lineHeight + extraLeading(script),
          fontFamily: fontFamily(script, weight ?? type.fontWeight),
          color: theme.colors[color],
          textAlign: align,
        },
        tabular ? {fontVariant: ['tabular-nums']} : null,
        style,
      ]}>
      {children}
    </RNText>
  );
}
