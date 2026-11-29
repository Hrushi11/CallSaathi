import React from 'react';
import {View} from 'react-native';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Button} from './Button';
import {Text} from './Text';

/** Recoverable error: plain cause, one retry (DESIGN_SPEC state catalogue). */
export function ErrorCard({
  message,
  onRetry,
  testID,
}: {
  message: string;
  onRetry: () => void;
  testID?: string;
}) {
  const {colors, metrics} = useTheme();
  return (
    <View
      testID={testID}
      style={{
        padding: metrics.cardPadding,
        borderRadius: metrics.radiusCard,
        borderWidth: 1,
        borderColor: colors.attention,
        backgroundColor: colors.surface,
      }}>
      <Text variant="bodyLarge">{message}</Text>
      <View style={{marginTop: 16}}>
        <Button label={strings.home.retry} onPress={onRetry} />
      </View>
    </View>
  );
}
