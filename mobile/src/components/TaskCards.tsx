import React, {useState} from 'react';
import {Linking, Platform, Pressable, StyleSheet, View} from 'react-native';
import {Booking, Task, TaskDraft} from '../api/types';
import {formatDayTime, formatNumber, formatTime} from '../lib/format';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Palette} from '../theme/tokens';
import {Button} from './Button';
import {Icon} from './Icon';
import {Text} from './Text';

const statusTone: Record<Task['status'], keyof Palette> = {
  trying: 'accent',
  calling: 'accent',
  paused: 'attention',
  reached: 'ok',
  stopped: 'inkMuted',
};

/** What the caption under the attempts strip says, in words not jargon. */
export function taskLine(task: Task): string {
  const s = strings.tasks;
  if (task.status === 'paused' && task.pausedUntil) {
    return s.pausedUntil(formatTime(task.pausedUntil));
  }
  if (task.status === 'stopped') {
    if (task.stopReason === 'limit') {
      return s.stopped.limit(task.attempts.length);
    }
    if (task.stopReason === 'they_called') {
      return s.stopped.they_called;
    }
    return s.stopped.cancelled;
  }
  const tries = s.tries(task.attempts.length);
  return task.nextAt && task.status === 'trying'
    ? `${tries} · ${s.nextAt(formatTime(task.nextAt))}`
    : tries;
}

type TaskProps = {
  task: Task;
  onStop: (task: Task) => void;
  onTryTomorrow: (task: Task) => void;
};

/** A retry or booking in flight (P-35). Every stop reason is stated in words. */
export function TaskCard({task, onStop, onTryTomorrow}: TaskProps) {
  const {colors, metrics} = useTheme();
  const s = strings.tasks;
  const live = task.status === 'trying' || task.status === 'calling';
  const dim = task.status === 'paused';
  return (
    <View
      testID={`task-${task.id}`}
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
          {task.who}
        </Text>
        {task.status === 'reached' ? (
          <Icon name="check" size={16} color="ok" />
        ) : null}
        <Text
          variant="label"
          color={statusTone[task.status]}
          style={styles.status}>
          {s.status[task.status]}
        </Text>
      </View>
      <Text variant="body" color="inkMuted" style={styles.gapXs}>
        {task.ask}
      </Text>
      <View
        style={styles.dots}
        accessibilityLabel={s.tries(task.attempts.length)}>
        {Array.from({length: task.maxAttempts}, (_, i) => {
          const attempt = task.attempts[i];
          return (
            <View
              key={i}
              style={[
                styles.dot,
                attempt?.failed
                  ? {borderWidth: 2, borderColor: colors.danger}
                  : {
                      backgroundColor: attempt
                        ? dim
                          ? colors.inkFaint
                          : colors.accent
                        : colors.hairline,
                    },
              ]}
            />
          );
        })}
      </View>
      {task.reply ? (
        <Text variant="body" style={styles.gapSm}>
          {task.reply}
        </Text>
      ) : (
        <Text variant="caption" color="inkMuted" tabular style={styles.gapSm}>
          {taskLine(task)}
        </Text>
      )}
      {task.note ? (
        <Text variant="caption" color="inkMuted" style={styles.gapXs}>
          {s.note[task.note]}
        </Text>
      ) : null}
      {live || task.status === 'paused' ? (
        <View style={styles.action}>
          <Button
            testID={`task-stop-${task.id}`}
            kind="text"
            label={s.stop}
            onPress={() => onStop(task)}
          />
        </View>
      ) : task.stopReason === 'limit' ? (
        <View style={styles.action}>
          <Button
            testID={`task-retry-${task.id}`}
            kind="text"
            label={s.tryTomorrow}
            onPress={() => onTryTomorrow(task)}
          />
        </View>
      ) : null}
    </View>
  );
}

type NothingFitProps = {
  task: Task;
  onBook: (task: Task, option: string) => void;
  onLeave: (task: Task) => void;
};

/**
 * Nothing fitted (P-38). The agent never improvises outside the user's
 * constraints: it comes back with what it was offered and books nothing.
 */
