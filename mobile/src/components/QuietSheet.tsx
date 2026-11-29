import React, {useMemo, useState} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {QuietChoice, quietLonger, quietPresets} from '../lib/quiet';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Button} from './Button';
import {Sheet} from './Sheet';
import {Text} from './Text';

type Props = {
  visible: boolean;
  priorityNames: string[];
  onClose: () => void;
  onStart: (until: Date) => void;
};

/**
 * Starting Do Not Disturb (P-32). The end time and who can still get
 * through are shown before "Start" (DND-2), and an end time is required.
 */
export function QuietSheet({visible, priorityNames, onClose, onStart}: Props) {
  const {colors, metrics, scheme} = useTheme();
  const presets = useMemo(() => (visible ? quietPresets() : []), [visible]);
  const longer = useMemo(() => (visible ? quietLonger() : []), [visible]);
  const [picked, setPicked] = useState<QuietChoice | null>(null);
  const [choosing, setChoosing] = useState(false);

  const close = () => {
    setPicked(null);
    setChoosing(false);
    onClose();
  };

  const chip = (choice: QuietChoice) => {
    const selected = picked?.key === choice.key;
    return (
      <Pressable
        key={choice.key}
        testID={`quiet-${choice.key}`}
        accessibilityRole="radio"
        accessibilityState={{selected}}
        onPress={() => setPicked(choice)}
        style={[
          styles.chip,
          {
            minHeight: metrics.touchTarget,
            backgroundColor: selected ? colors.accentWash : colors.surface,
            borderColor: selected ? colors.accent : colors.hairline,
            borderWidth: selected ? 2 : 1,
          },
        ]}>
        <Text variant="body" weight="500" tabular>
          {choice.label}
        </Text>
      </Pressable>
    );
  };

  const reachable = [...priorityNames, strings.quiet.anyoneUrgent];

  return (
    <Sheet visible={visible} onClose={close} testID="quiet-sheet">
      <Text variant="headline">{strings.quiet.title}</Text>
      <View style={styles.chips}>
        {presets.map(chip)}
        <Pressable
          testID="quiet-choose"
          accessibilityRole="button"
          accessibilityState={{expanded: choosing}}
          onPress={() => setChoosing(c => !c)}
          style={[
            styles.chip,
            {
              minHeight: metrics.touchTarget,
              backgroundColor: choosing ? colors.accentWash : colors.surface,
              borderColor: colors.hairline,
              borderWidth: 1,
            },
          ]}>
          <Text variant="body" weight="500">
            {strings.quiet.choose}
          </Text>
        </Pressable>
      </View>
      {choosing ? <View style={styles.chips}>{longer.map(chip)}</View> : null}
      <View
        style={[
          styles.who,
          {
            padding: metrics.cardPadding,
            borderRadius: metrics.radiusCard,
            backgroundColor: colors.surfaceSunken,
            borderColor: colors.hairline,
            borderWidth: scheme === 'dark' ? 1 : 0,
          },
        ]}>
        <Text variant="label" color="inkMuted">
          {strings.quiet.whoCanReach}
        </Text>
        {reachable.map(name => (
          <View key={name} style={styles.person}>
            <View
              style={[styles.initial, {backgroundColor: colors.accentWash}]}>
              <Text variant="label" color="accent">
                {name === strings.quiet.anyoneUrgent ? '!' : name.charAt(0)}
              </Text>
            </View>
            <Text variant="body" style={styles.name}>
              {name}
            </Text>
          </View>
        ))}
      </View>
      <Button
        testID="quiet-start"
        label={strings.quiet.start}
        disabled={!picked}
        onPress={() => {
          if (picked) {
            const until = picked.until;
            setPicked(null);
            setChoosing(false);
            onStart(until);
          }
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: {flexDirection: 'row', flexWrap: 'wrap', marginTop: 12},
  chip: {
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginRight: 8,
    marginBottom: 8,
    borderRadius: 999,
  },
  who: {marginTop: 8, marginBottom: 16},
  person: {height: 40, flexDirection: 'row', alignItems: 'center'},
  initial: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {marginLeft: 12},
});
