import React from 'react';
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Text} from './Text';

/** Give this to a TextInput's `inputAccessoryViewID` to get the Done bar. */
export const KEYBOARD_DONE_ID = 'keyboard-done';

/**
 * A "Done" bar above the keyboard on iOS. The iOS number pad has no return
 * key, so without this the only way to put the keyboard away is to tap
 * outside the field. Android keyboards have their own dismiss control.
 */
export function KeyboardDone() {
  const {colors} = useTheme();
  if (Platform.OS !== 'ios') {
    return null;
  }
  return (
    <InputAccessoryView nativeID={KEYBOARD_DONE_ID}>
      <View
        style={[
          styles.bar,
          {backgroundColor: colors.surface, borderTopColor: colors.hairline},
        ]}>
        <Pressable
          testID="keyboard-done"
          accessibilityRole="button"
          onPress={Keyboard.dismiss}
          hitSlop={8}
          style={styles.button}>
          <Text variant="bodyLarge" weight="600" color="accent">
            {strings.keyboardDone}
          </Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 44,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    borderTopWidth: 1,
  },
  button: {paddingHorizontal: 16, height: 44, justifyContent: 'center'},
});
