import React, {useMemo, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {Reminder} from '../../api/types';
import {Button} from '../../components/Button';
import {ErrorCard} from '../../components/ErrorCard';
import {ScreenHeader} from '../../components/ScreenHeader';
import {Sheet} from '../../components/Sheet';
import {Skeleton} from '../../components/Skeleton';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {formatDay, formatTime} from '../../lib/format';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';

/** "from Rahul's call · today 5:00 pm" */
export function reminderLine(r: Reminder, now: Date = new Date()): string {
  const when = `${formatDay(r.at, now).toLowerCase()} ${formatTime(r.at)}`;
  return r.from ? `${strings.reminders.from(r.from)} · ${when}` : when;
}

type Props = {onBack: () => void; refreshToken?: number};

/** Reminders (P-39). Tapping one offers "Later", "Done" and a new time. */
export function RemindersScreen({onBack, refreshToken = 0}: Props) {
  const {colors, metrics} = useTheme();
  const api = useApi();
  const notify = useUndoBar();
  const fetcher = useMemo(() => {
    void refreshToken;
    return () => api.getReminders();
  }, [api, refreshToken]);
  const {state, reload, refresh} = useLoad(fetcher);
  const [open, setOpen] = useState<Reminder | null>(null);
  const s = strings.reminders;

  const root = [styles.root, {backgroundColor: colors.paper}];
  const pad = {paddingHorizontal: metrics.screenPadding};
  const header = <ScreenHeader title={s.title} onBack={onBack} />;
  const failed = () => notify({text: strings.actionFailed});

  if (state.phase !== 'ready') {
    return (
      <View style={root}>
        {header}
        <View style={pad}>
          {state.phase === 'error' ? (
            <ErrorCard
              testID="reminders-error"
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
        <View testID="reminders-empty" style={[styles.empty, pad]}>
          <Text variant="bodyLarge" color="inkMuted" align="center">
            {s.empty}
          </Text>
        </View>
      </View>
    );
  }

  const now = new Date();
  const done = (r: Reminder) => {
    setOpen(null);
    api
      .completeReminder(r.id)
      .then(() => {
        refresh();
        notify({
          text: s.doneToast,
          onUndo: () => {
            api.restoreReminder(r.id).then(refresh).catch(failed);
          },
        });
      })
      .catch(failed);
  };
  const later = (r: Reminder) => {
    setOpen(null);
    api
      .snoozeReminder(r.id)
      .then(() => {
        refresh();
        notify({text: s.laterToast});
      })
      .catch(failed);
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
          {state.data.map((r, i) => {
            const overdue = new Date(r.at).getTime() < now.getTime();
            return (
              <Pressable
                key={r.id}
                testID={`reminder-row-${r.id}`}
                accessibilityRole="button"
                onPress={() => setOpen(r)}
                style={[
                  styles.row,
                  {
                    paddingHorizontal: metrics.cardPadding,
                    borderTopWidth: i === 0 ? 0 : 1,
                    borderTopColor: colors.hairline,
                  },
                ]}>
                <Text variant="bodyLarge">{r.text}</Text>
                <Text variant="caption" color="inkMuted" tabular>
                  {reminderLine(r, now)}
                </Text>
                {overdue ? (
                  <Text variant="caption" color="attention" tabular>
                    {s.wasDue(formatTime(r.at))}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      <Sheet
        visible={!!open}
        onClose={() => setOpen(null)}
        testID="reminder-sheet">
        {open ? (
          <>
            <Text variant="headline">{open.text}</Text>
            <Text
              variant="caption"
              color="inkMuted"
              tabular
              style={styles.sheetLine}>
              {reminderLine(open, now)}
            </Text>
            <Button
              testID="reminder-later"
              label={s.later}
              onPress={() => later(open)}
            />
            <View style={styles.gap} />
            <Button
              testID="reminder-done"
              kind="outline"
              label={s.done}
              onPress={() => done(open)}
            />
            <Button
              kind="text"
              label={s.changeTime}
              onPress={() => {
                setOpen(null);
                notify({text: strings.notBuilt(s.changeTime)});
              }}
            />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  list: {paddingTop: 8, paddingBottom: 96},
  empty: {flex: 1, justifyContent: 'center'},
  card: {borderWidth: 1, overflow: 'hidden'},
  row: {minHeight: 64, justifyContent: 'center', paddingVertical: 10},
  sheetLine: {marginTop: 4, marginBottom: 16},
  gap: {height: 8},
});
