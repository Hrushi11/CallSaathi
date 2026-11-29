import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {PutThrough} from '../../api/types';
import {Icon, IconName} from '../../components/Icon';
import {Text} from '../../components/Text';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';

type Props = {
  call: PutThrough;
  onAnswer: () => void;
  /** The other choice is "Message", never a red decline. */
  onMessage: () => void;
};

/**
 * The put-through screen (P-34): who is calling and why, in two lines,
 * before the user commits. The reason is in attention only when the caller
 * claimed urgency.
 */
export function PutThroughScreen({call, onAnswer, onMessage}: Props) {
  const {colors, metrics} = useTheme();
  const insets = useSafeAreaInsets();
  const sub = call.holding ? strings.putThrough.holding : call.relationship;

  const round = (
    testID: string,
    label: string,
    icon: IconName,
    onPress: () => void,
    primary: boolean,
  ) => (
    <View style={styles.choice}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={[
          styles.round,
          primary
            ? {backgroundColor: colors.ok}
            : {
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.hairline,
              },
        ]}>
        <Icon name={icon} size={28} color={primary ? 'paper' : 'ink'} />
      </Pressable>
      <Text variant="label" color="inkMuted" style={styles.choiceLabel}>
        {label}
      </Text>
    </View>
  );

  return (
    <View
      testID="put-through"
      style={[
        styles.root,
        {
          backgroundColor: colors.paper,
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 32,
          paddingHorizontal: metrics.screenPadding,
        },
      ]}>
      <Text variant="label" color="inkMuted" align="center">
        {strings.putThrough.brand}
      </Text>
      <View style={styles.who}>
        <Text variant="display" align="center" accessibilityRole="header">
          {call.name}
        </Text>
        {sub ? (
          <Text
            variant="headline"
            weight="400"
            color="inkMuted"
            align="center"
            style={styles.sub}>
            {sub}
          </Text>
        ) : null}
        {call.reason && !call.holding ? (
          <View
            testID="put-through-reason"
            style={[
              styles.reason,
              {
                padding: metrics.cardPadding,
                borderRadius: metrics.radiusCard,
              },
              call.urgent
                ? {backgroundColor: colors.attentionWash}
                : {
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.hairline,
                  },
            ]}>
            <Text variant="bodyLarge">{call.reason}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.choices}>
        {round(
          'put-through-answer',
          strings.putThrough.answer,
          'phone',
          onAnswer,
          true,
        )}
        {round(
          'put-through-message',
          strings.putThrough.message,
          'mail',
          onMessage,
          false,
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  who: {flex: 1, justifyContent: 'center', paddingBottom: 48},
  sub: {marginTop: 8},
  reason: {marginTop: 24},
  choices: {flexDirection: 'row', justifyContent: 'center'},
  choice: {alignItems: 'center', marginHorizontal: 24},
  round: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceLabel: {marginTop: 8},
});
