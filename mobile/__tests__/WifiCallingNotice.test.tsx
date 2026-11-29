import {fireEvent, screen, waitFor} from '@testing-library/react-native';
import React from 'react';
import {Linking} from 'react-native';
import {createMockClient} from '../src/api/mock';
import {WifiCallingNotice} from '../src/components/WifiCallingNotice';
import {renderScreen} from '../test-utils/render';

const client = createMockClient('healthy', 0);

beforeEach(() => jest.restoreAllMocks());

describe('WifiCallingNotice', () => {
  it('iPhone: shows the steps first, because Settings cannot be opened at the switch', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderScreen(<WifiCallingNotice os="ios" />, client);
    expect(
      screen.getByText('Settings → Mobile Service → Wi-Fi Calling'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('fwd-open-settings'));
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByText('Switching off Wi-Fi calling')).toBeTruthy();
    expect(
      screen.getByText('Switch off “Wi-Fi Calling on This iPhone”.'),
    ).toBeTruthy();
    expect(
      screen.getByText(/tap Mobile Service, then Wi-Fi Calling/),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('wifi-open'));
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
  });

  it('Android: opens the Wi-Fi calling screen straight away', async () => {
    const intent = jest
      .spyOn(Linking, 'sendIntent')
      .mockResolvedValue(undefined);
    await renderScreen(<WifiCallingNotice os="android" />, client);
    await fireEvent.press(screen.getByTestId('fwd-open-settings'));
    await waitFor(() =>
      expect(intent).toHaveBeenCalledWith(
        'android.settings.WIFI_CALLING_SETTINGS',
      ),
    );
    expect(screen.queryByText('Switching off Wi-Fi calling')).toBeNull();
  });

  it('says where to go when settings cannot be opened at all', async () => {
    jest.spyOn(Linking, 'sendIntent').mockRejectedValue(new Error('no'));
    jest.spyOn(Linking, 'openSettings').mockRejectedValue(new Error('no'));
    await renderScreen(<WifiCallingNotice os="android" />, client);
    await fireEvent.press(screen.getByTestId('fwd-open-settings'));
    expect(
      await screen.findByText(/^I couldn’t open settings\. Go there yourself:/),
    ).toBeTruthy();
  });
});
