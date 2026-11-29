import * as Clipboard from 'expo-clipboard';
import React from 'react';
import {Platform, StyleSheet, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {ForwardCondition} from '../../api/types';
import {Button} from '../../components/Button';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {openDialler} from '../../lib/dialler';
import {openWifiCallingSettings, wifiCallingPath} from '../../lib/wifiCalling';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {ForwardingState, ForwardingStrip, conditions} from './ForwardingStep';
import {StepLayout} from './StepLayout';

type Props = {
  state: ForwardingState;
  onState: (s: ForwardingState) => void;
  onBack: () => void;
  onTest: () => void;
  /** Which system the phone runs; injected in tests. */
  os?: string;
};

/**
 * Call forwarding set by hand, one condition at a time: when you're busy,
 * when you don't answer, when you're unreachable. Used when the phone
 * cannot dial the codes itself, which is every iPhone. The strip at the
 * top keeps all three in view, so a step never feels like the whole job.
 */
export function GuidedForwardingStep({
  state,
  onState,
  onBack,
  onTest,
  os = Platform.OS,
}: Props) {
  const {colors, metrics, scheme} = useTheme();
  const api = useApi();
  const notify = useUndoBar();
  const s = strings.onb.fwd;
  const g = s.guided;

  const current = conditions.find(c => state[c] !== 'done');
  const index = current ? conditions.indexOf(current) : conditions.length;
  // The strip shows the step in hand as "running".
  const strip = conditions.reduce(
    (acc, c) => ({...acc, [c]: c === current ? 'running' : state[c]}),
    {} as ForwardingState,
  );
  const redo = (c: ForwardCondition) => onState({...state, [c]: 'idle'});

  if (!current) {
    return (
      <StepLayout
        testID="step-forwarding-guided"
        onBack={onBack}
        footer={<Button testID="fwd-test" label={s.test} onPress={onTest} />}>
        <Text variant="title" accessibilityRole="header">
          {s.title}
        </Text>
        <View style={styles.gapLg} />
        <ForwardingStrip
          state={strip}
          operator="Jio"
          onRetry={redo}
          onByHand={redo}
        />
        <View style={styles.redo}>
          <Button
            testID="fwd-redo"
            kind="text"
            tone="inkMuted"
            label={g.again}
            onPress={() => redo(conditions[conditions.length - 1])}
          />
        </View>
      </StepLayout>
    );
  }

  const code = api.onboarding.manualCode(current);
  const copy = () => {
    Clipboard.setStringAsync(code)
      .then(() => notify({text: s.copied}))
      .catch(() => notify({text: strings.actionFailed}));
  };
  const dial = () => {
    openDialler(code).then(opened => {
      if (!opened) {
        notify({text: g.diallerFailed});
      }
    });
  };
  const ios = os === 'ios';

  return (
    <StepLayout
      testID="step-forwarding-guided"
      onBack={onBack}
      footer={
        <Button
          testID="fwd-done"
          label={index === conditions.length - 1 ? g.last : g.next}
          onPress={() => onState({...state, [current]: 'done'})}
        />
      }>
      <Text variant="title" accessibilityRole="header">
        {s.title}
      </Text>
      {index === 0 ? (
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
          <Text variant="caption" color="inkMuted" style={styles.gapXs}>
            {wifiCallingPath(os)}
          </Text>
          <Text
            variant="body"
            weight="500"
            color="accent"
            accessibilityRole="link"
            style={styles.link}
            onPress={() => {
              openWifiCallingSettings(os).catch(() => {});
            }}>
            {s.openSettings}
          </Text>
        </View>
      ) : (
        <View style={styles.gapLg} />
      )}
      <ForwardingStrip
        state={strip}
        operator="Jio"
        onRetry={redo}
        onByHand={redo}
      />

      <Text variant="label" color="inkMuted" style={styles.step}>
        {g.step(index + 1)}
      </Text>
      <Text variant="headline">{s.condition[current]}</Text>
      <Text variant="body" color="inkMuted" style={styles.gapXs}>
        {g.body}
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
        <Text
          testID="fwd-code"
          variant="headline"
          weight="500"
          tabular
          selectable>
          {code}
        </Text>
      </View>
      <Text variant="caption" color="inkMuted" style={styles.gapSm}>
        {ios ? g.iosHow : g.androidHow}
      </Text>
      <View style={styles.buttons}>
        <View style={styles.flex}>
          <Button
            testID={ios ? 'fwd-copy' : 'fwd-dial'}
            size="small"
            kind="outline"
            label={ios ? g.copyCode : g.openDialler}
            onPress={ios ? copy : dial}
          />
        </View>
        <View style={styles.gap} />
        <View style={styles.flex}>
          <Button
            testID={ios ? 'fwd-dial' : 'fwd-copy'}
            size="small"
            kind="outline"
            label={ios ? g.openDialler : g.copyCode}
            onPress={ios ? dial : copy}
          />
        </View>
      </View>
      <Text variant="caption" color="inkMuted" style={styles.gapSm}>
        {g.noLuck}
      </Text>
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  gap: {width: 12},
  gapXs: {marginTop: 4},
  gapSm: {marginTop: 12},
  gapLg: {height: 16},
  wifi: {marginTop: 16, marginBottom: 16},
  link: {marginTop: 8, paddingVertical: 6},
  step: {marginTop: 24, marginBottom: 4},
  code: {
    minHeight: 64,
    marginTop: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  buttons: {flexDirection: 'row', marginTop: 12},
  redo: {alignItems: 'flex-start', marginLeft: -12, marginTop: 8},
});
