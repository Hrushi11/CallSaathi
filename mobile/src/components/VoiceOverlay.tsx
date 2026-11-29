import React, {useEffect, useState} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {VoiceOption, VoiceSession, VoiceState} from '../api/types';
import {maskNumber} from '../lib/format';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {motion} from '../theme/tokens';
import {Button} from './Button';
import {Icon} from './Icon';
import {BookingReadBack, TaskConfirmation} from './TaskCards';
import {Text} from './Text';

const BARS = 24;

/** True when the system asks for reduced motion. */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then(v => {
      if (live) {
        setReduced(v);
      }
    });
    return () => {
      live = false;
    };
  }, []);
  return reduced;
}

/** 24 bars. Moves while active unless motion is reduced; decoration only. */
function Waveform({active, color}: {active: boolean; color: string}) {
  const reduced = useReducedMotion();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!active || reduced) {
      return;
    }
    const id = setInterval(() => setTick(t => t + 1), 140);
    return () => clearInterval(id);
  }, [active, reduced]);
  return (
    <View
      style={styles.wave}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {Array.from({length: BARS}, (_, i) => {
        const h = 0.3 + (((i * 37 + tick * 53) % 17) / 17) * 0.7;
        return (
          <View
            key={i}
            style={{
              width: 2,
              height: 36 * (active ? h : 0.35),
              borderRadius: 1,
              backgroundColor: color,
            }}
          />
        );
      })}
    </View>
  );
}

function Dots({color}: {color: string}) {
  const reduced = useReducedMotion();
  const [on, setOn] = useState(0);
  useEffect(() => {
    if (reduced) {
      return;
    }
    const id = setInterval(() => setOn(n => (n + 1) % 3), 400);
    return () => clearInterval(id);
  }, [reduced]);
  return (
    <View style={styles.dots}>
      {[0, 1, 2].map(i => (
        <View
          key={i}
          style={[
            styles.dot,
            {backgroundColor: color, opacity: i === on ? 1 : 0.4},
          ]}
        />
      ))}
    </View>
  );
}

/** The mic at the centre of the overlay, in its listening, thinking or speaking form. */
export function VoiceOrb({
  mode,
  onPress,
  label,
}: {
  mode: 'listening' | 'thinking' | 'speaking';
  onPress?: () => void;
  label: string;
}) {
  const {colors} = useTheme();
  const reduced = useReducedMotion();
  const [pulse] = useState(() => new Animated.Value(1));
  const listening = mode === 'listening';

  useEffect(() => {
    if (!listening || reduced) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.96,
          duration: motion.micPulse / 2,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: motion.micPulse / 2,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [listening, reduced, pulse]);

  const size = listening ? 112 : 96;
  return (
    <Animated.View
      style={[
        styles.halo,
        {
          backgroundColor: listening ? colors.accentWash : 'transparent',
          transform: [{scale: pulse}],
        },
      ]}>
      <Pressable
        testID="voice-orb"
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={!onPress}
        onPress={onPress}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.accent,
        }}>
        {mode === 'thinking' ? (
          <Dots color={colors.accentInk} />
        ) : (
          <Waveform active color={colors.accentInk} />
        )}
      </Pressable>
    </Animated.View>
  );
}

/**
 * The read-back as a visual object (US-SET-3): one sentence as a headline,
 * several as a numbered list under "I heard" (P-11).
 */
