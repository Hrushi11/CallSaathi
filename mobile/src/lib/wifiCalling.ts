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
 * open a particular settings page: the Mobile Service page is tried, and failing
 * that the app's own settings page. Because iOS cannot be relied on to
 * land on the switch, the iPhone flow shows `wifiCallingSteps` first.
 * Returns where it landed, or null if nothing could be opened.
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
      // The Mobile Service page of Settings, where the Wi-Fi Calling row
      // is. This address is undocumented: on some iOS versions it opens
      // Settings at its first page, and there is no way to tell from here
      // which happened.
      await Linking.openURL(iosSettingsLinks[0]);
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

/**
 * Unofficial addresses for iOS Settings pages, best guess first. Apple
 * documents none of them and they change between iOS versions, so which
 * one lands on Mobile Service can only be found by trying them on a phone.
 * The first is the one the app uses; the development menu lists them all.
 */
export const iosSettingsLinks = [
  'App-prefs:root=MOBILE_DATA_SETTINGS_ID',
  'App-prefs:root=MOBILE_DATA_SETTINGS_ID&path=WIFI_CALLING',
  'prefs:root=MOBILE_DATA_SETTINGS_ID',
  'App-prefs:MOBILE_DATA_SETTINGS_ID&path=WIFI_CALLING',
  'App-prefs:root=Phone&path=WIFI_CALLING',
  'App-prefs:com.apple.mobilephone',
];

/**
 * The way to the switch on an iPhone, step by step. An app cannot open
 * that screen directly, so the steps are shown before Settings is opened.
 */
export const iosWifiCallingSteps = [
  'Tap “Open Settings” below.',
  'If Settings opens on Mobile Service, tap Wi-Fi Calling. If it opens anywhere else, go back to the main Settings list, tap Mobile Service, then Wi-Fi Calling.',
  'Switch off “Wi-Fi Calling on This iPhone”.',
  'Come back to this app.',
];
