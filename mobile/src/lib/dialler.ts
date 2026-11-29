import {Linking} from 'react-native';

/**
 * Opens the phone's dialler with a code typed in, ready for the user to
 * press call. Android does this for any code. iOS refuses numbers that
 * contain * or #, to stop apps dialling service codes, so there this
 * usually fails and the caller should offer copy-and-paste. Returns
 * whether the dialler opened.
 */
export async function openDialler(code: string): Promise<boolean> {
  const url = `tel:${encodeURIComponent(code)}`;
  try {
    if (!(await Linking.canOpenURL(url))) {
      return false;
    }
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