export function NothingFitCard({task, onBook, onLeave}: NothingFitProps) {
  const {colors, metrics, scheme} = useTheme();
  const s = strings.booking;
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <View testID={`nofit-${task.id}`}>
      <View
        style={[
          styles.card,
          {
            padding: metrics.cardPadding,
            borderRadius: metrics.radiusCard,
            borderColor: colors.attention,
            backgroundColor: colors.surface,
          },
        ]}>
        <Text variant="headline">{s.nothingMatched}</Text>
        <Text variant="body" color="inkMuted" style={styles.gapXs}>
          {s.offered(task.who)}
        </Text>
        {(task.offered ?? []).map(option => {
          const selected = picked === option;
          return (
            <Pressable
              key={option}
              testID={`offer-${option}`}
              accessibilityRole="radio"
              accessibilityState={{selected}}
              onPress={() => setPicked(option)}
              style={[
                styles.offer,
                {
                  borderRadius: metrics.radiusControl,
                  backgroundColor: selected
                    ? colors.accentWash
                    : colors.surfaceSunken,
                  borderColor: selected ? colors.accent : colors.hairline,
                  borderWidth: selected ? 2 : scheme === 'dark' ? 1 : 0,
                },
              ]}>
              <Text variant="bodyLarge" tabular>
                {option}
              </Text>
            </Pressable>
          );
        })}
        <View style={styles.gapMd}>
          <Button
            testID={`nofit-book-${task.id}`}
            label={s.bookPicked}
            disabled={!picked}
            onPress={() => picked && onBook(task, picked)}
          />
        </View>
        <Button kind="text" label={s.leave} onPress={() => onLeave(task)} />
      </View>
      <Text variant="caption" color="inkMuted" style={styles.gapSm}>
        {s.notBooked}
      </Text>
    </View>
  );
}

type ApprovalProps = {
  booking: Booking;
  onAnswer: (booking: Booking, approve: boolean) => void;
};

/** A tentative booking awaiting a yes (P-37), and what became of it. */
export function ApprovalCard({booking, onAnswer}: ApprovalProps) {
  const {colors, metrics} = useTheme();
  const s = strings.booking;
  const awaiting = booking.state === 'awaiting';
  const when = s.when(formatDayTime(booking.at), booking.minutes);
  const pairs: [string, string][] = [
    [s.who, `${booking.who} · ${formatNumber(booking.number)}`],
    [s.why, `“${booking.why}”`],
    [s.where, booking.where],
  ];
  return (
    <View
      testID={`booking-${booking.id}`}
      style={[
        styles.card,
        {
          padding: metrics.cardPadding,
          borderRadius: metrics.radiusCard,
          borderColor: awaiting ? colors.attention : colors.hairline,
          backgroundColor: colors.surface,
          opacity: booking.state === 'expired' ? 0.6 : 1,
        },
      ]}>
      {awaiting ? (
        <Text variant="label" color="attention">
          {s.waiting}
        </Text>
      ) : booking.state === 'approved' ? (
        <Icon name="check" size={20} color="ok" />
      ) : booking.state === 'moved' ? (
        <Text variant="label" color="inkMuted">
          {s.moved}
        </Text>
      ) : null}
      {booking.state === 'moved' && booking.previousAt ? (
        <Text variant="body" color="inkFaint" tabular style={styles.struck}>
          {formatDayTime(booking.previousAt)}
        </Text>
      ) : null}
      <Text variant="headline" tabular style={styles.gapXs}>
        {when}
      </Text>
      <View style={styles.gapMd}>
        {pairs.map(([label, value]) => (
          <View key={label} style={styles.pair}>
            <Text variant="caption" color="inkMuted" style={styles.pairLabel}>
              {label}
            </Text>
            <Text variant="body" tabular style={styles.flex}>
              {value}
            </Text>
          </View>
        ))}
      </View>
      {awaiting ? (
        <>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button
                testID={`booking-approve-${booking.id}`}
                size="small"
                label={s.approve}
                onPress={() => onAnswer(booking, true)}
              />
            </View>
            <View style={styles.gap} />
            <View style={styles.flex}>
              <Button
                testID={`booking-decline-${booking.id}`}
                size="small"
                kind="outline"
                label={s.decline}
                onPress={() => onAnswer(booking, false)}
              />
            </View>
          </View>
          <Text variant="caption" color="inkMuted" style={styles.gapSm}>
            {s.eitherWay}
          </Text>
        </>
      ) : booking.state === 'approved' ? (
        <Text variant="caption" color="inkMuted" style={styles.gapSm}>
          {s.approved}
        </Text>
      ) : booking.state === 'expired' ? (
        <Text variant="caption" color="inkMuted" style={styles.gapSm}>
          {s.expired}
        </Text>
      ) : booking.state === 'declined' ? (
        <Text variant="caption" color="inkMuted" style={styles.gapSm}>
          {s.declined}
        </Text>
      ) : null}
    </View>
  );
}

