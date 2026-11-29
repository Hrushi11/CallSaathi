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

export type StateLineKind = 'ok' | 'attention' | 'checking' | 'quiet';

type Props = {
  kind: StateLineKind;
  text: string;
  /** Attention and quiet. When set, the whole bar is tappable with a chevron. */
  onPress?: () => void;
  /** A control at the right end of the bar, e.g. the Do Not Disturb button. */
  trailing?: React.ReactNode;
};

/**
 * The permanent honesty bar (DESIGN_SPEC "StateLine specification").
 * It never scrolls and has no neutral state: ok, attention, or briefly checking.
 */
export function StateLine({kind, text, onPress, trailing}: Props) {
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
  const quiet = kind === 'quiet';
  const content = (
    <View
      style={[
        styles.bar,
        {
          minHeight: metrics.stateLineHeight,
          paddingHorizontal: metrics.screenPadding,
          backgroundColor: attention
            ? colors.attentionWash
            : quiet
              ? colors.accentWash
              : colors.paper,
        },
      ]}>
      {attention ? (
        <Icon name="alert" size={20} color="attention" />
      ) : quiet ? (
        <Icon name="bell-off" size={20} color="accent" />
      ) : (
        <Animated.View style={[styles.dotBox, {opacity: pulse}]}>
          <Icon name="dot" size={8} color="ok" />
        </Animated.View>
      )}
      <Text variant="bodyLarge" style={styles.text}>
        {text}
      </Text>
      {(attention || quiet) && onPress ? (
        <Icon name="chevron" size={20} />
      ) : null}
    </View>
  );

  if ((attention || quiet) && onPress) {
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
    <View style={styles.wrap}>
      <View
        testID="state-line"
        accessible
        accessibilityLabel={text}
        accessibilityLiveRegion="polite"
        style={styles.grow}>
        {content}
      </View>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {flexDirection: 'row', alignItems: 'center'},
  grow: {flex: 1},
  bar: {flexDirection: 'row', alignItems: 'center', paddingVertical: 8},
  dotBox: {width: 20, alignItems: 'center'},
  text: {flex: 1, marginLeft: 12},
});
