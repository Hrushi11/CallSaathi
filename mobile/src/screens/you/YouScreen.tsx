import React, {useMemo} from 'react';
import {Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {Icon, IconName} from '../../components/Icon';
import {ScreenHeader} from '../../components/ScreenHeader';
import {Text} from '../../components/Text';
import {formatDayMonth, formatTime} from '../../lib/format';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';

export type YouDestination =
  | 'people'
  | 'knows'
  | 'tasks'
  | 'reminders'
  | 'family'
  | 'languages'
  | 'rhythm'
  | 'forwarding'
  | 'privacy'
  | 'plan'
  | 'help'
  | 'about';

const groups: {key: YouDestination; icon: IconName}[][] = [
  [
    {key: 'people', icon: 'people'},
    {key: 'knows', icon: 'person'},
    {key: 'tasks', icon: 'phone'},
    {key: 'reminders', icon: 'bell'},
  ],
  [{key: 'family', icon: 'shield'}],
  [
    {key: 'languages', icon: 'mic'},
    {key: 'rhythm', icon: 'clock'},
    {key: 'forwarding', icon: 'arrow-up-right'},
  ],
  [
    {key: 'privacy', icon: 'shield'},
    {key: 'plan', icon: 'calendar'},
  ],
  [
    {key: 'help', icon: 'mail'},
    {key: 'about', icon: 'info'},
  ],
];

type Props = {
  onOpen: (destination: YouDestination) => void;
  refreshToken?: number;
};

/**
 * The fourth tab (P-53): a flat list of destinations, two levels deep at
 * most. A row needing attention says so in words under its label.
 */
export function YouScreen({onOpen, refreshToken = 0}: Props) {
  const {colors, metrics} = useTheme();
  const api = useApi();
  const fetcher = useMemo(() => {
    void refreshToken;
    return () => api.getHome();
  }, [api, refreshToken]);
  const {state} = useLoad(fetcher);

  const status = state.phase === 'ready' ? state.data.status : undefined;
  const attention: Partial<Record<YouDestination, string>> = {};
  if (status?.kind === 'forwarding_broken') {
    attention.forwarding = strings.you.forwardingBroken(
      formatTime(status.since),
    );
  }
  if (status?.kind === 'payment_lapsed') {
    attention.plan = strings.you.planEnded(formatDayMonth(status.endedOn));
  }

  return (
    <View style={[styles.root, {backgroundColor: colors.paper}]}>
      <ScreenHeader title={strings.you.title} />
      <ScrollView
        contentContainerStyle={[
          styles.list,
          {paddingHorizontal: metrics.screenPadding},
        ]}>
        {groups.map((rows, g) => (
          <View
            key={g}
            style={[
              styles.group,
              {
                marginTop: g === 0 ? 0 : 16,
                borderRadius: metrics.radiusCard,
                borderColor: colors.hairline,
                backgroundColor: colors.surface,
              },
            ]}>
            {rows.map(({key, icon}, i) => (
              <Pressable
                key={key}
                testID={`you-${key}`}
                accessibilityRole="button"
                onPress={() => onOpen(key)}
                style={[
                  styles.row,
                  {
                    paddingHorizontal: metrics.cardPadding,
                    borderTopWidth: i === 0 ? 0 : 1,
                    borderTopColor: colors.hairline,
                  },
                ]}>
                <Icon name={icon} color="inkMuted" />
                <View style={styles.label}>
                  <Text variant="bodyLarge">{strings.you[key]}</Text>
                  {attention[key] ? (
                    <Text variant="caption" color="attention" tabular>
                      {attention[key]}
                    </Text>
                  ) : null}
                </View>
                <Icon name="chevron" size={20} color="inkFaint" />
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  list: {paddingBottom: 96},
  group: {borderWidth: 1, overflow: 'hidden'},
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  label: {flex: 1, marginLeft: 16},
});
