import React from 'react';
import {StyleSheet, View} from 'react-native';
import {useTheme} from '../theme/ThemeProvider';
import {Button} from './Button';
import {Icon} from './Icon';
import {Text} from './Text';

type Props = {
  title: string;
  body: string;
  actionLabel: string;
  onAction: () => void;
};

/**
 * The one primary action of a broken Home (P-16). Attention, never danger,
 * and it cannot be dismissed.
 */
export function RepairCard({title, body, actionLabel, onAction}: Props) {
  const {colors, metrics} = useTheme();
  return (
    <View
      testID="repair-card"
      style={[
        styles.card,
        {
          padding: metrics.cardPadding,
          borderRadius: metrics.radiusCard,
          borderColor: colors.attention,
          backgroundColor: colors.surface,
        },
      ]}>
      <View style={styles.head}>
        <Icon name="alert" color="attention" knockout="surface" />
        <Text variant="headline" style={styles.title}>
          {title}
        </Text>
      </View>
      <Text variant="body" color="inkMuted" style={styles.body}>
        {body}
      </Text>
      <Button label={actionLabel} onPress={onAction} testID="repair-action" />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {borderWidth: 1},
  head: {flexDirection: 'row', alignItems: 'flex-start'},
  title: {flex: 1, marginLeft: 12},
  body: {marginTop: 12, marginBottom: 16},
});
