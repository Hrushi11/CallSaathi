import React from 'react';
import {StyleSheet, View} from 'react-native';
import {FamilySummary} from '../api/types';
import {formatDay} from '../lib/format';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Button} from './Button';
import {Icon} from './Icon';
import {Text} from './Text';

type Props = {
  family: FamilySummary;
  onCall: () => void;
  onWhatICanSee: () => void;
  onHelpFix: () => void;
  /** On the dashboard itself, the link to the dashboard is left out. */
  hideDetailsLink?: boolean;
};

/**
 * A guardian's view of their parent, pinned under the state line (P-18).
 * Status, counts and flags only: restraint is the feature.
 */
export function FamilyCard({
  family,
  onCall,
  onWhatICanSee,
  onHelpFix,
  hideDetailsLink,
}: Props) {
  const {colors, metrics} = useTheme();
  const broken = family.status.kind === 'not_answering';
  return (
    <View
      testID="family-card"
      style={[
        styles.card,
        {
          padding: metrics.cardPadding,
          borderRadius: metrics.radiusCard,
          borderColor: colors.hairline,
          backgroundColor: colors.surface,
        },
      ]}>
      <View style={styles.row}>
        <Text variant="headline" style={styles.flex}>
          {family.name}
        </Text>
        <Icon
          name={broken ? 'alert' : 'dot'}
          size={broken ? 16 : 8}
          color={broken ? 'attention' : 'ok'}
        />
        <Text
          variant="label"
          color={broken ? 'attention' : 'ok'}
          style={styles.status}>
          {family.status.kind === 'not_answering'
            ? strings.family.notAnsweringSince(formatDay(family.status.since))
            : strings.family.protected}
        </Text>
      </View>
      <Text variant="body" tabular style={styles.gapMd}>
        {strings.family.screened(family.screenedThisWeek)}
      </Text>
      {family.scamsStopped ? (
        <Text variant="body" color="danger" tabular>
          {strings.family.scams(
            family.scamsStopped.count,
            formatDay(family.scamsStopped.lastAt),
          )}
        </Text>
      ) : null}
      <View style={styles.actions}>
        {broken ? (
          <Button
            kind="text"
            label={strings.family.helpFix(family.name)}
            onPress={onHelpFix}
          />
        ) : null}
        <Button
          kind="text"
          label={strings.family.call(family.name)}
          onPress={onCall}
        />
        {hideDetailsLink ? null : (
          <Button
            kind="text"
            tone="inkMuted"
            label={strings.family.whatICanSee}
            onPress={onWhatICanSee}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {borderWidth: 1},
  flex: {flex: 1},
  row: {flexDirection: 'row', alignItems: 'center'},
  status: {marginLeft: 6},
  gapMd: {marginTop: 12},
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 8,
    marginLeft: -12,
  },
});
