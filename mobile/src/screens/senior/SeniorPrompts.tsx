import React from 'react';
import {Linking, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {SeniorPrompt} from '../../api/types';
import {usePlayback} from '../../components/AudioProvider';
import {BigButton} from '../../components/BigButton';
import {Icon} from '../../components/Icon';
import {Text} from '../../components/Text';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';

type Props = {
  prompt: SeniorPrompt;
  /** `choice` is the key of the button pressed. */
  onAnswer: (choice: string) => void;
};

function Frame({
  children,
  testID,
}: {
  children: React.ReactNode;
  testID: string;
}) {
  const {colors, metrics} = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      testID={testID}
      accessibilityViewIsModal
      style={[
        styles.root,
        {
          backgroundColor: colors.paper,
          paddingTop: insets.top + 32,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: metrics.screenPadding,
        },
      ]}>
      {children}
    </View>
  );
}

/**
 * The senior's scam alert (P-50), the most carefully designed screen in
 * the product. A tick, not a warning; no red anywhere; the resolution
 * first; and no decision to make, because the block already happened.
 */
function ScamAlert({
  prompt,
  onAnswer,
}: {
  prompt: Extract<SeniorPrompt, {kind: 'scam'}>;
  onAnswer: Props['onAnswer'];
}) {
  const audio = usePlayback(`senior-${prompt.id}`, prompt.audio);
  const s = strings.senior;
  return (
    <Frame testID="senior-scam">
      <View style={styles.top}>
        <Icon name="check" size={72} color="ok" />
        <Text
          variant="display"
          align="center"
          style={styles.gapXl}
          accessibilityLiveRegion="assertive">
          {prompt.text}
        </Text>
        <Text variant="title" color="ok" align="center" style={styles.gapLg}>
          {prompt.reassurance}
        </Text>
      </View>
      <BigButton
        testID="senior-hear-again"
        icon="play"
        label={s.hearAgain}
        onPress={audio.toggle}
      />
      <View style={styles.gap} />
      <BigButton
        testID="senior-call-guardian"
        kind="accent"
        icon="phone"
        label={s.call(prompt.guardian.name)}
        onPress={() => {
          Linking.openURL(`tel:${prompt.guardian.number}`).catch(() => {});
          onAnswer('call');
        }}
      />
    </Frame>
  );
}

/**
 * Every full-screen card shown to the senior: consent (P-46), the scam
 * alert (P-50), announcing a caller (P-51) and notices (P-52). Each is
 * spoken aloud as it appears and never stacks with another.
 */
export function SeniorPromptView({prompt, onAnswer}: Props) {
  const s = strings.senior;
  switch (prompt.kind) {
    case 'scam':
      return <ScamAlert prompt={prompt} onAnswer={onAnswer} />;
    case 'consent':
      return (
        <Frame testID="senior-consent">
          <View style={styles.top}>
            <Text variant="title" align="center" accessibilityRole="header">
              {prompt.title}
            </Text>
            <Text variant="bodyLarge" align="center" style={styles.gapLg}>
              {prompt.body}
            </Text>
          </View>
          <BigButton
            testID="consent-yes"
            kind="accent"
            label={s.consentYes}
            onPress={() => onAnswer('yes')}
          />
          <View style={styles.gap} />
          <BigButton
            testID="consent-no"
            label={s.consentNo}
            onPress={() => onAnswer('no')}
          />
          <Text variant="body" align="center" style={styles.gapMd}>
            {s.consentNote}
          </Text>
        </Frame>
      );
    case 'announce':
      return (
        <Frame testID="senior-announce">
          <View style={styles.top}>
            <Text variant="title" align="center" accessibilityRole="header">
              {prompt.text}
            </Text>
          </View>
          <BigButton
            testID="announce-connect"
            kind="accent"
            label={s.putThrough}
            onPress={() => onAnswer('connect')}
          />
          <View style={styles.gap} />
          <BigButton
            testID="announce-not-now"
            label={s.notNow}
            onPress={() => onAnswer('not_now')}
          />
          <View style={styles.gapLg} />
          <BigButton
            testID="announce-always"
            quiet
            label={prompt.always}
            onPress={() => onAnswer('always')}
          />
        </Frame>
      );
    case 'notice':
      return (
        <Frame testID="senior-notice">
          <View style={styles.top}>
            <Icon name={prompt.icon} size={56} color="accent" />
            <Text
              variant="title"
              align="center"
              accessibilityRole="header"
              style={styles.gapXl}>
              {prompt.title}
            </Text>
            <Text variant="bodyLarge" align="center" style={styles.gapMd}>
              {prompt.body}
            </Text>
          </View>
          <BigButton
            testID="notice-primary"
            kind="accent"
            label={prompt.primary.label}
            onPress={() => onAnswer(prompt.primary.key)}
          />
          {prompt.secondary ? (
            <>
              <View style={styles.gap} />
              <BigButton
                testID="notice-secondary"
                quiet
                label={prompt.secondary.label}
                onPress={() => onAnswer(prompt.secondary?.key ?? '')}
              />
            </>
          ) : null}
        </Frame>
      );
  }
}

const styles = StyleSheet.create({
  root: {flex: 1},
  top: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  gap: {height: 16},
  gapMd: {marginTop: 16},
  gapLg: {marginTop: 24},
  gapXl: {marginTop: 32},
});
