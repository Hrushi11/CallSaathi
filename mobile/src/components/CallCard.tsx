import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {CallSummary} from '../api/types';
import {CardAction, presentCall} from '../lib/calls';
import {formatTime} from '../lib/format';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Button} from './Button';
import {Chip} from './Chip';
import {Icon} from './Icon';
import {Player} from './Player';
import {Text} from './Text';

type Props = {
  call: CallSummary;
  onOpen: (call: CallSummary) => void;
  onAction: (action: CardAction, call: CallSummary) => void;
};

/** One handled call (P-20). Exactly one outcome, in icon and words. */
export function CallCard({call, onOpen, onAction}: Props) {
  const {colors, metrics} = useTheme();
  const p = presentCall(call);
  const frame =
    p.frame === 'scam'
      ? {backgroundColor: colors.dangerWash, borderColor: colors.danger}
      : p.frame === 'suspicious'
        ? {backgroundColor: colors.surface, borderColor: colors.attention}
        : {backgroundColor: colors.surface, borderColor: colors.hairline};
  const time = formatTime(call.at);
  return (
    <Pressable
      testID={`call-${call.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${p.title}, ${time}, ${p.outcome}`}
      onPress={() => onOpen(call)}
      style={[
        styles.card,
        frame,
        {padding: metrics.cardPadding, borderRadius: metrics.radiusCard},
      ]}>
      <View style={styles.row}>
        <Text variant="headline" style={styles.flex}>
          {p.title}
        </Text>
        <Text variant="caption" color="inkMuted" tabular style={styles.time}>
          {time}
        </Text>
      </View>
      <View style={[styles.row, styles.outcome]}>
        <Icon name={p.icon} size={16} color={p.tone} />
        <Text variant="label" color={p.tone} style={styles.outcomeText}>
          {p.outcome}
        </Text>
        {call.language ? <Chip label={call.language.own} /> : null}
      </View>
      {call.gist ? (
        <Text variant="body" numberOfLines={2} style={styles.gist}>
          {`“${call.gist}”`}
        </Text>
      ) : null}
      {p.chips.map(c => (
        <View key={c} style={styles.chip}>
          <Chip label={c} />
        </View>
      ))}
      {call.audio !== undefined || p.actions.length > 0 ? (
        <View style={styles.actions}>
          <Player
            id={call.id}
            audio={call.audio}
            durationSec={call.durationSec}
          />
          {p.actions.map(a => (
            <Button
              key={a}
              kind="text"
              label={strings.calls.action[a]}
              onPress={() => onAction(a, call)}
            />
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {borderWidth: 1},
  flex: {flex: 1},
  row: {flexDirection: 'row', alignItems: 'center'},
  time: {marginLeft: 12},
  outcome: {marginTop: 4},
  outcomeText: {flex: 1, marginLeft: 6, marginRight: 8},
  gist: {marginTop: 6},
  chip: {marginTop: 8},
  actions: {
    marginTop: 8,
    minHeight: 40,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
});
