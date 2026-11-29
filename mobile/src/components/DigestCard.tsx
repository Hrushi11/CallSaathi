import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {Digest} from '../api/types';
import {formatDuration} from '../lib/format';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Chip} from './Chip';
import {Icon} from './Icon';
import {Text} from './Text';

type Props = {
  digest: Digest;
  onPlay: (id: string) => void;
  /** Small muted chip under the text, e.g. "last updated 11:04 am". */
  chip?: string;
};

/**
 * The latest spoken summary (P-14). The text is always readable without
 * playing it (SUM-10). An unplayed digest has a 3dp accent left edge.
 */
export function DigestCard({digest, onPlay, chip}: Props) {
  const {colors, metrics, scheme} = useTheme();
  const duration = formatDuration(digest.durationSec);
  const badge =
    digest.badge === 'quiet'
      ? strings.quiet.whileQuiet
      : digest.badge === 'held'
        ? strings.quiet.held
        : digest.badge === 'on_demand'
          ? strings.quiet.onDemand
          : undefined;
  const chips = [badge, chip].filter((c): c is string => !!c);
  return (
    <View
      testID={`digest-${digest.id}`}
      style={[
        styles.card,
        {
          padding: metrics.cardPadding,
          borderRadius: metrics.radiusCard,
          borderColor: colors.hairline,
          backgroundColor: colors.surface,
        },
        digest.played
          ? null
          : {borderLeftWidth: 3, borderLeftColor: colors.accent},
      ]}>
      {digest.lines.map((line, i) => (
        <Text key={i} variant="bodyLarge">
          {line}
        </Text>
      ))}
      {chips.map(label => (
        <View key={label} style={styles.chip}>
          <Chip label={label} />
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${strings.home.play}, ${duration}`}
        accessibilityState={{selected: digest.played}}
        onPress={() => onPlay(digest.id)}
        style={[
          styles.player,
          {
            minHeight: metrics.touchTarget,
            borderRadius: metrics.radiusControl,
            backgroundColor: colors.surfaceSunken,
            borderColor: colors.hairline,
            borderWidth: scheme === 'dark' ? 1 : 0,
          },
        ]}>
        <Icon name="play" color={digest.played ? 'inkMuted' : 'accent'} />
        <View style={[styles.track, {backgroundColor: colors.hairline}]} />
        <Text variant="caption" color="inkMuted" tabular>
          {duration}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {borderWidth: 1},
  chip: {marginTop: 8},
  player: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  track: {flex: 1, height: 2, marginHorizontal: 12, borderRadius: 1},
});
