import React, {createContext, useContext} from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Icon} from '../../components/Icon';
import {KeyboardDone} from '../../components/KeyboardDone';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';

type Props = {
  /** Shows a back chevron at the top left. */
  onBack?: () => void;
  /** Scrollable content. */
  children: React.ReactNode;
  /** Pinned to the bottom with 20dp padding: the primary action lives here. */
  footer?: React.ReactNode;
  /** Centre the content vertically (test call, done). */
  centered?: boolean;
  /** The step has a text field: show the iOS keyboard's Done bar. */
  hasInput?: boolean;
  testID?: string;
};

/** Something shown under the top bar of every step, e.g. the resume strip. */
export const StepBanner = createContext<React.ReactNode>(null);

/** The frame every setup step shares: optional back, content, pinned actions. */
export function StepLayout({
  onBack,
  children,
  footer,
  centered,
  hasInput,
  testID,
}: Props) {
  const {colors, metrics} = useTheme();
  const insets = useSafeAreaInsets();
  const banner = useContext(StepBanner);
  // The pinned action must stay above the keyboard, never under it.
  return (
    <KeyboardAvoidingView
      testID={testID}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[
        styles.root,
        {backgroundColor: colors.paper, paddingTop: insets.top},
      ]}>
      <View style={styles.bar}>
        {onBack ? (
          <Pressable
            testID="step-back"
            accessibilityRole="button"
            accessibilityLabel={strings.detail.back}
            onPress={onBack}
            style={styles.back}>
            <Icon name="back" />
          </Pressable>
        ) : null}
      </View>
      {banner}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          centered ? styles.centered : null,
          {paddingHorizontal: metrics.screenPadding},
        ]}>
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={{
            paddingHorizontal: metrics.screenPadding,
            paddingTop: 12,
            paddingBottom: insets.bottom + 20,
          }}>
          {footer}
        </View>
      ) : null}
      {hasInput ? <KeyboardDone /> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  bar: {height: 48, paddingHorizontal: 8, justifyContent: 'center'},
  back: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center'},
  content: {flexGrow: 1, paddingBottom: 24},
  centered: {justifyContent: 'center', alignItems: 'center'},
});