/** Opens the user's own SMS app with the heads-up text ready to send. */
export function smsUrl(number: string, body: string): string {
  const sep = Platform.OS === 'ios' ? '&' : '?';
  return `sms:${number}${sep}body=${encodeURIComponent(body)}`;
}

/**
 * The read-back for a retry task (P-36): every parameter is shown before
 * any call is placed, and the heads-up text is sent from the user's own phone.
 */
export function TaskConfirmation({draft}: {draft: TaskDraft}) {
  const {colors, metrics, scheme} = useTheme();
  const s = strings.taskConfirm;
  const first = draft.who.split(' ')[0];
  const rows: [string, string][] = [
    [s.who, `${draft.who} · ${formatNumber(draft.number)}`],
    [s.what, `“${draft.what}”`],
    [s.how, draft.mode === 'message' ? s.message : s.connect],
    [s.until, formatDayTime(draft.until).replace(/^Today, (.*)$/, '$1 today')],
    [s.tries, s.upTo(draft.maxAttempts)],
  ];
  return (
    <View style={styles.stretch} accessibilityLiveRegion="polite">
      <Text variant="label" color="inkMuted" align="center">
        {s.title}
      </Text>
      <View
        style={[
          styles.card,
          styles.gapMd,
          {
            padding: metrics.cardPadding,
            borderRadius: metrics.radiusCard,
            borderColor: colors.hairline,
            backgroundColor: colors.surface,
          },
        ]}>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.confirmRow}>
            <Text variant="label" color="inkMuted" style={styles.confirmLabel}>
              {label}
            </Text>
            <Text variant="bodyLarge" tabular style={styles.flex}>
              {value}
            </Text>
          </View>
        ))}
      </View>
      <View
        style={[
          styles.gapLg,
          {
            padding: metrics.cardPadding,
            borderRadius: metrics.radiusCard,
            backgroundColor: colors.surfaceSunken,
            borderColor: colors.hairline,
            borderWidth: scheme === 'dark' ? 1 : 0,
          },
        ]}>
        <Text variant="body">{s.textFirst(first)}</Text>
        <View style={styles.gapSm}>
          <Button
            testID="task-send-text"
            size="small"
            kind="outline"
            label={s.sendText(first)}
            onPress={() => {
              Linking.openURL(smsUrl(draft.number, s.textBody)).catch(() => {});
            }}
          />
        </View>
      </View>
    </View>
  );
}

/** The read-back before an outbound booking call (P-38): five chips. */
export function BookingReadBack({
  chips,
  onChange,
}: {
  chips: string[];
  onChange: () => void;
}) {
  const {colors} = useTheme();
  const s = strings.booking;
  return (
    <View style={styles.stretch} accessibilityLiveRegion="polite">
      <Text variant="label" color="inkMuted" align="center">
        {s.beforeCall}
      </Text>
      <View style={styles.chipRow}>
        {chips.map(chip => (
          <Pressable
            key={chip}
            accessibilityRole="button"
            accessibilityHint={strings.taskConfirm.change}
            onPress={onChange}
            style={[
              styles.chip,
              {borderColor: colors.hairline, backgroundColor: colors.surface},
            ]}>
            <Text variant="label">{chip}</Text>
          </Pressable>
        ))}
      </View>
      <Text variant="caption" color="inkMuted" align="center">
        {s.nothingElse}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {borderWidth: 1},
  flex: {flex: 1},
  stretch: {alignSelf: 'stretch'},
  row: {flexDirection: 'row', alignItems: 'center'},
  status: {marginLeft: 6},
  gap: {width: 12},
  gapXs: {marginTop: 4},
  gapSm: {marginTop: 8},
  gapMd: {marginTop: 12},
  gapLg: {marginTop: 16},
  dots: {flexDirection: 'row', marginTop: 12},
  dot: {width: 10, height: 10, borderRadius: 5, marginRight: 8},
  action: {alignItems: 'flex-start', marginLeft: -12, marginTop: 4},
  offer: {
    minHeight: 56,
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 8,
  },
  struck: {textDecorationLine: 'line-through', marginTop: 4},
  pair: {flexDirection: 'row', marginTop: 4},
  pairLabel: {width: 56, marginTop: 3},
  buttons: {flexDirection: 'row', marginTop: 16},
  confirmRow: {flexDirection: 'row', paddingVertical: 6},
  confirmLabel: {width: 96, marginTop: 4},
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  chip: {
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    marginRight: 8,
    marginBottom: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
});
