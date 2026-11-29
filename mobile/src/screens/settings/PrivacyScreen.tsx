import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {ConsentChoices, Retention} from '../../api/types';
import {Button} from '../../components/Button';
import {
  Chips,
  Group,
  Row,
  SectionLabel,
  SwitchRow,
} from '../../components/SettingsBits';
import {Sheet} from '../../components/Sheet';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {SettingsFrame, useSettings} from './useSettings';

const s = strings.set.privacy;
const retentionOptions: {value: Retention; label: string}[] = [
  {value: 0, label: s.dontKeep},
  {value: 7, label: s.days(7)},
  {value: 30, label: s.days(30)},
  {value: 90, label: s.days(90)},
];
const choiceKeys = ['contacts', 'calendar', 'family', 'improve'] as const;

type Props = {
  onBack: () => void;
  onExport: () => void;
  onDeleteAccount: () => void;
};

/**
 * Privacy and recordings (P-55): the control the product's trust rests on.
 * The longest retention is never badged "recommended", and choosing to keep
 * nothing says exactly what is lost before it takes effect (US-PRV-10).
 */
export function PrivacyScreen({onBack, onExport, onDeleteAccount}: Props) {
  const {colors, metrics} = useTheme();
  const api = useApi();
  const notify = useUndoBar();
  const {state, save, reload} = useSettings();
  const [confirmZero, setConfirmZero] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <SettingsFrame
      title={strings.you.privacy}
      onBack={onBack}
      state={state}
      reload={reload}>
      {settings => {
        const setChoice = (key: keyof ConsentChoices, value: boolean) =>
          save({choices: {...settings.choices, [key]: value}});
        return (
          <>
            <SectionLabel>{s.keepRecordings}</SectionLabel>
            <Chips
              testIDPrefix="audio"
              options={retentionOptions}
              selected={settings.audioRetention}
              onSelect={value => {
                if (value === 0 && settings.audioRetention !== 0) {
                  setConfirmZero(true);
                } else {
                  save({audioRetention: value});
                }
              }}
            />
            <Text testID="audio-consequence" variant="caption" color="inkMuted">
              {settings.audioRetention === 0
                ? s.lostAudio
                : s.keptAudio(settings.audioRetention)}
            </Text>

            <SectionLabel>{s.transcripts}</SectionLabel>
            <Chips
              testIDPrefix="text"
              options={retentionOptions}
              selected={settings.transcriptRetention}
              onSelect={value => save({transcriptRetention: value})}
            />
            <Text testID="text-consequence" variant="caption" color="inkMuted">
              {settings.transcriptRetention === 0
                ? s.lostText
                : s.keptText(settings.transcriptRetention)}
            </Text>

            <SectionLabel>{s.yourChoices}</SectionLabel>
            <Group>
              {choiceKeys.map((key, i) => {
                const [label, why] = strings.onb.consent.choice[key];
                return (
                  <SwitchRow
                    key={key}
                    testID={`choice-${key}`}
                    first={i === 0}
                    label={label}
                    caption={why || undefined}
                    value={settings.choices[key]}
                    onChange={v => setChoice(key, v)}
                  />
                );
              })}
            </Group>

            <View
              style={[
                styles.promise,
                {
                  padding: metrics.cardPadding,
                  borderRadius: metrics.radiusCard,
                  backgroundColor: colors.okWash,
                },
              ]}>
              <Text variant="body">{s.promise}</Text>
            </View>

            <SectionLabel>{s.yourData}</SectionLabel>
            <Group>
              <Row
                testID="privacy-export"
                first
                label={s.export}
                onPress={onExport}
              />
              <Row
                testID="privacy-delete-recordings"
                label={s.deleteRecordings}
                onPress={() => setConfirmDelete(true)}
              />
              <Row
                testID="privacy-delete-account"
                label={s.deleteAccount}
                tone="danger"
                onPress={onDeleteAccount}
              />
            </Group>

            <View style={styles.gap} />
            <Group>
              <Row
                testID="privacy-write"
                first
                label={s.write}
                caption={s.replyTime}
                onPress={() => notify({text: strings.notBuilt(s.write)})}
              />
            </Group>

            <Sheet
              visible={confirmZero}
              onClose={() => setConfirmZero(false)}
              testID="zero-sheet">
              <Text variant="headline">{s.confirmZeroTitle}</Text>
              <Text variant="body" color="inkMuted" style={styles.sheetBody}>
                {s.lostAudio}
              </Text>
              <Button
                testID="zero-confirm"
                label={s.confirmZero}
                onPress={() => {
                  setConfirmZero(false);
                  save({audioRetention: 0});
                }}
              />
              <Button
                kind="text"
                tone="inkMuted"
                label={strings.cancel}
                onPress={() => setConfirmZero(false)}
              />
            </Sheet>

            <Sheet
              visible={confirmDelete}
              onClose={() => setConfirmDelete(false)}
              testID="delete-recordings-sheet">
              <Text variant="headline">{s.deleteRecordings}</Text>
              <Text variant="body" color="inkMuted" style={styles.sheetBody}>
                {s.deleteRecordingsBody}
              </Text>
              <Button
                testID="delete-recordings-confirm"
                danger
                label={s.deleteRecordings}
                onPress={() => {
                  setConfirmDelete(false);
                  api
                    .deleteRecordings()
                    .then(() => notify({text: s.recordingsDeleted}))
                    .catch(() => notify({text: strings.actionFailed}));
                }}
              />
              <Button
                kind="text"
                tone="inkMuted"
                label={strings.cancel}
                onPress={() => setConfirmDelete(false)}
              />
            </Sheet>
          </>
        );
      }}
    </SettingsFrame>
  );
}

const styles = StyleSheet.create({
  promise: {marginTop: 24},
  gap: {height: 16},
  sheetBody: {marginTop: 8, marginBottom: 16},
});
