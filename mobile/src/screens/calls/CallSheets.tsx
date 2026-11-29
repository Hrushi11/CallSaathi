import React, {useState} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {CallSummary, Outcome} from '../../api/types';
import {Button} from '../../components/Button';
import {Icon, IconName} from '../../components/Icon';
import {Sheet} from '../../components/Sheet';
import {Text} from '../../components/Text';
import {presentCall} from '../../lib/calls';
import {formatDayTime, formatNumber, formatTime} from '../../lib/format';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';

const options: {outcome: Outcome; icon: IconName}[] = [
  {outcome: 'put_through', icon: 'arrow-up-right'},
  {outcome: 'message', icon: 'mail'},
  {outcome: 'callback', icon: 'clock'},
  {outcome: 'declined', icon: 'x'},
  {outcome: 'scam', icon: 'shield-alert'},
];

type CorrectionProps = {
  call: CallSummary | null;
  onClose: () => void;
  onSave: (call: CallSummary, outcome: Outcome) => void;
};

/** "What should I have done?" (P-25). The current outcome cannot be chosen. */
export function CorrectionSheet({call, onClose, onSave}: CorrectionProps) {
  const {colors} = useTheme();
  const [picked, setPicked] = useState<Outcome | null>(null);
  const close = () => {
    setPicked(null);
    onClose();
  };
  return (
    <Sheet visible={!!call} onClose={close} testID="correction-sheet">
      {call ? (
        <>
          <Text variant="headline">{strings.correction.title}</Text>
          <Text variant="caption" color="inkMuted" tabular>
            {`${presentCall(call).title} · ${formatTime(call.at)}`}
          </Text>
          <View style={styles.list}>
            {options.map(({outcome, icon}, i) => {
              const current = outcome === call.outcome;
              const selected = outcome === picked;
              const consequence = current
                ? strings.correction.current
                : strings.correction.consequence[outcome];
              return (
                <Pressable
                  key={outcome}
                  testID={`correct-${outcome}`}
                  accessibilityRole="radio"
                  accessibilityState={{selected, disabled: current}}
                  disabled={current}
                  onPress={() => setPicked(outcome)}
                  style={[
                    styles.option,
                    {
                      borderTopWidth: i === 0 ? 0 : 1,
                      borderTopColor: colors.hairline,
                      backgroundColor:
                        current || selected ? colors.accentWash : 'transparent',
                      borderColor: selected ? colors.accent : 'transparent',
                    },
                    selected ? styles.optionSelected : null,
                  ]}>
                  <Icon name={icon} color={current ? 'inkMuted' : 'ink'} />
                  <View style={styles.optionText}>
                    <Text variant="bodyLarge">
                      {strings.correction.option[outcome]}
                    </Text>
                    {consequence ? (
                      <Text variant="caption" color="inkMuted">
                        {consequence}
                      </Text>
                    ) : null}
                  </View>
                  {selected ? <Icon name="check" color="accent" /> : null}
                </Pressable>
              );
            })}
          </View>
          <Button
            testID="correction-save"
            label={strings.correction.save}
            disabled={!picked}
            onPress={() => {
              if (picked) {
                const outcome = picked;
                setPicked(null);
                onSave(call, outcome);
              }
            }}
          />
          <Text
            variant="caption"
            color="inkMuted"
            align="center"
            style={styles.footnote}>
            {strings.correction.footnote}
          </Text>
        </>
      ) : null}
    </Sheet>
  );
}

type ConfirmProps = {
  call: CallSummary | null;
  onClose: () => void;
  onConfirm: (call: CallSummary) => void;
};

/** "This was real": says what will happen before allowing the number. */
export function GenuineSheet({call, onClose, onConfirm}: ConfirmProps) {
  return (
    <Sheet visible={!!call} onClose={onClose} testID="genuine-sheet">
      {call ? (
        <>
          <Text variant="headline">{strings.genuine.title}</Text>
          <Text variant="body" color="inkMuted" style={styles.body}>
            {strings.genuine.body}
          </Text>
          <Button
            testID="genuine-confirm"
            label={strings.genuine.confirm}
            onPress={() => onConfirm(call)}
          />
          <Button
            kind="text"
            tone="inkMuted"
            label={strings.cancel}
            onPress={onClose}
          />
        </>
      ) : null}
    </Sheet>
  );
}

/** Shows what goes into the report before the user leaves the app (US-SCM-9). */
export function ReportSheet({call, onClose, onConfirm}: ConfirmProps) {
  const {colors} = useTheme();
  const rows: [string, string][] = call
    ? [
        ...(call.callerNumber
          ? [
              [strings.report.number, formatNumber(call.callerNumber)] as [
                string,
                string,
              ],
            ]
          : []),
        [strings.report.time, formatDayTime(call.at)],
        ...(call.gist
          ? [[strings.report.summary, call.gist] as [string, string]]
          : []),
      ]
    : [];
  return (
    <Sheet visible={!!call} onClose={onClose} testID="report-sheet">
      {call ? (
        <>
          <Text variant="headline">{strings.report.title}</Text>
          <Text variant="body" color="inkMuted" style={styles.body}>
            {strings.report.body}
          </Text>
          <View style={styles.list}>
            {rows.map(([label, value], i) => (
              <View
                key={label}
                style={[
                  styles.field,
                  {
                    borderTopWidth: i === 0 ? 0 : 1,
                    borderTopColor: colors.hairline,
                  },
                ]}>
                <Text variant="label" color="inkMuted">
                  {label}
                </Text>
                <Text variant="body" tabular>
                  {value}
                </Text>
              </View>
            ))}
          </View>
          <Button
            testID="report-confirm"
            label={strings.report.confirm}
            onPress={() => onConfirm(call)}
          />
          <Button
            kind="text"
            tone="inkMuted"
            label={strings.cancel}
            onPress={onClose}
          />
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: {marginTop: 16, marginBottom: 16},
  option: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  optionSelected: {borderWidth: 2},
  optionText: {flex: 1, marginLeft: 12},
  footnote: {marginTop: 12},
  body: {marginTop: 8, marginBottom: 16},
  field: {paddingVertical: 10},
});
