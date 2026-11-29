import React, {useState} from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {HomeData, ServiceStatus} from '../../api/types';
import {Button} from '../../components/Button';
import {DigestCard} from '../../components/DigestCard';
import {ErrorCard} from '../../components/ErrorCard';
import {Icon} from '../../components/Icon';
import {MicButton} from '../../components/MicButton';
import {RepairCard} from '../../components/RepairCard';
import {Skeleton} from '../../components/Skeleton';
import {StateLine, StateLineKind} from '../../components/StateLine';
import {ReminderSuggestionCard} from '../../components/SuggestionCards';
import {useUndoBar} from '../../components/UndoBar';
import {Strip} from '../../components/Strip';
import {Text} from '../../components/Text';
import {formatDayMonth, formatTime} from '../../lib/format';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {useHome} from './useHome';

export type HomeActions = {
  /** Opens the voice overlay (P-19). */
  onTalk: () => void;
  /** Starts forwarding repair (P-56). */
  onRepairForwarding: () => void;
  /** Opens the plan screen (P-57). */
  onRenew: () => void;
  /** Starts the demo call (P-13). */
  onDemoCall: () => void;
};

const noop = () => {};
const defaultActions: HomeActions = {
  onTalk: noop,
  onRepairForwarding: noop,
  onRenew: noop,
  onDemoCall: noop,
};

function stateLineFor(status: ServiceStatus): {
  kind: StateLineKind;
  text: string;
} {
  switch (status.kind) {
    case 'answering':
      return {kind: 'ok', text: strings.stateLine.answering};
    case 'forwarding_broken':
      return {kind: 'attention', text: strings.stateLine.notAnswering};
    case 'payment_lapsed':
      return {kind: 'attention', text: strings.stateLine.paymentNeeded};
    case 'outage':
      return {kind: 'attention', text: strings.stateLine.trouble};
  }
}

/**
 * Home (P-14 to P-17): the state line, the latest digest, the microphone.
 * A broken product shows its repair card first and pushes the microphone
 * below the fold, because the one primary action is then not talking.
 */
