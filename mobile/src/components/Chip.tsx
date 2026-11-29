import React from 'react';
import {View} from 'react-native';
import {useTheme} from '../theme/ThemeProvider';
import {Text} from './Text';

/** A small muted pill for a badge such as "Audio not kept". */
export function Chip({label}: {label: string}) {
  const {colors, scheme} = useTheme();
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: colors.surfaceSunken,
        borderColor: colors.hairline,
        borderWidth: scheme === 'dark' ? 1 : 0,
      }}>
      <Text variant="caption" color="inkMuted" tabular>
        {label}
      </Text>
    </View>
  );
}
