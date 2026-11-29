import React from 'react';
import {StyleSheet, View} from 'react-native';
import {SuggestedReminder, Suggestion} from '../api/types';
import {formatDayTime} from '../lib/format';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Button} from './Button';
import {Text} from './Text';

/**
 * An inferred fact awaiting agreement (P-31, card 1). Nothing is saved by
 * silence or dismissal: only "Yes, do that" creates a rule (CTX-3).
 */
export function SuggestionCard({
  suggestion,
  onAnswer,
}: {
  suggestion: Suggestion;
  onAnswer: (suggestion: Suggestion, accept: boolean) => void;
}) {
  const {colors, metrics} = useTheme();
  return (
    <View
      testID={`suggestion-${suggestion.id}`}
      style={{
        padding: metrics.cardPadding,
        borderRadius: metrics.radiusCard,
        borderWidth: 1,
        borderColor: colors.attention,
        backgroundColor: colors.surface,
      }}>
      <Text variant="label" color="inkMuted">
        {strings.suggestion.noticed}
      </Text>
      <Text variant="bodyLarge" style={styles.gapXs}>
        {suggestion.observation}
      </Text>
      <Text variant="headline" style={styles.gapMd}>
        {suggestion.question}
      </Text>
      <View style={styles.buttons}>
        <View style={styles.flex}>
          <Button
            size="small"
            label={strings.suggestion.yes}
            onPress={() => onAnswer(suggestion, true)}
          />
        </View>
        <View style={styles.gap} />
        <View style={styles.flex}>
          <Button
            size="small"
            kind="outline"
            label={strings.suggestion.no}
            onPress={() => onAnswer(suggestion, false)}
          />
        </View>
      </View>
    </View>
  );
}

/** A reminder suggested from a call (P-31, card 2). */
export function ReminderSuggestionCard({
  reminder,
  onSave,
  onChange,
  onDismiss,
}: {
  reminder: SuggestedReminder;
  onSave: (r: SuggestedReminder) => void;
  onChange: (r: SuggestedReminder) => void;
  onDismiss: (r: SuggestedReminder) => void;
}) {
  const {colors, metrics, scheme} = useTheme();
  return (
    <View
      testID={`reminder-${reminder.id}`}
      style={{
        padding: metrics.cardPadding,
        borderRadius: metrics.radiusCard,
        borderWidth: 1,
        borderColor: colors.hairline,
        backgroundColor: colors.surface,
      }}>
      <Text variant="label" color="inkMuted">
        {strings.suggestion.fromCall(reminder.from)}
      </Text>
      <Text variant="bodyLarge" style={styles.gapXs}>
        {reminder.text}
      </Text>
      <View
        style={[
          styles.time,
          {
            minHeight: metrics.touchTarget,
            borderRadius: metrics.radiusControl,
            backgroundColor: colors.surfaceSunken,
            borderColor: colors.hairline,
            borderWidth: scheme === 'dark' ? 1 : 0,
          },
        ]}>
        <Text variant="body" tabular>
          {formatDayTime(reminder.at)}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          kind="text"
          label={strings.suggestion.save}
          onPress={() => onSave(reminder)}
        />
        <Button
          kind="text"
          tone="inkMuted"
          label={strings.suggestion.change}
          onPress={() => onChange(reminder)}
        />
        <Button
          kind="text"
          tone="inkMuted"
          label={strings.suggestion.no}
          onPress={() => onDismiss(reminder)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  gap: {width: 12},
  gapXs: {marginTop: 4},
  gapMd: {marginTop: 12},
  buttons: {flexDirection: 'row', marginTop: 16},
  time: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginTop: 12,
  },
  actions: {flexDirection: 'row', marginTop: 4},
});
