import React from 'react';
import {StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Text} from '../components/Text';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';

/** Placeholder for a tab whose screens land in a later part of BUILD_PLAN.md. */
export function NotBuilt({name}: {name: string}) {
  const {colors, metrics} = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.paper,
          paddingTop: insets.top + 24,
          paddingHorizontal: metrics.screenPadding,
        },
      ]}>
      <Text variant="title">{name}</Text>
      <Text variant="bodyLarge" color="inkMuted" style={styles.body}>
        {strings.notBuilt(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({root: {flex: 1}, body: {marginTop: 12}});
