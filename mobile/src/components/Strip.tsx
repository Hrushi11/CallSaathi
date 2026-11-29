import React from 'react';
import {StyleSheet, View} from 'react-native';
import {useTheme} from '../theme/ThemeProvider';
import {Icon} from './Icon';
import {Text} from './Text';

/** Thin attention strip under the StateLine: offline and outage (P-17). */
export function Strip({text}: {text: string}) {
  const {colors, metrics} = useTheme();
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      style={[
        styles.strip,
        {
          paddingHorizontal: metrics.screenPadding,
          backgroundColor: colors.attentionWash,
          borderBottomColor: colors.hairline,
        },
      ]}>
      <Icon name="alert" size={16} color="attention" knockout="attentionWash" />
      <Text variant="body" style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    borderBottomWidth: 1,
  },
  text: {flex: 1, marginLeft: 8},
});
