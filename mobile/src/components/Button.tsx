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
  disabled?: boolean;
  testID?: string;
};

/** Primary and outline buttons are full width; text buttons hug their label. */
export function Button({
  label,
  onPress,
  kind = 'primary',
  tone = 'accent',
  disabled,
  testID,
}: Props) {
  const {colors, metrics} = useTheme();
  const isText = kind === 'text';
  const bg =
    kind === 'primary'
      ? disabled
        ? colors.surfaceSunken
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
          minHeight: isText ? metrics.touchTarget : metrics.buttonHeight,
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
        variant={isText ? 'label' : 'bodyLarge'}
        color={fg}
        style={isText ? styles.textLabel : styles.blockLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {alignItems: 'center', justifyContent: 'center'},
  block: {alignSelf: 'stretch', paddingHorizontal: 16, paddingVertical: 8},
  text: {alignSelf: 'center', paddingHorizontal: 12},
  blockLabel: {fontWeight: '600', textAlign: 'center'},
  textLabel: {fontSize: 15, lineHeight: 22, textAlign: 'center'},
});