export function ReadBack({
  lines,
  alwaysList,
}: {
  lines: string[];
  alwaysList?: boolean;
}) {
  const {colors, metrics} = useTheme();
  if (lines.length === 1 && !alwaysList) {
    return (
      <Text variant="headline" align="center" accessibilityLiveRegion="polite">
        {lines[0]}
      </Text>
    );
  }
  return (
    <View style={styles.stretch} accessibilityLiveRegion="polite">
      <Text variant="label" color="inkMuted" align="center">
        {strings.voice.iHeard}
      </Text>
      {lines.map((line, i) => (
        <View
          key={line}
          style={[
            styles.heard,
            {
              padding: metrics.cardPadding,
              borderRadius: metrics.radiusCard,
              borderColor: colors.hairline,
              backgroundColor: colors.surface,
            },
          ]}>
          <Text variant="label" color="accent" tabular style={styles.num}>
            {String(i + 1)}
          </Text>
          <Text variant="bodyLarge" style={styles.flex}>
            {line}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Exactly one clarifying question (P-11): up to four people to pick from,
 * and "Say it again" instead of a "none of these" row.
 */
export function Disambiguation({
  question,
  options,
  onChoose,
  onSayAgain,
}: {
  question: string;
  options: VoiceOption[];
  onChoose: (id: string) => void;
  onSayAgain: () => void;
}) {
  const {colors, metrics} = useTheme();
  return (
    <View style={styles.stretch}>
      <Text variant="title" accessibilityRole="header">
        {question}
      </Text>
      <View
        style={[
          styles.options,
          {
            borderRadius: metrics.radiusCard,
            borderColor: colors.hairline,
            backgroundColor: colors.surface,
          },
        ]}>
        {options.slice(0, 4).map((o, i) => (
          <Pressable
            key={o.id}
            testID={`option-${o.id}`}
            accessibilityRole="button"
            onPress={() => onChoose(o.id)}
            style={[
              styles.option,
              {
                paddingHorizontal: metrics.cardPadding,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: colors.hairline,
              },
            ]}>
            <View style={[styles.avatar, {backgroundColor: colors.accentWash}]}>
              <Text variant="bodyLarge" weight="600" color="accent">
                {o.name.charAt(0)}
              </Text>
            </View>
            <View style={styles.optionText}>
              <Text variant="bodyLarge">{o.name}</Text>
              <Text variant="caption" color="inkMuted" tabular>
                {maskNumber(o.number)}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
      <View style={styles.sayAgain}>
        <Button
          kind="text"
          label={strings.voice.tryAgain}
          onPress={onSayAgain}
        />
      </View>
    </View>
  );
}

type Props = {
  /** The overlay is shown while a session is set. */
  session: VoiceSession | null;
  onClose: () => void;
};

/**
 * The screen while the user and the agent talk (P-19). The read-back is a
 * visual object as well as audio, so a misheard confirmation can be read.
 */
export function VoiceOverlay({session, onClose}: Props) {
  const {colors, metrics} = useTheme();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<VoiceState>({
    phase: 'listening',
    transcript: '',
  });

  // "Type instead": the same sentence, typed, for when speaking is not
  // possible or the microphone was refused.
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!session) {
      return;
    }
    return session.subscribe(next => {
      if (next.phase === 'done') {
        onClose();
      } else {
        setState(next);
        if (next.phase !== 'listening') {
          setTyping(false);
          setTyped('');
        }
      }
    });
  }, [session, onClose]);

  if (!session) {
    return null;
  }

  let top: React.ReactNode = null;
  let middle: React.ReactNode = null;
  let bottom: React.ReactNode = null;

  switch (state.phase) {
    case 'listening':
    case 'thinking': {
      const listening = state.phase === 'listening';
      top =
        listening && typing ? (
          <TextInput
            testID="voice-type-input"
            accessibilityLabel={strings.voice.typeHere}
            placeholder={strings.voice.typeHere}
            placeholderTextColor={colors.inkFaint}
            value={typed}
            onChangeText={setTyped}
            autoFocus
            multiline
            blurOnSubmit
            returnKeyType="send"
            onSubmitEditing={() => session.sendText(typed)}
            style={[
              styles.typeInput,
              {
                color: colors.ink,
                borderColor: colors.hairline,
                backgroundColor: colors.surface,
              },
            ]}
          />
        ) : (
          <Text
            testID="voice-transcript"
            variant="headline"
            color={listening ? 'inkMuted' : 'ink'}
            align="center"
            numberOfLines={4}>
            {state.transcript}
          </Text>
        );
      middle = (
        <VoiceOrb
          mode={state.phase}
          label={strings.voice.tapToStop}
          onPress={listening ? () => session.stopListening() : undefined}
        />
      );
      bottom = listening ? (
        <View>
          <Text variant="label" color="inkMuted" align="center">
            {strings.voice.tapToStop}
          </Text>
          {typing ? null : (
            <Pressable
              testID="voice-type"
              accessibilityRole="button"
              onPress={() => setTyping(true)}
              style={styles.typeLink}>
              <Text variant="body" color="accent" align="center">
                {strings.voice.typeInstead}
              </Text>
            </Pressable>
          )}
        </View>
      ) : null;
      break;
    }
    case 'speaking':
      top = (
        <Text
          variant="bodyLarge"
          align="center"
          accessibilityLiveRegion="polite">
          {state.text}
        </Text>
      );
      middle = <VoiceOrb mode="speaking" label={strings.voice.stop} />;
      bottom = (
        <Pressable
          testID="voice-stop"
          accessibilityRole="button"
          onPress={onClose}
          style={[styles.pill, {borderColor: colors.hairline}]}>
          <Text variant="body" weight="500">
            {strings.voice.stop}
          </Text>
        </Pressable>
      );
      break;
    case 'confirming':
      top = <ReadBack lines={state.readBack} />;
      bottom = (
        <View style={styles.stretch}>
          <Button
            testID="voice-yes"
            label={strings.voice.yes}
            onPress={() => session.confirm(true)}
          />
          <View style={styles.gap} />
          <Button
            testID="voice-no"
            kind="outline"
            label={strings.voice.no}
            onPress={() => session.confirm(false)}
          />
        </View>
      );
      break;
    case 'confirmingTask':
    case 'confirmingBooking': {
      const task = state.phase === 'confirmingTask';
      top = task ? (
        <TaskConfirmation draft={state.draft} />
      ) : (
        <BookingReadBack
          chips={state.chips}
          onChange={() => session.confirm(false)}
        />
      );
      bottom = (
        <View style={styles.stretch}>
          <Button
            testID="voice-yes"
            label={task ? strings.taskConfirm.start : strings.booking.callThem}
            onPress={() => session.confirm(true)}
          />
          <View style={styles.gap} />
          <Button
            testID="voice-no"
            kind="outline"
            label={strings.taskConfirm.change}
            onPress={() => session.confirm(false)}
          />
        </View>
      );
      break;
    }
    case 'choosing':
      top = (
        <Disambiguation
          question={state.question}
          options={state.options}
          onChoose={id => session.choose(id)}
          onSayAgain={() => session.retry()}
        />
      );
      break;
    case 'error':
      top = (
        <Text
          variant="bodyLarge"
          color="inkMuted"
          align="center"
          accessibilityLiveRegion="polite">
          {strings.voice.error}
        </Text>
      );
      middle = <VoiceOrb mode="listening" label={strings.voice.tapToStop} />;
      break;
    case 'refusal':
      top = (
        <View
          testID="voice-refusal"
          accessibilityLiveRegion="polite"
          style={[
            styles.stretch,
            {
              padding: metrics.cardPadding,
              borderRadius: metrics.radiusCard,
              backgroundColor: colors.attentionWash,
            },
          ]}>
          <Text variant="body">{state.text}</Text>
          <Text variant="caption" color="inkMuted" style={styles.reason}>
            {state.reason}
          </Text>
        </View>
      );
      bottom = (
        <Button
          kind="text"
          label={strings.voice.tryAgain}
          onPress={() => session.retry()}
        />
      );
      break;
  }

  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      <View
        testID="voice-overlay"
        style={[
          styles.root,
          {
            backgroundColor: colors.paper,
            paddingTop: insets.top,
            paddingBottom: insets.bottom + 20,
            paddingHorizontal: metrics.screenPadding,
          },
        ]}>
        <Pressable
          testID="voice-close"
          accessibilityRole="button"
          accessibilityLabel={strings.voice.close}
          onPress={onClose}
          style={styles.close}>
          <Icon name="x" color="inkMuted" />
        </Pressable>
        <View style={styles.top}>{top}</View>
        <View style={styles.middle}>{middle}</View>
        <View style={styles.bottom}>{bottom}</View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  typeInput: {
    alignSelf: 'stretch',
    minHeight: 96,
    padding: 16,
    borderWidth: 1,
    borderRadius: 16,
    fontSize: 18,
    textAlignVertical: 'top',
  },
  typeLink: {minHeight: 44, justifyContent: 'center', marginTop: 8},
  root: {flex: 1},
  flex: {flex: 1},
  stretch: {alignSelf: 'stretch'},
  close: {
    width: 48,
    height: 48,
    marginLeft: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  top: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  middle: {height: 176, alignItems: 'center', justifyContent: 'center'},
  bottom: {minHeight: 136, alignItems: 'center', justifyContent: 'flex-start'},
  halo: {
    width: 160,
    height: 160,
    borderRadius: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wave: {
    width: 72,
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dots: {flexDirection: 'row'},
  dot: {width: 8, height: 8, borderRadius: 4, marginHorizontal: 4},
  pill: {
    height: 48,
    paddingHorizontal: 28,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heard: {flexDirection: 'row', marginTop: 8, borderWidth: 1},
  num: {width: 20, marginTop: 4},
  gap: {height: 8},
  options: {marginTop: 16, borderWidth: 1, overflow: 'hidden'},
  option: {minHeight: 72, flexDirection: 'row', alignItems: 'center'},
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {flex: 1, marginLeft: 12},
  sayAgain: {marginTop: 8, alignItems: 'flex-start', marginLeft: -12},
  reason: {marginTop: 6},
});
