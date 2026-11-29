import * as Clipboard from 'expo-clipboard';
import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {ForwardCondition, RhythmPreset, Settings} from '../../api/types';
import {Button} from '../../components/Button';
import {Icon} from '../../components/Icon';
import {
  Group,
  Row,
  SectionLabel,
  SwitchRow,
} from '../../components/SettingsBits';
import {Sheet} from '../../components/Sheet';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {useVoice} from '../../components/VoiceProvider';
import {formatNumber, minutesSince} from '../../lib/format';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {
  ForwardingState,
  ForwardingStrip,
  conditions,
} from '../onboarding/ForwardingStep';
import {SettingsFrame, useSettings} from './useSettings';

const f = strings.set.forwarding;

/**
 * Forwarding (P-56): the state of all three conditions, a test, and a
 * repair that redoes only the condition that failed (US-REC-2).
 */
export function ForwardingScreen({onBack}: {onBack: () => void}) {
  const {colors, metrics} = useTheme();
  const api = useApi();
  const notify = useUndoBar();
  const {state, save, reload} = useSettings();
  const [running, setRunning] = useState<ForwardCondition | null>(null);
  const [testing, setTesting] = useState(false);

  const repair = async (settings: Settings) => {
    let current = settings.forwarding.conditions;
    for (const c of conditions.filter(x => current[x] === 'failed')) {
      setRunning(c);
      const ok = await api.onboarding
        .activateForwarding(c, settings.forwarding.operator)
        .catch(() => false);
      if (ok) {
        current = {...current, [c]: 'done'};
      }
    }
    setRunning(null);
    save({
      forwarding: {
        ...settings.forwarding,
        conditions: current,
        checkedAt: new Date().toISOString(),
      },
    });
  };

  return (
    <SettingsFrame
      testID="forwarding-screen"
      title={strings.you.forwarding}
      onBack={onBack}
      state={state}
      reload={reload}
      footer={settings => {
        const broken = conditions.some(
          c => settings.forwarding.conditions[c] === 'failed',
        );
        return (
          <>
            {broken ? (
              <View style={styles.footerGap}>
                <Button
                  testID="forwarding-repair"
                  label={f.turnBackOn}
                  disabled={!!running}
                  onPress={() => repair(settings)}
                />
              </View>
            ) : null}
            <Button
              testID="forwarding-test"
              kind="outline"
              label={f.testNow}
              disabled={testing || !!running}
              onPress={() => {
                setTesting(true);
                api.onboarding
                  .placeTestCall(settings.forwarding.operator)
                  .then(result =>
                    notify({
                      text: result === 'success' ? f.testPassed : f.testFailed,
                    }),
                  )
                  .catch(() => notify({text: strings.actionFailed}))
                  .finally(() => setTesting(false));
              }}
            />
          </>
        );
      }}>
      {settings => {
        const fw = settings.forwarding;
        const broken = conditions.some(c => fw.conditions[c] === 'failed');
        const minutes = minutesSince(fw.checkedAt);
        const strip = conditions.reduce(
          (acc, c) => ({
            ...acc,
            [c]: running === c ? 'running' : fw.conditions[c],
          }),
          {} as ForwardingState,
        );
        return (
          <>
            <View
              testID="forwarding-status"
              style={[
                styles.status,
                {
                  padding: metrics.cardPadding,
                  borderRadius: metrics.radiusCard,
                  backgroundColor: broken
                    ? colors.attentionWash
                    : colors.surface,
                  borderColor: colors.hairline,
                },
              ]}>
              <Icon
                name={broken ? 'alert' : 'dot'}
                size={broken ? 20 : 8}
                color={broken ? 'attention' : 'ok'}
              />
              <View style={styles.statusText}>
                <Text variant="bodyLarge">
                  {broken
                    ? strings.stateLine.notAnswering
                    : strings.stateLine.answering}
                </Text>
                <Text variant="caption" color="inkMuted" tabular>
                  {f.checked(f.minutesAgo(minutes))}
                </Text>
              </View>
            </View>
            <ForwardingStrip
              state={strip}
              operator={fw.operator}
              onRetry={() => repair(settings)}
              onByHand={c => {
                const code = api.onboarding.manualCode(c);
                Clipboard.setStringAsync(code)
                  .then(() =>
                    notify({text: `${strings.onb.fwd.copied}: ${code}`}),
                  )
                  .catch(() => notify({text: strings.actionFailed}));
              }}
            />
            <View style={styles.gap} />
            <Group>
              <Row first label={f.operator} value={fw.operator} />
              <Row
                testID="forwarding-number"
                label={f.number}
                caption={formatNumber(fw.number)}
                onPress={() => {
                  Clipboard.setStringAsync(fw.number)
                    .then(() => notify({text: strings.onb.fwd.copied}))
                    .catch(() => notify({text: strings.actionFailed}));
                }}
              />
            </Group>
            <Text variant="caption" color="inkMuted" style={styles.note}>
              {f.note}
            </Text>
          </>
        );
      }}
    </SettingsFrame>
  );
}

