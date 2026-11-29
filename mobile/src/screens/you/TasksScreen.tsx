import React, {useMemo} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {Booking, Task} from '../../api/types';
import {ErrorCard} from '../../components/ErrorCard';
import {ScreenHeader} from '../../components/ScreenHeader';
import {Skeleton} from '../../components/Skeleton';
import {
  ApprovalCard,
  NothingFitCard,
  TaskCard,
} from '../../components/TaskCards';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';

type Props = {onBack: () => void; refreshToken?: number};

const running = (t: Task) =>
  t.status === 'trying' || t.status === 'calling' || t.status === 'paused';

/**
 * Tasks (P-35, P-37, P-38): retries and bookings in flight, and bookings
 * waiting for a yes. Tasks are created by voice; there is no add button.
 */
export function TasksScreen({onBack, refreshToken = 0}: Props) {
  const {colors, metrics, scheme} = useTheme();
  const api = useApi();
  const notify = useUndoBar();
  const fetcher = useMemo(() => {
    void refreshToken;
    return () => api.getTasks();
  }, [api, refreshToken]);
  const {state, reload, refresh} = useLoad(fetcher);

  const root = [styles.root, {backgroundColor: colors.paper}];
  const pad = {paddingHorizontal: metrics.screenPadding};
  const header = <ScreenHeader title={strings.tasks.title} onBack={onBack} />;
  const failed = () => notify({text: strings.actionFailed});

  if (state.phase !== 'ready') {
    return (
      <View style={root}>
        {header}
        <View style={pad}>
          {state.phase === 'error' ? (
            <ErrorCard
              testID="tasks-error"
              message={strings.home.loadError}
              onRetry={reload}
            />
          ) : (
            <Skeleton lines={4} />
          )}
        </View>
      </View>
    );
  }

  const {tasks, bookings, activeLimit} = state.data;
  if (tasks.length === 0 && bookings.length === 0) {
    return (
      <View style={root}>
        {header}
        <View testID="tasks-empty" style={[styles.empty, pad]}>
          <Text variant="bodyLarge" color="inkMuted" align="center">
            {strings.tasks.empty}
          </Text>
        </View>
      </View>
    );
  }

  const stop = (task: Task) => {
    api
      .stopTask(task.id)
      .then(() => {
        refresh();
        notify({
          text: strings.tasks.stoppedToast(task.who),
          onUndo: () => {
            api.resumeTask(task.id).then(refresh).catch(failed);
          },
        });
      })
      .catch(failed);
  };
  const tryTomorrow = (task: Task) => {
    api
      .resumeTask(task.id)
      .then(() => {
        refresh();
        notify({text: strings.tasks.retryToast(task.who)});
      })
      .catch(failed);
  };
  const answer = (booking: Booking, approve: boolean) => {
    api.answerBooking(booking.id, approve).then(refresh).catch(failed);
  };

  const atLimit = tasks.filter(running).length >= activeLimit;

  return (
    <View style={root}>
      {header}
      <ScrollView contentContainerStyle={[pad, styles.list]}>
        {atLimit ? (
          <View
            testID="tasks-limit"
            style={[
              styles.limit,
              {
                padding: metrics.cardPadding,
                borderRadius: metrics.radiusControl,
                backgroundColor: colors.surfaceSunken,
                borderColor: colors.hairline,
                borderWidth: scheme === 'dark' ? 1 : 0,
              },
            ]}>
            <Text variant="body" color="inkMuted" tabular>
              {strings.tasks.atLimit(activeLimit)}
            </Text>
          </View>
        ) : null}
        {tasks.map(task => (
          <View key={task.id} style={{marginBottom: metrics.cardGap}}>
            {task.stopReason === 'no_fit' ? (
              <NothingFitCard
                task={task}
                onBook={(t, option) => {
                  api
                    .pickBookingOption(t.id, option)
                    .then(refresh)
                    .catch(failed);
                }}
                onLeave={t => {
                  api.leaveTask(t.id).then(refresh).catch(failed);
                }}
              />
            ) : (
              <TaskCard task={task} onStop={stop} onTryTomorrow={tryTomorrow} />
            )}
          </View>
        ))}
        {bookings.length > 0 ? (
          <View style={styles.section}>
            <Text
              variant="label"
              color="inkMuted"
              accessibilityRole="header"
              style={styles.sectionLabel}>
              {strings.tasks.bookings}
            </Text>
            {bookings.map(b => (
              <View key={b.id} style={{marginBottom: metrics.cardGap}}>
                <ApprovalCard booking={b} onAnswer={answer} />
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  list: {paddingTop: 8, paddingBottom: 96},
  empty: {flex: 1, justifyContent: 'center'},
  limit: {marginBottom: 12},
  section: {marginTop: 12},
  sectionLabel: {marginBottom: 8},
});
