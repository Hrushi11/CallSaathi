import {Linking} from 'react-native';
import {openWifiCallingSettings, wifiCallingPath} from '../src/lib/wifiCalling';

const sendIntent = jest.spyOn(Linking, 'sendIntent');
const openURL = jest.spyOn(Linking, 'openURL');
const openSettings = jest.spyOn(Linking, 'openSettings');

beforeEach(() => {
  jest.resetAllMocks();
  openSettings.mockResolvedValue(undefined);
});

describe('openWifiCallingSettings', () => {
  it('Android: opens the Wi-Fi calling screen when the phone has one', async () => {
    sendIntent.mockResolvedValue(undefined);
    expect(await openWifiCallingSettings('android')).toBe('wifi_calling');
    expect(sendIntent).toHaveBeenCalledWith(
      'android.settings.WIFI_CALLING_SETTINGS',
    );
    expect(openSettings).not.toHaveBeenCalled();
  });

  it('Android: falls back to the mobile-network screen', async () => {
    sendIntent.mockRejectedValueOnce(new Error('no such activity'));
    sendIntent.mockResolvedValueOnce(undefined);
    expect(await openWifiCallingSettings('android')).toBe('mobile_network');
    expect(sendIntent).toHaveBeenCalledTimes(2);
  });

  it('Android: falls back to the settings app when no screen exists', async () => {
    sendIntent.mockRejectedValue(new Error('no such activity'));
    expect(await openWifiCallingSettings('android')).toBe('settings');
    expect(openSettings).toHaveBeenCalledTimes(1);
  });

  it('iOS: tries the Mobile Service page of Settings, then the app’s settings page', async () => {
    openURL.mockResolvedValueOnce(undefined);
    expect(await openWifiCallingSettings('ios')).toBe('mobile_network');
    expect(openURL).toHaveBeenCalledWith(
      'App-prefs:root=MOBILE_DATA_SETTINGS_ID',
    );
    openURL.mockRejectedValueOnce(new Error('not allowed'));
    expect(await openWifiCallingSettings('ios')).toBe('settings');
    expect(sendIntent).not.toHaveBeenCalled();
  });

  it('reports failure instead of throwing when nothing opens', async () => {
    openURL.mockRejectedValue(new Error('no'));
    openSettings.mockRejectedValue(new Error('no'));
    expect(await openWifiCallingSettings('ios')).toBeNull();
  });

  it('gives the path in words for each platform', () => {
    expect(wifiCallingPath('ios')).toBe(
      'Settings → Mobile Service → Wi-Fi Calling',
    );
    expect(wifiCallingPath('android')).toContain('Wi-Fi calling');
  });
});
