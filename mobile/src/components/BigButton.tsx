import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {useTheme} from '../theme/ThemeProvider';
import {Icon, IconName} from './Icon';
import {Text} from './Text';

type Props = {
  label: string;
  onPress: () => void;
  icon?: IconName;
  /** A 48dp initial circle in place of an icon (Call family). */
  initial?: string;
  /** accent: the one action to take. surface: an equal, quieter choice. */
  kind?: 'surface' | 'accent';
  /** A visibly secondary 72dp outline button (P-51, P-52). */
  quiet?: boolean;
  testID?: string;
};

/**
 * The Senior button: 96dp tall, an icon and a word, never an icon alone.
 * Large and few, so the app is usable without help (SEN-12).
 */
export function BigButton({
  label,
  onPress,
  icon,
  initial,
  kind = 'surface',
  quiet,
  testID,
}: Props) {
  const {colors, metrics} = useTheme();
  const accent = kind === 'accent';
  const centred = !icon && !initial;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({pressed}) => [
        styles.button,
        {
          minHeight: quiet ? 72 : 96,
          borderRadius: metrics.radiusCard,
          backgroundColor: accent ? colors.accent : colors.surface,
          borderColor: accent ? colors.accent : colors.hairline,
          justifyContent: centred ? 'center' : 'flex-start',
          opacity: pressed ? 0.85 : 1,
        },
      ]}>
      {icon ? (
        <Icon name={icon} size={32} color={accent ? 'accentInk' : 'accent'} />
      ) : null}
      {initial ? (
        <View style={[styles.initial, {backgroundColor: colors.accentWash}]}>
          <Text variant="body" weight="600" color="accent">
            {initial}
          </Text>
        </View>
      ) : null}
      <Text
        variant={quiet ? 'bodyLarge' : 'headline'}
        color={accent ? 'accentInk' : 'ink'}
        align={centred ? 'center' : 'left'}
        style={centred ? styles.centred : styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderWidth: 1,
  },
  initial: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {flex: 1, marginLeft: 20},
  centred: {flexShrink: 1},
});