const r = strings.set.rhythm;
const presets: RhythmPreset[] = ['two_hourly', 'lunch_and_six', 'evening'];

/**
 * "When I tell you things" (P-56). The six urgent cases are listed but not
 * switchable: scam alerts and urgent messages always reach the user.
 */
export function RhythmScreen({onBack}: {onBack: () => void}) {
  const voice = useVoice();
  const {state, save, reload} = useSettings();
  const [picking, setPicking] = useState(false);
  return (
    <SettingsFrame
      title={strings.you.rhythm}
      onBack={onBack}
      state={state}
      reload={reload}>
      {settings => (
        <>
          <SectionLabel>{r.digests}</SectionLabel>
          <Group>
            <Row
              testID="rhythm-current"
              first
              label={r.preset[settings.rhythm.preset]}
              onPress={() => setPicking(true)}
            />
            <SwitchRow
              testID="rhythm-autoplay"
              label={r.autoPlay}
              value={settings.rhythm.autoPlay}
              onChange={v => save({rhythm: {...settings.rhythm, autoPlay: v}})}
            />
            <SwitchRow
              testID="rhythm-hold"
              label={r.hold}
              value={settings.rhythm.holdInMeetings}
              onChange={v =>
                save({rhythm: {...settings.rhythm, holdInMeetings: v}})
              }
            />
          </Group>

          <SectionLabel>{r.always}</SectionLabel>
          <Group>
            {r.cases.map((label, i) => (
              <Row
                key={label}
                first={i === 0}
                label={label}
                right={<Icon name="check" color="ok" />}
              />
            ))}
          </Group>
          <Text variant="caption" color="inkMuted" style={styles.note}>
            {r.alwaysNote}
          </Text>

          <Sheet
            visible={picking}
            onClose={() => setPicking(false)}
            testID="rhythm-sheet">
            <Text variant="headline">{r.digests}</Text>
            {presets.map(p => (
              <Row
                key={p}
                testID={`rhythm-${p}`}
                first
                label={r.preset[p]}
                right={
                  p === settings.rhythm.preset ? (
                    <Icon name="check" color="accent" />
                  ) : (
                    <View />
                  )
                }
                onPress={() => {
                  setPicking(false);
                  save({rhythm: {...settings.rhythm, preset: p}});
                }}
              />
            ))}
            <Button
              testID="rhythm-own-words"
              kind="text"
              label={r.ownWords}
              onPress={() => {
                setPicking(false);
                voice.talk('home');
              }}
            />
          </Sheet>
        </>
      )}
    </SettingsFrame>
  );
}

const styles = StyleSheet.create({
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    marginBottom: 16,
  },
  statusText: {flex: 1, marginLeft: 12},
  gap: {height: 16},
  note: {marginTop: 8},
  footerGap: {marginBottom: 8},
});
