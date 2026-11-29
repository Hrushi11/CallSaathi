import React, {useCallback, useState} from 'react';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useApi} from '../../api/ApiProvider';
import {ScamAlert} from '../../api/types';
import {usePlayback} from '../../components/AudioProvider';
import {Button} from '../../components/Button';
import {Icon} from '../../components/Icon';
import {Sheet} from '../../components/Sheet';
import {Text} from '../../components/Text';
import {formatDayTime} from '../../lib/format';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {SANCHAR_SAATHI_URL} from '../calls/useCallActions';

type Props = {alert: ScamAlert; onClose: () => void};

/**
 * The guardian's scam alert (P-43). Unlike the senior's, this one should
 * feel urgent, because the guardian can act: calling the parent is the
 * primary action and the first in the tap order.
 */
export function GuardianAlert({alert, onClose}: Props) {
  const {colors, metrics} = useTheme();
  const insets = useSafeAreaInsets();
  const s = strings.fam.alert;
  const audio = usePlayback(`alert-${alert.id}`, alert.audio);
  const [saidOpen, setSaidOpen] = useState(false);
  const pad = {paddingHorizontal: metrics.screenPadding};
  const open = (url: string) => {
    Linking.openURL(url).catch(() => {});
  };
  return (
    <View
      testID="guardian-alert"
      style={[styles.root, {backgroundColor: colors.paper}]}>
      <View
        style={[
          styles.header,
          pad,
          {paddingTop: insets.top + 12, backgroundColor: colors.dangerWash},
        ]}>
        <Icon name="shield-alert" color="danger" />
        <View style={styles.headerText}>
          <Text variant="headline" accessibilityRole="header">
            {s.title}
          </Text>
          <Text variant="caption" color="inkMuted" tabular>
            {`${alert.name} · ${formatDayTime(alert.at)}`}
          </Text>
        </View>
        <Pressable
          testID="alert-close"
          accessibilityRole="button"
          accessibilityLabel={s.close}
          onPress={onClose}
          style={styles.close}>
          <Icon name="x" color="inkMuted" />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={[pad, styles.body]}>
        <Text variant="bodyLarge">{alert.text}</Text>
        <View
          style={[
            styles.safe,
            {
              padding: metrics.cardPadding,
              borderRadius: metrics.radiusCard,
              backgroundColor: colors.okWash,
            },
          ]}>
          <Text variant="body">{s.safe(alert.name)}</Text>
        </View>
        <Text variant="caption" color="inkMuted" style={styles.only}>
          {s.onlyThis(alert.name)}
        </Text>
      </ScrollView>
      <View style={[pad, {paddingBottom: insets.bottom + 20}]}>
        <Button
          testID="alert-call"
          label={strings.family.call(alert.name)}
          onPress={() => open(`tel:${alert.number}`)}
        />
        <View style={styles.pair}>
          <View style={styles.flex}>
            <Button
              testID="alert-hear"
              kind="outline"
              label={audio.playing ? strings.calls.pause : s.hear}
              disabled={!audio.available}
              onPress={audio.toggle}
            />
          </View>
          <View style={styles.gap} />
          <View style={styles.flex}>
            <Button
              testID="alert-said"
              kind="outline"
              label={s.whatSaid}
              onPress={() => setSaidOpen(true)}
            />
          </View>
        </View>
        <Button
          testID="alert-report"
          kind="outline"
          label={`${strings.detail.reportSanchar} ›`}
          onPress={() => open(SANCHAR_SAATHI_URL)}
        />
      </View>
      <Sheet
        visible={saidOpen}
        onClose={() => setSaidOpen(false)}
        testID="alert-said-sheet">
        <Text variant="label" color="inkMuted">
          {strings.detail.theyClaimed}
        </Text>
        <Text variant="bodyLarge">{alert.claimed}</Text>
        <Text variant="label" color="inkMuted" style={styles.asked}>
          {strings.detail.theyAskedFor}
        </Text>
        <Text variant="bodyLarge">{alert.askedFor}</Text>
      </Sheet>
    </View>
  );
}

/** Raises the alert over the app when one arrives that has not been seen. */
export function GuardianAlertHost() {
  const api = useApi();
  const fetcher = useCallback(() => api.getFamilyAlert(), [api]);
  const {state, setState} = useLoad(fetcher);
  const alert = state.phase === 'ready' ? state.data : null;
  if (!alert) {
    return null;
  }
  const close = () => {
    setState({phase: 'ready', data: null});
    api.dismissFamilyAlert(alert.id).catch(() => {});
  };
  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}>
      <GuardianAlert alert={alert} onClose={close} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},
  gap: {width: 8},
  header: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 12,
  },
  headerText: {flex: 1, marginLeft: 12},
  close: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {paddingTop: 24, paddingBottom: 24},
  safe: {marginTop: 16},
  only: {marginTop: 12},
  pair: {flexDirection: 'row', marginVertical: 8},
  asked: {marginTop: 16},
});
