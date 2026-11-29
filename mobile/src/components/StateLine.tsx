import React, {useEffect, useState} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import {useTheme} from '../theme/ThemeProvider';
import {motion} from '../theme/tokens';
import {Icon} from './Icon';
import {Text} from './Text';

export type StateLineKind = 'ok' | 'attention' | 'checking';

type Props = {
  kind: StateLineKind;
  text: string;
  /** Attention only. When set, the whole bar is tappable and shows a chevron. */
  onPress?: () => void;
};

/**
 * The permanent honesty bar (DESIGN_SPEC "StateLine specification").
 * It never scrolls and has no neutral state: ok, attention, or briefly checking.
 */
export function StateLine({kind, text, onPress}: Props) {
  const {colors, metrics} = useTheme();
  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (kind !== 'checking') {
      pulse.setValue(1);
      return;
    }
    let loop: Animated.CompositeAnimation | undefined;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (reduced || cancelled) {
        return;
      }
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, {
            toValue: 0.35,
            duration: motion.micPulse / 2,
            useNativeDriver: true,
          }),
          Animated.timing(pulse, {
            toValue: 1,
            duration: motion.micPulse / 2,
            useNativeDriver: true,
          }),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [kind, pulse]);

  const attention = kind === 'attention';
  const content = (
    <View
      style={[
        styles.bar,
        {
          minHeight: metrics.stateLineHeight,
          paddingHorizontal: metrics.screenPadding,
          backgroundColor: attention ? colors.attentionWash : colors.paper,
        },
      ]}>
      {attention ? (
        <Icon
          name="alert"
          size={20}
          color="attention"
          knockout="attentionWash"
        />
      ) : (
        <Animated.View style={[styles.dotBox, {opacity: pulse}]}>
          <Icon name="dot" size={8} color="ok" />
        </Animated.View>
      )}
      <Text variant="bodyLarge" style={styles.text}>
        {text}
      </Text>
      {attention && onPress ? <Icon name="chevron" size={20} /> : null}
    </View>
  );

  if (attention && onPress) {
    return (
      <Pressable
        testID="state-line"
        accessibilityRole="button"
        accessibilityLabel={text}
        accessibilityLiveRegion="polite"
        onPress={onPress}>
        {content}
      </Pressable>
    );
  }
  return (
    <View
      testID="state-line"
      accessible
      accessibilityLabel={text}
      accessibilityLiveRegion="polite">
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {flexDirection: 'row', alignItems: 'center', paddingVertical: 8},
  dotBox: {width: 20, alignItems: 'center'},
  text: {flex: 1, marginLeft: 12},
});
