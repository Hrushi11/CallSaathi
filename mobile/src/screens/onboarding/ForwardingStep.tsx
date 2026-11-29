import * as Clipboard from 'expo-clipboard';
import React, {useState} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {ForwardCondition, Operator} from '../../api/types';
import {Button} from '../../components/Button';
import {Icon} from '../../components/Icon';
import {Sheet} from '../../components/Sheet';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {openWifiCallingSettings, wifiCallingPath} from '../../lib/wifiCalling';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {StepLayout} from './StepLayout';

export const conditions: ForwardCondition[] = [
  'busy',
  'no_answer',
  'unreachable',
];
const operators: Operator[] = ['Jio', 'Airtel', 'Vi', 'BSNL'];

export type ConditionState = 'idle' | 'running' | 'done' | 'failed';
export type ForwardingState = Record<ForwardCondition, ConditionState>;

export const idleForwarding: ForwardingState = {
  busy: 'idle',
  no_answer: 'idle',
  unreachable: 'idle',
};

type StripProps = {
  state: ForwardingState;
  operator: Operator;
  onRetry: (c: ForwardCondition) => void;
  onByHand: (c: ForwardCondition) => void;
};

/**
 * Three conditions as three small, recoverable steps (P-08). A failure
 * changes only its own row; the others stay exactly as they were.
 */
