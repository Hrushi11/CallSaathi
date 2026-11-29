import {Linking, Platform} from 'react-native';

/** Where the Wi-Fi calling switch lives, in words, for when a link can't land on it. */
export function wifiCallingPath(os: string = Platform.OS): string {
  return os === 'ios'
    ? 'Settings → Mobile Service → Wi-Fi Calling'
    : 'Settings → Network & internet → SIMs → Wi-Fi calling';
}

/**
 * Opens the phone's settings as close to the Wi-Fi calling switch as the
 * platform allows, trying the most specific place first.
 *
 * Android has a settings screen for Wi-Fi calling on most phones, then the
 * mobile-network screen as a fallback. iOS gives apps no supported way to
 * open a particular settings page: the mobile-service page is tried, and
 * failing that the app's own settings page, from which the user goes back
 * one level. Returns where it landed, or null if nothing could be opened.
 */
export async function openWifiCallingSettings(
  os: string = Platform.OS,
): Promise<'wifi_calling' | 'mobile_network' | 'settings' | null> {
  if (os === 'android') {
    const intents: [string, 'wifi_calling' | 'mobile_network'][] = [
      ['android.settings.WIFI_CALLING_SETTINGS', 'wifi_calling'],
      ['android.settings.NETWORK_OPERATOR_SETTINGS', 'mobile_network'],
      ['android.settings.DATA_ROAMING_SETTINGS', 'mobile_network'],
    ];
    for (const [action, where] of intents) {
      try {
        await Linking.sendIntent(action);
        return where;
      } catch {
        // This phone doesn't have that screen; try the next one.
      }
    }
  } else if (os === 'ios') {
    try {
      await Linking.openURL('App-Prefs:MOBILE_DATA_SETTINGS_ID');
      return 'mobile_network';
    } catch {
      // Not allowed on this iOS version; fall through to the app's page.
    }
  }
  try {
    await Linking.openSettings();
    return 'settings';
  } catch {
    return null;
  }
}
