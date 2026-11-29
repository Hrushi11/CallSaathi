import React from 'react';
import {View} from 'react-native';
import {useTheme} from '../theme/ThemeProvider';

/** Loading placeholder: sunken rows, no spinner (DESIGN_SPEC state catalogue). */
export function Skeleton({lines = 3}: {lines?: number}) {
  const {colors, metrics, scheme} = useTheme();
  return (
    <View
      testID="skeleton"
      accessibilityLabel="Loading"
      style={{
        padding: metrics.cardPadding,
        borderRadius: metrics.radiusCard,
        borderWidth: 1,
        borderColor: colors.hairline,
        backgroundColor: colors.surface,
      }}>
      {Array.from({length: lines}).map((_, i) => (
        <View
          key={i}
          style={{
            height: 18,
            width: i === lines - 1 ? '60%' : '100%',
            marginBottom: i === lines - 1 ? 0 : 10,
            borderRadius: 4,
            backgroundColor: colors.surfaceSunken,
            borderWidth: scheme === 'dark' ? 1 : 0,
            borderColor: colors.hairline,
          }}
        />
      ))}
    </View>
  );
}