export function ForwardingStrip({
  state,
  operator,
  onRetry,
  onByHand,
}: StripProps) {
  const {colors, metrics} = useTheme();
  const s = strings.onb.fwd;
  return (
    <View
      testID="forwarding-strip"
      style={{
        borderWidth: 1,
        borderColor: colors.hairline,
        borderRadius: metrics.radiusCard,
        backgroundColor: colors.surface,
      }}>
      {conditions.map((c, i) => {
        const st = state[c];
        return (
          <View
            key={c}
            testID={`fwd-${c}`}
            accessibilityLabel={`${s.condition[c]}${
              st === 'done'
                ? `, ${s.done}`
                : st === 'failed'
                  ? `, ${s.failed}`
                  : ''
            }`}
            style={{
              paddingHorizontal: metrics.cardPadding,
              borderTopWidth: i === 0 ? 0 : 1,
              borderTopColor: colors.hairline,
            }}>
            <View style={styles.conditionRow}>
              {st === 'done' ? (
                <Icon name="check" color="ok" />
              ) : st === 'failed' ? (
                <Icon name="x" color="danger" />
              ) : (
                <View
                  style={[
                    styles.ring,
                    {
                      borderColor:
                        st === 'running' ? colors.accent : colors.inkFaint,
                      borderWidth: st === 'running' ? 4 : 2,
                    },
                  ]}
                />
              )}
              <Text
                variant="bodyLarge"
                color={st === 'idle' ? 'inkMuted' : 'ink'}
                style={styles.conditionLabel}>
                {s.condition[c]}
              </Text>
              {st === 'done' ? (
                <Text variant="label" color="ok">
                  {s.done}
                </Text>
              ) : st === 'failed' ? (
                <Text variant="label" color="danger">
                  {s.failed}
                </Text>
              ) : st === 'running' ? (
                <Text variant="label" color="accent">
                  {s.running}
                </Text>
              ) : null}
            </View>
            {st === 'failed' ? (
              <View style={styles.failure}>
                <Text variant="body" color="inkMuted">
                  {s.refused(operator)}
                </Text>
                <View style={styles.failureButtons}>
                  <View style={styles.flex}>
                    <Button
                      testID={`fwd-retry-${c}`}
                      size="small"
                      label={s.tryAgain}
                      onPress={() => onRetry(c)}
                    />
                  </View>
                  <View style={styles.gap} />
                  <View style={styles.flex}>
                    <Button
                      testID={`fwd-hand-${c}`}
                      size="small"
                      kind="outline"
                      label={s.byHand}
                      onPress={() => onByHand(c)}
                    />
                  </View>
                </View>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

type Props = {
  operator: Operator;
  onOperator: (o: Operator) => void;
  state: ForwardingState;
  onState: (s: ForwardingState) => void;
  onBack: () => void;
  onTest: () => void;
};

/** Turning on call forwarding: the highest-drop-off screen in the product. */
export function ForwardingStep({
  operator,
  onOperator,
  state,
  onState,
  onBack,
  onTest,
}: Props) {
  const {colors, metrics, scheme} = useTheme();
  const api = useApi();
  const notify = useUndoBar();
  const s = strings.onb.fwd;
  const [picking, setPicking] = useState(false);
  const [byHand, setByHand] = useState<ForwardCondition | null>(null);
  const busy = conditions.some(c => state[c] === 'running');
  const allDone = conditions.every(c => state[c] === 'done');

  /** Runs the given conditions in order, stopping at the first refusal. */
  const run = async (todo: ForwardCondition[], from: ForwardingState) => {
    let current = from;
    for (const c of todo) {
      current = {...current, [c]: 'running'};
      onState(current);
      const ok = await api.onboarding
        .activateForwarding(c, operator)
        .catch(() => false);
      current = {...current, [c]: ok ? 'done' : 'failed'};
      onState(current);
      if (!ok) {
        return;
      }
    }
  };

  const turnOn = () =>
    run(
      conditions.filter(c => state[c] !== 'done'),
      state,
    );

  if (byHand) {
    const code = api.onboarding.manualCode(byHand);
    return (
      <StepLayout
        testID="step-manual"
        onBack={() => setByHand(null)}
        footer={
          <Button
            testID="manual-done"
            label={s.manualDone}
            onPress={() => {
              onState({...state, [byHand]: 'done'});
              setByHand(null);
            }}
          />
        }>
        <Text variant="title" accessibilityRole="header">
          {s.manualTitle}
        </Text>
        <Text variant="body" color="inkMuted" style={styles.gapSm}>
          {s.manualBody}
        </Text>
        <Text variant="label" color="inkMuted" style={styles.gapXl}>
          {s.condition[byHand]}
        </Text>
        <View
          style={[
            styles.code,
            {
              borderRadius: metrics.radiusControl,
              backgroundColor: colors.surfaceSunken,
              borderColor: colors.hairline,
              borderWidth: scheme === 'dark' ? 1 : 0,
            },
          ]}>
          <Text variant="bodyLarge" tabular selectable style={styles.flex}>
            {code}
          </Text>
          <Button
            testID="manual-copy"
            kind="text"
            label={s.copy}
            onPress={() => {
              Clipboard.setStringAsync(code)
                .then(() => notify({text: s.copied}))
                .catch(() => notify({text: strings.actionFailed}));
            }}
          />
        </View>
      </StepLayout>
    );
  }

  return (
    <StepLayout
      testID="step-forwarding"
      onBack={busy ? undefined : onBack}
      footer={
        allDone ? (
          <Button testID="fwd-test" label={s.test} onPress={onTest} />
        ) : (
          <Button
            testID="fwd-turn-on"
            label={s.turnOn}
            disabled={busy}
            onPress={turnOn}
          />
        )
      }>
      <Text variant="title" accessibilityRole="header">
        {s.title}
      </Text>
      <Text variant="label" color="inkMuted" style={styles.gapSm}>
        {s.on(operator)}
        <Text
          testID="fwd-change"
          variant="label"
          color="accent"
          accessibilityRole="link"
          onPress={() => (busy ? undefined : setPicking(true))}>
          {s.change}
        </Text>
      </Text>
      <View
        style={[
          styles.wifi,
          {
            padding: metrics.cardPadding,
            borderRadius: metrics.radiusCard,
            backgroundColor: colors.attentionWash,
          },
        ]}>
        <Text variant="body">{s.wifi}</Text>
        <Text variant="caption" color="inkMuted" style={styles.path}>
          {wifiCallingPath()}
        </Text>
        <Text
          testID="fwd-open-settings"
          variant="body"
          weight="500"
          color="accent"
          accessibilityRole="link"
          style={styles.settingsLink}
          onPress={() => {
            openWifiCallingSettings()
              .then(where => {
                if (!where) {
                  notify({text: `${s.settingsFailed} ${wifiCallingPath()}`});
                }
              })
              .catch(() => {});
          }}>
          {s.openSettings}
        </Text>
      </View>
      <ForwardingStrip
        state={state}
        operator={operator}
        onRetry={c =>
          run([c, ...conditions.filter(x => state[x] === 'idle')], state)
        }
        onByHand={setByHand}
      />
      <Sheet
        visible={picking}
        onClose={() => setPicking(false)}
        testID="operator-sheet">
        <Text variant="headline">{s.pickOperator}</Text>
        {operators.map(o => (
          <Pressable
            key={o}
            testID={`operator-${o}`}
            accessibilityRole="radio"
            accessibilityState={{selected: o === operator}}
            onPress={() => {
              setPicking(false);
              onOperator(o);
            }}
            style={styles.operator}>
            <Text variant="bodyLarge" style={styles.flex}>
              {o}
            </Text>
            {o === operator ? <Icon name="check" color="accent" /> : null}
          </Pressable>
        ))}
      </Sheet>
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  gap: {width: 12},
  gapSm: {marginTop: 8},
  gapXl: {marginTop: 24},
  wifi: {marginTop: 16, marginBottom: 16},
  path: {marginTop: 4},
  settingsLink: {marginTop: 8, paddingVertical: 6},
  conditionRow: {minHeight: 64, flexDirection: 'row', alignItems: 'center'},
  conditionLabel: {flex: 1, marginLeft: 12},
  ring: {width: 20, height: 20, borderRadius: 10, margin: 2},
  failure: {paddingBottom: 16},
  failureButtons: {flexDirection: 'row', marginTop: 12},
  code: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 4,
    marginTop: 8,
  },
  operator: {minHeight: 56, flexDirection: 'row', alignItems: 'center'},
});
