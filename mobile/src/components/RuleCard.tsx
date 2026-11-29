import React from 'react';
import {Pressable, StyleSheet, Switch, View} from 'react-native';
import {Rule} from '../api/types';
import {expiryLine, sourceLine} from '../lib/rules';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Button} from './Button';
import {Text} from './Text';

type Props = {
  rule: Rule;
  onToggle: (rule: Rule, active: boolean) => void;
  /** Long-press. Switching off never deletes. */
  onDelete: (rule: Rule) => void;
  onGrant: (rule: Rule) => void;
};

/** One plain-language rule (P-26): the sentence, its source, a switch. */
export function RuleCard({rule, onToggle, onDelete, onGrant}: Props) {
  const {colors, metrics} = useTheme();
  const expired = rule.state === 'expired';
  const paused = rule.state === 'paused';
  const blocked = rule.state === 'needs_permission';
  const expiry = expiryLine(rule);
  return (
    <Pressable
      testID={`rule-${rule.id}`}
      accessibilityHint={strings.rules.deleteTitle}
      onLongPress={() => onDelete(rule)}
      style={[
        styles.card,
        {
          padding: metrics.cardPadding,
          borderRadius: metrics.radiusCard,
          backgroundColor: colors.surface,
          borderColor: blocked ? colors.attention : colors.hairline,
          opacity: paused || expired ? 0.6 : 1,
        },
      ]}>
      <View style={styles.row}>
        <Text variant="bodyLarge" style={styles.sentence}>
          {rule.sentence}
        </Text>
        {expired ? null : (
          <Switch
            testID={`rule-switch-${rule.id}`}
            accessibilityLabel={strings.rules.switchLabel(rule.sentence)}
            value={rule.state === 'active'}
            disabled={blocked}
            onValueChange={v => onToggle(rule, v)}
            trackColor={{false: colors.hairline, true: colors.accent}}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.hairline}
          />
        )}
      </View>
      <Text variant="caption" color="inkMuted" tabular style={styles.line}>
        {sourceLine(rule)}
      </Text>
      {expiry ? (
        rule.expiryKind === 'closes' ? (
          <View
            style={[styles.countdown, {backgroundColor: colors.attentionWash}]}>
            <Text variant="caption" color="attention" tabular>
              {expiry}
            </Text>
          </View>
        ) : (
          <Text variant="caption" color="attention" style={styles.line}>
            {expiry}
          </Text>
        )
      ) : null}
      {paused ? (
        <Text variant="caption" color="inkMuted" style={styles.line}>
          {strings.rules.paused}
        </Text>
      ) : null}
      {rule.overriddenFor ? (
        <Text variant="caption" color="inkMuted" style={styles.line}>
          {strings.rules.overridden(rule.overriddenFor)}
        </Text>
      ) : null}
      {blocked && rule.needsPermission ? (
        <View style={styles.row}>
          <Text variant="caption" color="attention" style={styles.sentence}>
            {strings.rules.needsPermission(rule.needsPermission)}
          </Text>
          <Button
            kind="text"
            label={strings.rules.grant}
            onPress={() => onGrant(rule)}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {borderWidth: 1},
  row: {flexDirection: 'row', alignItems: 'center'},
  sentence: {flex: 1, marginRight: 12},
  line: {marginTop: 4},
  countdown: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
});
