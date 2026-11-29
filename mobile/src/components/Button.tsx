import React from 'react';
import {Pressable, StyleSheet} from 'react-native';
import {useTheme} from '../theme/ThemeProvider';
import {Text} from './Text';

type Props = {
  label: string;
  onPress: () => void;
  /** primary: accent fill. outline: hairline border. text: no chrome. */
  kind?: 'primary' | 'outline' | 'text';
  /** Text buttons only: accent (default) or muted. */
  tone?: 'accent' | 'inkMuted';
  /** small: 48dp, for two buttons side by side. Give each `flex: 1`. */
  size?: 'large' | 'small';
  /** danger: a destructive primary action. */
  danger?: boolean;
  disabled?: boolean;
  testID?: string;
};

/** Primary and outline buttons are full width; text buttons hug their label. */
export function Button({
  label,
  onPress,
  kind = 'primary',
  tone = 'accent',
  size = 'large',
  danger,
  disabled,
  testID,
}: Props) {
  const {colors, metrics} = useTheme();
  const isText = kind === 'text';
  const bg =
    kind === 'primary'
      ? disabled
        ? colors.surfaceSunken
        : danger
          ? colors.danger
          : colors.accent
      : 'transparent';
  const fg =
    kind === 'primary'
      ? disabled
        ? 'inkFaint'
        : 'accentInk'
      : isText
        ? disabled
          ? 'inkFaint'
          : tone
        : 'ink';
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{disabled: !!disabled}}
      disabled={disabled}
      onPress={onPress}
      style={({pressed}) => [
        styles.base,
        {
          minHeight:
            isText || size === 'small'
              ? metrics.touchTarget
              : metrics.buttonHeight,
          borderRadius: metrics.radiusControl,
          backgroundColor: bg,
          opacity: pressed ? 0.85 : 1,
        },
        isText ? styles.text : styles.block,
        kind === 'outline'
          ? {borderWidth: 1, borderColor: colors.hairline}
          : null,
      ]}>
      <Text
        variant={isText || size === 'small' ? 'body' : 'bodyLarge'}
        weight={isText ? '500' : '600'}
        color={fg}
        align="center">
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {alignItems: 'center', justifyContent: 'center'},
  block: {alignSelf: 'stretch', paddingHorizontal: 16, paddingVertical: 8},
  text: {alignSelf: 'center', paddingHorizontal: 12},
});
