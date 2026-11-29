import React, {useState} from 'react';
import {Platform, StyleSheet, View} from 'react-native';
import {
  iosWifiCallingSteps,
  openWifiCallingSettings,
  wifiCallingPath,
} from '../lib/wifiCalling';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Button} from './Button';
import {Sheet} from './Sheet';
import {Text} from './Text';
import {useUndoBar} from './UndoBar';

/**
 * "Switch off Wi-Fi calling first", with a way to the switch.
 *
 * Android can open the Wi-Fi calling screen directly. iOS cannot: an app
 * may open Settings but not choose the page, so on an iPhone the link
 * first shows the steps to follow and then opens Settings.
 */
export function WifiCallingNotice({os = Platform.OS}: {os?: string}) {
  const {colors, metrics} = useTheme();
  const notify = useUndoBar();
  const s = strings.onb.fwd;
  const [stepsOpen, setStepsOpen] = useState(false);

  const open = () => {
    openWifiCallingSettings(os)
      .then(where => {
        if (!where) {
          notify({text: `${s.settingsFailed} ${wifiCallingPath(os)}`});
        }
      })
      .catch(() => {});
  };

  return (
    <View
      testID="wifi-notice"
      style={[
        styles.card,
        {
          padding: metrics.cardPadding,
          borderRadius: metrics.radiusCard,
          backgroundColor: colors.attentionWash,
        },
      ]}>
      <Text variant="body">{s.wifi}</Text>
      <Text variant="caption" color="inkMuted" style={styles.path}>
        {wifiCallingPath(os)}
      </Text>
      <Text
        testID="fwd-open-settings"
        variant="body"
        weight="500"
        color="accent"
        accessibilityRole="link"
        style={styles.link}
        onPress={os === 'ios' ? () => setStepsOpen(true) : open}>
        {s.openSettings}
      </Text>
      <Sheet
        visible={stepsOpen}
        onClose={() => setStepsOpen(false)}
        testID="wifi-steps">
        <Text variant="headline">{s.iosTitle}</Text>
        <View style={styles.steps}>
          {iosWifiCallingSteps.map((step, i) => (
            <View key={step} style={styles.step}>
              <Text variant="label" color="accent" tabular style={styles.num}>
                {String(i + 1)}
              </Text>
              <Text variant="body" style={styles.flex}>
                {step}
              </Text>
            </View>
          ))}
        </View>
        <Button
          testID="wifi-open"
          label={s.iosOpen}
          onPress={() => {
            setStepsOpen(false);
            open();
          }}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  card: {marginTop: 16, marginBottom: 16},
  path: {marginTop: 4},
  link: {marginTop: 8, paddingVertical: 6},
  steps: {marginTop: 12, marginBottom: 16},
  step: {flexDirection: 'row', paddingVertical: 6},
  num: {width: 24, marginTop: 2},
});
