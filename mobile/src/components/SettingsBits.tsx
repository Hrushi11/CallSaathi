import React from 'react';
import {Pressable, StyleSheet, Switch, View} from 'react-native';
import {useTheme} from '../theme/ThemeProvider';
import {Palette} from '../theme/tokens';
import {Icon} from './Icon';
import {Text} from './Text';

/** A muted heading above a group of settings. */
export function SectionLabel({children}: {children: string}) {
  return (
    <Text
      variant="label"
      color="inkMuted"
      accessibilityRole="header"
      style={styles.section}>
      {children}
    </Text>
  );
}

/** A hairline-bordered surface holding one or more rows. */
export function Group({children}: {children: React.ReactNode}) {
  const {colors, metrics} = useTheme();
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.hairline,
        borderRadius: metrics.radiusCard,
        backgroundColor: colors.surface,
        overflow: 'hidden',
      }}>
      {children}
    </View>
  );
}

type RowProps = {
  label: string;
  caption?: string;
  /** Shown at the right, before the chevron. */
  value?: string;
  tone?: keyof Palette;
  first?: boolean;
  onPress?: () => void;
  right?: React.ReactNode;
  testID?: string;
};

/** A 64dp settings row: a label, an optional caption, and what is at the right. */
export function Row({
  label,
  caption,
  value,
  tone = 'ink',
  first,
  onPress,
  right,
  testID,
}: RowProps) {
  const {colors, metrics} = useTheme();
  const body = (
    <View
      style={[
        styles.row,
        {
          paddingHorizontal: metrics.cardPadding,
          borderTopWidth: first ? 0 : 1,
          borderTopColor: colors.hairline,
        },
      ]}>
      <View style={styles.flex}>
        <Text variant="bodyLarge" color={tone}>
          {label}
        </Text>
        {caption ? (
          <Text variant="caption" color="inkMuted" tabular>
            {caption}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="body" color="inkMuted" tabular style={styles.value}>
          {value}
        </Text>
      ) : null}
      {right}
      {onPress && !right ? (
        <Icon name="chevron" size={20} color="inkFaint" />
      ) : null}
    </View>
  );
  return onPress ? (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress}>
      {body}
    </Pressable>
  ) : (
    <View testID={testID}>{body}</View>
  );
}

type SwitchRowProps = {
  label: string;
  caption?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  first?: boolean;
  testID?: string;
};

/** Grant and withdrawal sit in the same row, at the same weight (US-PRV-5). */
export function SwitchRow({
  label,
  caption,
  value,
  onChange,
  first,
  testID,
}: SwitchRowProps) {
  const {colors} = useTheme();
  return (
    <Row
      label={label}
      caption={caption}
      first={first}
      right={
        <Switch
          testID={testID}
          accessibilityLabel={label}
          value={value}
          onValueChange={onChange}
          trackColor={{false: colors.hairline, true: colors.accent}}
          thumbColor={colors.surface}
          ios_backgroundColor={colors.hairline}
        />
      }
    />
  );
}

type ChipsProps<T extends string | number> = {
  options: {value: T; label: string}[];
  selected: T | null;
  onSelect: (value: T) => void;
  testIDPrefix: string;
};

/** A wrapping row of 48dp chips; the selected one is accent-washed. */
export function Chips<T extends string | number>({
  options,
  selected,
  onSelect,
  testIDPrefix,
}: ChipsProps<T>) {
  const {colors, metrics} = useTheme();
  return (
    <View style={styles.chips}>
      {options.map(o => {
        const on = o.value === selected;
        return (
          <Pressable
            key={String(o.value)}
            testID={`${testIDPrefix}-${o.value}`}
            accessibilityRole="radio"
            accessibilityState={{selected: on}}
            onPress={() => onSelect(o.value)}
            style={[
              styles.chip,
              {
                minHeight: metrics.touchTarget,
                backgroundColor: on ? colors.accentWash : colors.surface,
                borderColor: on ? colors.accent : colors.hairline,
                borderWidth: on ? 2 : 1,
              },
            ]}>
            <Text variant="body" weight="500" tabular>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  section: {marginTop: 24, marginBottom: 8},
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  value: {marginRight: 8},
  chips: {flexDirection: 'row', flexWrap: 'wrap'},
  chip: {
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginRight: 8,
    marginBottom: 8,
    borderRadius: 999,
  },
});
