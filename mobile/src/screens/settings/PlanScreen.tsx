import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {Button} from '../../components/Button';
import {Chips, Group, Row, SectionLabel} from '../../components/SettingsBits';
import {Sheet} from '../../components/Sheet';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {formatDayMonth} from '../../lib/format';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {SettingsFrame, useSettings} from './useSettings';

const s = strings.set.plan;
const pauseOptions = [
  {value: 7, label: s.pauseFor.week},
  {value: 14, label: s.pauseFor.fortnight},
  {value: 30, label: s.pauseFor.month},
];

/**
 * Your plan (P-57). Paying is screen-only: there is no voice path to
 * spending money. Pausing keeps the rules and is not the same as leaving.
 */
export function PlanScreen({onBack}: {onBack: () => void}) {
  const {colors, metrics} = useTheme();
  const notify = useUndoBar();
  const {state, save, reload} = useSettings();
  const [pausing, setPausing] = useState(false);
  const [days, setDays] = useState<number | null>(null);
  const later = (name: string) => () => notify({text: strings.notBuilt(name)});
  return (
    <SettingsFrame
      title={strings.you.plan}
      onBack={onBack}
      state={state}
      reload={reload}>
      {settings => {
        const plan = settings.plan;
        return (
          <>
            {plan.pausedUntil ? (
              <View
                testID="plan-paused"
                style={[
                  styles.paused,
                  {
                    paddingHorizontal: metrics.cardPadding,
                    borderRadius: metrics.radiusControl,
                    backgroundColor: colors.attentionWash,
                  },
                ]}>
                <Text variant="body" tabular style={styles.flex}>
                  {s.pausedUntil(formatDayMonth(plan.pausedUntil))}
                </Text>
                <Button
                  testID="plan-resume"
                  kind="text"
                  label={s.resume}
                  onPress={() =>
                    save({plan: {...plan, pausedUntil: undefined}})
                  }
                />
              </View>
            ) : null}
            <View
              style={[
                styles.card,
                {
                  padding: metrics.cardPadding,
                  borderRadius: metrics.radiusCard,
                  borderColor: colors.hairline,
                  backgroundColor: colors.surface,
                },
              ]}>
              <Text variant="headline" tabular>
                {s.price(plan.pricePerMonth)}
              </Text>
              <Text variant="body" color="inkMuted" tabular>
                {s.renews(formatDayMonth(plan.renewsOn))}
              </Text>
              <Text variant="caption" color="inkMuted">
                {s.paidWith(plan.paidWith)}
              </Text>
            </View>

            <SectionLabel>{s.payingFor}</SectionLabel>
            <Group>
              {plan.payees.map((p, i) => (
                <Row
                  key={p.name}
                  first={i === 0}
                  label={s.payee(p.name, p.price)}
                />
              ))}
            </Group>
            <View style={styles.gap}>
              <Button
                size="small"
                kind="outline"
                label={s.payForSomeone}
                onPress={later(s.payForSomeone)}
              />
            </View>

            <SectionLabel>{s.pause}</SectionLabel>
            <Group>
              <Row
                testID="plan-pause"
                first
                label={s.pauseSaathi}
                caption={s.pauseNote}
                onPress={() => setPausing(true)}
              />
            </Group>

            <SectionLabel>{s.changeOrCancel}</SectionLabel>
            <Group>
              <Row first label={s.changePlan} onPress={later(s.changePlan)} />
              <Row
                testID="plan-cancel"
                label={s.cancel}
                tone="danger"
                onPress={later(s.cancel)}
              />
            </Group>

            <Sheet
              visible={pausing}
              onClose={() => setPausing(false)}
              testID="pause-sheet">
              <Text variant="headline">{s.pauseSaathi}</Text>
              <View style={styles.gap}>
                <Chips
                  testIDPrefix="pause"
                  options={pauseOptions}
                  selected={days}
                  onSelect={setDays}
                />
              </View>
              <Text variant="caption" color="inkMuted" style={styles.sheetNote}>
                {s.pauseSheet}
              </Text>
              <Button
                testID="pause-start"
                label={s.pauseStart}
                disabled={!days}
                onPress={() => {
                  if (!days) {
                    return;
                  }
                  const until = new Date();
                  until.setDate(until.getDate() + days);
                  setPausing(false);
                  setDays(null);
                  save({plan: {...plan, pausedUntil: until.toISOString()}});
                }}
              />
            </Sheet>
          </>
        );
      }}
    </SettingsFrame>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  card: {borderWidth: 1},
  paused: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  gap: {marginTop: 12},
  sheetNote: {marginBottom: 16},
});
