import React, {useMemo} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {BlockedNumber} from '../../api/types';
import {Button} from '../../components/Button';
import {ErrorCard} from '../../components/ErrorCard';
import {Icon} from '../../components/Icon';
import {ScreenHeader} from '../../components/ScreenHeader';
import {Skeleton} from '../../components/Skeleton';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {
  formatDayMonth,
  formatDayMonthShort,
  maskNumber,
} from '../../lib/format';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';

/** Blocked numbers (P-29), with the reason and one-tap unblock. */
export function BlockedScreen({onBack}: {onBack: () => void}) {
  const {colors, metrics} = useTheme();
  const api = useApi();
  const notify = useUndoBar();
  const fetcher = useMemo(() => () => api.getBlocked(), [api]);
  const {state, reload, refresh} = useLoad(fetcher);

  const root = [styles.root, {backgroundColor: colors.paper}];
  const pad = {paddingHorizontal: metrics.screenPadding};
  const header = <ScreenHeader title={strings.blocked.title} onBack={onBack} />;

  if (state.phase !== 'ready') {
    return (
      <View style={root}>
        {header}
        <View style={pad}>
          {state.phase === 'error' ? (
            <ErrorCard
              testID="blocked-error"
              message={strings.home.loadError}
              onRetry={reload}
            />
          ) : (
            <Skeleton lines={3} />
          )}
        </View>
      </View>
    );
  }

  if (state.data.length === 0) {
    return (
      <View style={root}>
        {header}
        <View testID="blocked-empty" style={[styles.empty, pad]}>
          <Text variant="bodyLarge" color="inkMuted" align="center">
            {strings.blocked.empty}
          </Text>
        </View>
      </View>
    );
  }

  const unblock = (b: BlockedNumber) => {
    api
      .unblockNumber(b.id)
      .then(() => {
        refresh();
        notify({
          text: strings.blocked.unblocked(maskNumber(b.number)),
          onUndo: () => {
            api
              .reblockNumber(b.id)
              .then(refresh)
              .catch(() => {});
          },
        });
      })
      .catch(() => notify({text: strings.actionFailed}));
  };

  return (
    <View style={root}>
      {header}
      <ScrollView contentContainerStyle={[pad, styles.list]}>
        <View
          style={[
            styles.card,
            {
              borderRadius: metrics.radiusCard,
              borderColor: colors.hairline,
              backgroundColor: colors.surface,
            },
          ]}>
          {state.data.map((b, i) => (
            <View
              key={b.id}
              testID={`blocked-${b.id}`}
              style={[
                styles.row,
                {
                  paddingLeft: metrics.cardPadding,
                  borderTopWidth: i === 0 ? 0 : 1,
                  borderTopColor: colors.hairline,
                },
              ]}>
              <View style={styles.flex}>
                <View style={styles.numberRow}>
                  {b.reason === 'scam' ? (
                    <View style={styles.shield}>
                      <Icon name="shield-alert" size={16} color="danger" />
                    </View>
                  ) : null}
                  <Text variant="bodyLarge" tabular>
                    {maskNumber(b.number)}
                  </Text>
                </View>
                <Text variant="caption" color="inkMuted" tabular>
                  {b.reason === 'scam'
                    ? strings.blocked.scamOn(formatDayMonthShort(b.blockedAt))
                    : strings.blocked.userOn(formatDayMonthShort(b.blockedAt))}
                </Text>
                {b.until ? (
                  <Text variant="caption" color="attention" tabular>
                    {strings.blocked.until(formatDayMonth(b.until))}
                  </Text>
                ) : null}
              </View>
              <Button
                kind="text"
                label={strings.blocked.unblock}
                onPress={() => unblock(b)}
                testID={`unblock-${b.id}`}
              />
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},
  list: {paddingTop: 8, paddingBottom: 96},
  empty: {flex: 1, justifyContent: 'center'},
  card: {borderWidth: 1, overflow: 'hidden'},
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingRight: 4,
  },
  numberRow: {flexDirection: 'row', alignItems: 'center'},
  shield: {marginRight: 6},
});
