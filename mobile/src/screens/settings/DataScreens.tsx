import * as Clipboard from 'expo-clipboard';
import React, {useState} from 'react';
import {ScrollView, Share, StyleSheet, TextInput, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {FORWARDING_OFF_CODE} from '../../api/rest';
import {ForwardCondition} from '../../api/types';
import {Button} from '../../components/Button';
import {Icon} from '../../components/Icon';
import {KEYBOARD_DONE_ID, KeyboardDone} from '../../components/KeyboardDone';
import {ScreenHeader} from '../../components/ScreenHeader';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {fontFamily} from '../../lib/script';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {conditions} from '../onboarding/ForwardingStep';

const e = strings.set.export;

/** Export everything (P-58): idle, preparing, ready. */
export function ExportScreen({onBack}: {onBack: () => void}) {
  const {colors, metrics} = useTheme();
  const api = useApi();
  const notify = useUndoBar();
  const [phase, setPhase] = useState<'idle' | 'preparing' | 'ready'>('idle');
  const pad = {paddingHorizontal: metrics.screenPadding};
  return (
    <View style={[styles.root, {backgroundColor: colors.paper}]}>
      <ScreenHeader title={e.title} onBack={onBack} />
      <View style={[pad, styles.flex]}>
        <Text variant="body" color="inkMuted">
          {e.body}
        </Text>
        {phase === 'preparing' ? (
          <View testID="export-preparing" style={styles.progress}>
            <View style={[styles.track, {backgroundColor: colors.hairline}]}>
              <View style={[styles.fill, {backgroundColor: colors.accent}]} />
            </View>
            <Text variant="body" style={styles.gapSm}>
              {e.preparing}
            </Text>
          </View>
        ) : null}
        {phase === 'ready' ? (
          <View testID="export-ready" style={[styles.row, styles.progress]}>
            <Icon name="check" color="ok" />
            <Text variant="bodyLarge" style={styles.readyText}>
              {e.ready}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={[pad, styles.footer]}>
        {phase === 'ready' ? (
          <Button
            testID="export-save"
            label={e.save}
            onPress={() => {
              // On real data the export is a text file handed to the
              // phone's share sheet, which offers "Save to Files".
              const file = api.exportFile?.();
              if (!file) {
                notify({text: strings.notBuilt(e.save)});
                return;
              }
              Share.share({title: e.fileTitle, message: file}).catch(() =>
                notify({text: strings.actionFailed}),
              );
            }}
          />
        ) : (
          <Button
            testID="export-prepare"
            label={e.prepare}
            disabled={phase === 'preparing'}
            onPress={() => {
              setPhase('preparing');
              api
                .prepareExport()
                .then(() => setPhase('ready'))
                .catch(() => {
                  setPhase('idle');
                  notify({text: strings.actionFailed});
                });
            }}
          />
        )}
      </View>
    </View>
  );
}

const d = strings.set.del;
/** `manual`: the app could not switch it off; the user dials the code. */
type OffState = Record<ForwardCondition, 'idle' | 'running' | 'off' | 'manual'>;

type DeleteProps = {
  onBack: () => void;
  /** A linked parent's name, when deleting ends a family link. */
  parentName?: string;
  /** The account is gone and forwarding is off: leave the app's signed-in area. */
  onDeleted: () => void;
};

/**
 * Delete your account (P-58): on screen only, never by voice. The
 * consequences come before the confirmation, the confirmation is typed, and
 * forwarding is switched off so the phone is left ringing normally (US-ACC-7).
 */
export function DeleteAccountScreen({
  onBack,
  parentName,
  onDeleted,
}: DeleteProps) {
  const {colors, metrics, scheme} = useTheme();
  const api = useApi();
  const notify = useUndoBar();
  const [typed, setTyped] = useState('');
  const [off, setOff] = useState<OffState | null>(null);
  const [finished, setFinished] = useState(false);
  const [copied, setCopied] = useState(false);
  const pad = {paddingHorizontal: metrics.screenPadding};
  const root = [styles.root, {backgroundColor: colors.paper}];

  const run = async () => {
    let current: OffState = {
      busy: 'idle',
      no_answer: 'idle',
      unreachable: 'idle',
    };
    setOff(current);
    try {
      await api.deleteAccount();
      for (const c of conditions) {
        current = {...current, [c]: 'running'};
        setOff(current);
        const done = await api.deactivateForwarding(c);
        current = {...current, [c]: done ? 'off' : 'manual'};
        setOff(current);
      }
      setFinished(true);
    } catch {
      setOff(null);
      notify({text: strings.actionFailed});
    }
  };

  const byHand = off ? conditions.some(c => off[c] === 'manual') : false;

  if (off) {
    return (
      <View style={root}>
        <ScreenHeader title={d.turningOff} />
        <View style={[pad, styles.flex]}>
          <View
            testID="forwarding-off"
            style={{
              borderWidth: 1,
              borderColor: colors.hairline,
              borderRadius: metrics.radiusCard,
              backgroundColor: colors.surface,
            }}>
            {conditions.map((c, i) => (
              <View
                key={c}
                testID={`off-${c}`}
                style={[
                  styles.offRow,
                  {
                    paddingHorizontal: metrics.cardPadding,
                    borderTopWidth: i === 0 ? 0 : 1,
                    borderTopColor: colors.hairline,
                  },
                ]}>
                {off[c] === 'off' ? (
                  <Icon name="check" color="ok" />
                ) : (
                  <View
                    style={[
                      styles.ring,
                      {
                        borderColor:
                          off[c] === 'running'
                            ? colors.accent
                            : colors.inkFaint,
                        borderWidth: off[c] === 'running' ? 4 : 2,
                      },
                    ]}
                  />
                )}
                <Text variant="bodyLarge" style={styles.offLabel}>
                  {strings.onb.fwd.condition[c]}
                </Text>
                {off[c] === 'off' ? (
                  <Text variant="label" color="ok">
                    {d.off}
                  </Text>
                ) : null}
                {off[c] === 'manual' ? (
                  <Text variant="label" color="attention">
                    {d.dialYourself}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
          {finished && !byHand ? (
            <Text variant="bodyLarge" style={styles.finished}>
              {d.finished}
            </Text>
          ) : null}
          {finished && byHand ? (
            <View testID="forwarding-off-manual" style={styles.finished}>
              <Text variant="bodyLarge">
                {d.finishedManual(FORWARDING_OFF_CODE)}
              </Text>
              <View style={styles.gapLg}>
                <Button
                  testID="off-copy"
                  kind="outline"
                  label={copied ? d.copied : d.copyCode}
                  onPress={() => {
                    Clipboard.setStringAsync(FORWARDING_OFF_CODE)
                      .then(() => setCopied(true))
                      .catch(() => notify({text: strings.actionFailed}));
                  }}
                />
              </View>
            </View>
          ) : null}
        </View>
        {finished ? (
          <View style={[pad, styles.footer]}>
            <Button testID="delete-close" label={d.close} onPress={onDeleted} />
          </View>
        ) : null}
      </View>
    );
  }

  const ready = typed.trim() === d.word;
  return (
    <View style={root}>
      <ScreenHeader title={d.title} onBack={onBack} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[pad, styles.list]}>
        <View
          testID="delete-consequences"
          style={{
            padding: metrics.cardPadding,
            borderWidth: 1,
            borderColor: colors.danger,
            borderRadius: metrics.radiusCard,
            backgroundColor: colors.surface,
          }}>
          {d.consequences(parentName).map(line => (
            <View key={line} style={styles.consequence}>
              <Icon name="x" size={16} color="danger" />
              <Text variant="body" style={styles.consequenceText}>
                {line}
              </Text>
            </View>
          ))}
        </View>
        <TextInput
          testID="delete-input"
          accessibilityLabel={d.typeToConfirm}
          placeholder={d.typeToConfirm}
          placeholderTextColor={colors.inkFaint}
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="characters"
          autoCorrect={false}
          inputAccessoryViewID={KEYBOARD_DONE_ID}
          style={[
            styles.field,
            {
              color: colors.ink,
              fontFamily: fontFamily('latin', '400'),
              borderRadius: metrics.radiusControl,
              backgroundColor: colors.surfaceSunken,
              borderColor: colors.hairline,
              borderWidth: scheme === 'dark' ? 1 : 0,
            },
          ]}
        />
        <View style={styles.gapLg}>
          <Button
            testID="delete-confirm"
            danger
            label={d.confirm}
            disabled={!ready}
            onPress={run}
          />
        </View>
        <Button
          testID="delete-keep"
          kind="text"
          label={d.keep}
          onPress={onBack}
        />
      </ScrollView>
      <KeyboardDone />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},
  row: {flexDirection: 'row', alignItems: 'center'},
  list: {paddingBottom: 48},
  footer: {paddingTop: 12, paddingBottom: 28},
  progress: {marginTop: 32},
  track: {height: 4, borderRadius: 2, overflow: 'hidden'},
  fill: {width: '40%', height: 4},
  gapSm: {marginTop: 8},
  gapLg: {marginTop: 16},
  readyText: {marginLeft: 12},
  consequence: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 6,
  },
  consequenceText: {flex: 1, marginLeft: 10},
  field: {height: 56, marginTop: 24, paddingHorizontal: 16, fontSize: 17},
  offRow: {minHeight: 64, flexDirection: 'row', alignItems: 'center'},
  offLabel: {flex: 1, marginLeft: 12},
  ring: {width: 20, height: 20, borderRadius: 10, margin: 2},
  finished: {marginTop: 24},
});
