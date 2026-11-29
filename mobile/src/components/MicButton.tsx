import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Icon} from './Icon';
import {Text} from './Text';

type Props = {
  onPress: () => void;
  onLongPress?: () => void;
  /** No microphone permission: tapping asks for it instead. */
  disabled?: boolean;
};

/**
 * The hero (DESIGN_SPEC "MicButton specification"): idle and disabled states.
 * Listening, thinking and speaking belong to the voice overlay (P-19).
 */
export function MicButton({onPress, onLongPress, disabled}: Props) {
  const {colors, metrics} = useTheme();
  const size = metrics.micSize;
  const label = disabled ? strings.home.micDisabled : strings.home.holdToTalk;
  return (
    <View style={styles.wrap}>
      <Pressable
        testID="mic-button"
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({pressed}) => [
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: disabled ? colors.surfaceSunken : colors.accent,
            opacity: pressed ? 0.85 : 1,
          },
        ]}>
        <Icon
          name="mic"
          size={size * 0.42}
          color={disabled ? 'inkFaint' : 'accentInk'}
        />
      </Pressable>
      <Text
        variant="label"
        color="inkMuted"
        align="center"
        style={styles.label}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {alignItems: 'center'},
  circle: {alignItems: 'center', justifyContent: 'center'},
  label: {marginTop: 12},
});
