import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Icon} from './Icon';
import {Text} from './Text';

type Props = {
  title: string;
  subtitle?: string;
  /** Shows a back chevron. Omit on a tab's root screen. */
  onBack?: () => void;
};

/** Top of a screen: a tab title, or a back chevron with title and subtitle. */
export function ScreenHeader({title, subtitle, onBack}: Props) {
  const {metrics} = useTheme();
  const insets = useSafeAreaInsets();
  if (!onBack) {
    return (
      <View
        style={{
          paddingTop: insets.top + 16,
          paddingBottom: 12,
          paddingHorizontal: metrics.screenPadding,
        }}>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.bar, {paddingTop: insets.top + 4}]}>
      <Pressable
        testID="header-back"
        accessibilityRole="button"
        accessibilityLabel={strings.detail.back}
        onPress={onBack}
        style={styles.back}>
        <Icon name="back" />
      </Pressable>
      <View style={styles.flex}>
        <Text variant="headline" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="inkMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  back: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center'},
  flex: {flex: 1},
});