export function HomeScreen({
  actions = defaultActions,
}: {
  actions?: HomeActions;
}) {
  const {colors, metrics} = useTheme();
  const insets = useSafeAreaInsets();
  const {height} = useWindowDimensions();
  const {state, reload, play, answerReminder} = useHome();
  const notify = useUndoBar();
  const [earlierOpen, setEarlierOpen] = useState(false);

  const pad = {paddingHorizontal: metrics.screenPadding};
  const root = [
    styles.root,
    {backgroundColor: colors.paper, paddingTop: insets.top},
  ];

  if (state.phase === 'loading') {
    return (
      <View style={root}>
        <StateLine kind="checking" text={strings.stateLine.checking} />
        <View style={[pad, styles.top]}>
          <Skeleton />
        </View>
      </View>
    );
  }

  if (state.phase === 'error') {
    return (
      <View style={root}>
        <StateLine kind="checking" text={strings.stateLine.checking} />
        <View style={[pad, styles.top]}>
          <ErrorCard
            testID="home-error"
            message={strings.home.loadError}
            onRetry={reload}
          />
        </View>
      </View>
    );
  }

  const data: HomeData = state.data;
  const line = stateLineFor(data.status);
  const broken =
    data.status.kind === 'forwarding_broken' ||
    data.status.kind === 'payment_lapsed';
  const onLinePress =
    data.status.kind === 'forwarding_broken'
      ? actions.onRepairForwarding
      : data.status.kind === 'payment_lapsed'
        ? actions.onRenew
        : undefined;

  const [latest, ...earlier] = data.digests;
  const chip = data.lastUpdatedAt
    ? strings.home.lastUpdated(formatTime(data.lastUpdatedAt))
    : undefined;

  const repair =
    data.status.kind === 'forwarding_broken' ? (
      <RepairCard
        title={strings.repair.simTitle}
        body={strings.repair.simBody(formatTime(data.status.since))}
        actionLabel={strings.repair.simAction}
        onAction={actions.onRepairForwarding}
      />
    ) : data.status.kind === 'payment_lapsed' ? (
      <RepairCard
        title={strings.repair.planTitle(formatDayMonth(data.status.endedOn))}
        body={strings.repair.planBody}
        actionLabel={strings.repair.planAction}
        onAction={actions.onRenew}
      />
    ) : null;

  const digestBlock = latest ? (
    <View>
      <Text variant="label" color="inkMuted" tabular style={styles.time}>
        {formatTime(latest.at)}
      </Text>
      <DigestCard digest={latest} onPlay={play} chip={chip} />
      {earlier.length > 0 ? (
        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{expanded: earlierOpen}}
            onPress={() => setEarlierOpen(open => !open)}
            style={[styles.disclosure, {minHeight: metrics.touchTarget}]}>
            <Text variant="body" color="inkMuted" style={styles.flex}>
              {strings.home.earlierToday}
            </Text>
            <View style={earlierOpen ? styles.chevronOpen : null}>
              <Icon name="chevron" size={20} color="inkMuted" />
            </View>
          </Pressable>
          {earlierOpen
            ? earlier.map(d => (
                <View key={d.id} style={{marginBottom: metrics.cardGap}}>
                  <Text
                    variant="label"
                    color="inkMuted"
                    tabular
                    style={styles.time}>
                    {formatTime(d.at)}
                  </Text>
                  <DigestCard digest={d} onPlay={play} />
                </View>
              ))
            : null}
        </View>
      ) : null}
      {(data.suggestedReminders ?? []).map(r => (
        <View key={r.id} style={{marginTop: metrics.cardGap}}>
          <ReminderSuggestionCard
            reminder={r}
            onSave={x => {
              answerReminder(x.id, true);
              notify({text: strings.suggestion.saved});
            }}
            onChange={() =>
              notify({text: strings.notBuilt(strings.suggestion.change)})
            }
            onDismiss={x => answerReminder(x.id, false)}
          />
        </View>
      ))}
    </View>
  ) : (
    <View testID="home-empty" style={styles.empty}>
      <Text variant="bodyLarge" color="inkMuted" align="center">
        {strings.home.emptyLine1}
      </Text>
      <Text variant="bodyLarge" color="inkMuted" align="center">
        {strings.home.emptyLine2}
      </Text>
    </View>
  );

  // The microphone block has a fixed shape so the button sits in the same
  // place on day one and day one hundred (P-15).
  const micBlock = (
    <View style={styles.micBlock}>
      <MicButton onPress={actions.onTalk} />
      <View style={{minHeight: metrics.touchTarget}}>
        {latest ? null : (
          <Button
            kind="text"
            label={strings.home.tryDemo}
            onPress={actions.onDemoCall}
            testID="demo-call"
          />
        )}
      </View>
    </View>
  );

  return (
    <View style={root}>
      <StateLine kind={line.kind} text={line.text} onPress={onLinePress} />
      {data.offline ? <Strip text={strings.strips.offline} /> : null}
      {data.status.kind === 'outage' ? (
        <Strip text={strings.strips.outage} />
      ) : null}
      <ScrollView
        contentContainerStyle={[styles.scroll, pad]}
        showsVerticalScrollIndicator={false}>
        {broken ? (
          <>
            <View style={[styles.top, {minHeight: height}]}>
              {repair}
              <View style={{height: metrics.cardGap}} />
              {digestBlock}
            </View>
            {micBlock}
          </>
        ) : (
          <>
            <View style={[styles.top, styles.flex]}>{digestBlock}</View>
            {micBlock}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},
  scroll: {flexGrow: 1},
  top: {paddingTop: 24},
  time: {marginBottom: 8},
  disclosure: {flexDirection: 'row', alignItems: 'center'},
  chevronOpen: {transform: [{rotate: '90deg'}]},
  empty: {flex: 1, justifyContent: 'center', paddingVertical: 48},
  micBlock: {alignItems: 'center', paddingTop: 24, paddingBottom: 16},
});
