import React, {useMemo, useState} from 'react';
import {
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {DailySummary, FamilyData} from '../../api/types';
import {Button} from '../../components/Button';
import {ErrorCard} from '../../components/ErrorCard';
import {FamilyCard} from '../../components/FamilyCard';
import {Icon} from '../../components/Icon';
import {KEYBOARD_DONE_ID, KeyboardDone} from '../../components/KeyboardDone';
import {ScreenHeader} from '../../components/ScreenHeader';
import {Sheet} from '../../components/Sheet';
import {Skeleton} from '../../components/Skeleton';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {
  formatDay,
  formatDayMonth,
  formatDayMonthShort,
  formatDayTime,
} from '../../lib/format';
import {fontFamily} from '../../lib/script';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {GuardianAlert} from './GuardianAlert';

const s = strings.fam;

/** What a guardian can and cannot see, at the same size and weight (US-FAM-9). */
function SeeList({yes, no}: {yes: readonly string[]; no: readonly string[]}) {
  return (
    <View>
      {[
        ...yes.map(t => [t, true] as const),
        ...no.map(t => [t, false] as const),
      ].map(([text, can]) => (
        <View key={text} style={styles.seeRow}>
          <Icon
            name={can ? 'check' : 'x'}
            size={16}
            color={can ? 'ok' : 'inkMuted'}
          />
          <Text variant="body" style={styles.seeText}>
            {text}
          </Text>
        </View>
      ))}
    </View>
  );
}

function DailyCard({daily, name}: {daily: DailySummary; name: string}) {
  const {colors, metrics} = useTheme();
  const rows: [string, number][] = [
    [s.daily.screened, daily.screened],
    [s.daily.putThrough(name), daily.putThrough],
    [s.daily.messages, daily.messages],
    [s.daily.sales, daily.salesDeclined],
    [s.daily.suspicious, daily.suspicious],
  ];
  return (
    <View
      testID="daily-card"
      style={[
        styles.card,
        {
          padding: metrics.cardPadding,
          borderRadius: metrics.radiusCard,
          borderColor: colors.hairline,
          backgroundColor: colors.surface,
        },
      ]}>
      {rows.map(([label, count]) => (
        <View key={label} style={styles.dailyRow}>
          <Text variant="body" style={styles.flex}>
            {label}
          </Text>
          <Text variant="body" tabular>
            {String(count)}
          </Text>
        </View>
      ))}
      {daily.claim ? (
        <Text variant="caption" color="inkMuted" style={styles.gapXs}>
          {daily.claim}
        </Text>
      ) : null}
    </View>
  );
}

type Props = {
  onBack: () => void;
  /** Opens the parent's rules for remote editing (P-45). */
  onOpenRules: (name: string) => void;
  refreshToken?: number;
};

/**
 * Family, in the guardian's own app (P-40 to P-42, P-45). What a guardian
 * sees is deliberately small, and what they cannot see is listed with the
 * same weight as what they can.
 */
export function FamilyScreen({onBack, onOpenRules, refreshToken = 0}: Props) {
  const {colors, metrics, scheme} = useTheme();
  const api = useApi();
  const notify = useUndoBar();
  const fetcher = useMemo(() => {
    void refreshToken;
    return () => api.getFamily();
  }, [api, refreshToken]);
  const {state, reload, refresh} = useLoad(fetcher);
  const [inviting, setInviting] = useState(false);
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [alertOpen, setAlertOpen] = useState(false);

  const root = [styles.root, {backgroundColor: colors.paper}];
  const pad = {paddingHorizontal: metrics.screenPadding};
  const header = <ScreenHeader title={s.title} onBack={onBack} />;
  const card = {
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: metrics.radiusCard,
    backgroundColor: colors.surface,
  };
  const call = (to: string) => {
    Linking.openURL(`tel:${to}`).catch(() =>
      notify({text: strings.actionFailed}),
    );
  };

  if (state.phase !== 'ready') {
    return (
      <View style={root}>
        {header}
        <View style={pad}>
          {state.phase === 'error' ? (
            <ErrorCard
              testID="family-error"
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

  const data: FamilyData = state.data;

  if (data.state === 'none') {
    const field = {
      color: colors.ink,
      fontFamily: fontFamily('latin', '400'),
      borderRadius: metrics.radiusControl,
      backgroundColor: colors.surfaceSunken,
      borderColor: colors.hairline,
      borderWidth: scheme === 'dark' ? 1 : 0,
    };
    const digits = number.replace(/\D/g, '');
    return (
      <View style={root}>
        {header}
        <ScrollView contentContainerStyle={[pad, styles.list]}>
          <Text variant="title" accessibilityRole="header">
            {s.emptyTitle}
          </Text>
          <Text variant="bodyLarge" color="inkMuted" style={styles.gapSm}>
            {s.emptyBody}
          </Text>
          <View style={[card, styles.gapLg, {padding: metrics.cardPadding}]}>
            <SeeList yes={s.willSee} no={s.wontSee} />
          </View>
        </ScrollView>
        <View style={[pad, styles.footer]}>
          <Button
            testID="family-setup"
            label={s.setUp}
            onPress={() => setInviting(true)}
          />
          <Text
            variant="caption"
            color="inkMuted"
            align="center"
            style={styles.gapSm}>
            {s.permissionNote}
          </Text>
        </View>
        <Sheet
          visible={inviting}
          onClose={() => setInviting(false)}
          testID="invite-sheet">
          <Text variant="headline">{s.inviteTitle}</Text>
          <TextInput
            testID="invite-name"
            accessibilityLabel={s.inviteName}
            placeholder={s.inviteName}
            placeholderTextColor={colors.inkFaint}
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            inputAccessoryViewID={KEYBOARD_DONE_ID}
            style={[styles.field, field]}
          />
          <TextInput
            testID="invite-number"
            accessibilityLabel={s.inviteNumber}
            placeholder={s.inviteNumber}
            placeholderTextColor={colors.inkFaint}
            value={number}
            onChangeText={setNumber}
            keyboardType="number-pad"
            maxLength={10}
            inputAccessoryViewID={KEYBOARD_DONE_ID}
            style={[styles.field, field]}
          />
          <View style={styles.gapLg}>
            <Button
              testID="invite-send"
              label={s.inviteSend}
              disabled={!name.trim() || digits.length !== 10}
              onPress={() => {
                setInviting(false);
                api
                  .inviteParent(name.trim(), `+91${digits}`)
                  .then(refresh)
                  .catch(() => notify({text: strings.actionFailed}));
              }}
            />
          </View>
          <KeyboardDone />
        </Sheet>
      </View>
    );
  }

  if (data.state === 'inviting') {
    return (
      <View style={root}>
        {header}
        <View testID="family-inviting" style={[styles.centered, pad]}>
          <Icon name="clock" size={64} color="inkMuted" />
          <Text variant="title" align="center" style={styles.gapLg}>
            {s.texted(data.name)}
          </Text>
          <Text
            variant="bodyLarge"
            color="inkMuted"
            align="center"
            style={styles.gapSm}>
            {s.textedBody(data.language)}
          </Text>
        </View>
        <View style={[pad, styles.footer]}>
          <Button
            testID="invite-resend"
            kind="outline"
            label={s.resend}
            onPress={() => {
              api
                .resendInvite()
                .then(() => notify({text: s.resent}))
                .catch(() => notify({text: strings.actionFailed}));
            }}
          />
        </View>
      </View>
    );
  }

  if (data.state === 'setting_up') {
    return (
      <View style={root}>
        {header}
        <ScrollView contentContainerStyle={[pad, styles.list]}>
          <Text variant="title" accessibilityRole="header">
            {s.settingUp(data.name)}
          </Text>
          <View style={[card, styles.gapLg, styles.clip]}>
            {data.steps.map((step, i) => {
              const current = step.status === 'current';
              const stalled = current && !!data.stalledMinutes;
              return (
                <View
                  key={step.key}
                  testID={`mirror-${step.key}`}
                  style={[
                    styles.mirrorRow,
                    {
                      paddingHorizontal: metrics.cardPadding,
                      borderTopWidth: i === 0 ? 0 : 1,
                      borderTopColor: colors.hairline,
                    },
                    stalled
                      ? {borderWidth: 1, borderColor: colors.attention}
                      : null,
                  ]}>
                  {step.status === 'done' ? (
                    <Icon name="check" color="ok" />
                  ) : (
                    <View
                      style={[
                        styles.ring,
                        {
                          borderColor: current
                            ? colors.accent
                            : colors.inkFaint,
                          borderWidth: current ? 4 : 2,
                        },
                      ]}
                    />
                  )}
                  <View style={styles.mirrorText}>
                    <Text
                      variant="bodyLarge"
                      color={step.status === 'pending' ? 'inkMuted' : 'ink'}>
                      {s.step[step.key](step.detail)}
                    </Text>
                    {current ? (
                      <Text variant="caption" color="inkMuted">
                        {s.stuckNote(data.operator)}
                      </Text>
                    ) : null}
                    {stalled ? (
                      <Text variant="caption" color="attention" tabular>
                        {s.stalled(data.stalledMinutes ?? 0)}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
        <View style={[pad, styles.footer]}>
          <Button
            testID="mirror-call"
            kind="outline"
            label={s.callAndHelp(data.name)}
            onPress={() => call(data.number)}
          />
        </View>
      </View>
    );
  }

  if (data.state === 'ended') {
    return (
      <View style={root}>
        {header}
        <View style={[pad, styles.list]}>
          <View
            testID="family-ended"
            style={[card, {padding: metrics.cardPadding}]}>
            <Text variant="headline">
              {s.ended(data.name, formatDayMonth(data.endedOn))}
            </Text>
            <Text variant="body" color="inkMuted" style={styles.gapSm}>
              {s.endedBody(data.name)}
            </Text>
          </View>
          <Text variant="caption" color="inkMuted" style={styles.gapSm}>
            {s.endedNote}
          </Text>
        </View>
      </View>
    );
  }

  const {summary, week, daily, lastAlert} = data;
  const who = summary.name;
  return (
    <View style={root}>
      {header}
      <ScrollView contentContainerStyle={[pad, styles.list]}>
        <FamilyCard
          family={summary}
          onCall={() => call(summary.number)}
          onWhatICanSee={() => {}}
          onHelpFix={() => call(summary.number)}
          hideDetailsLink
        />

        <Text
          variant="label"
          color="inkMuted"
          accessibilityRole="header"
          style={styles.section}>
          {s.thisWeek}
        </Text>
        <View style={[card, {padding: metrics.cardPadding}]}>
          <Text variant="body" tabular>
            {s.screened(week.screened)}
          </Text>
          {week.scamAt ? (
            <Text variant="body" tabular style={styles.gapXs}>
              {s.scamStopped}
              <Text
                testID="week-scam"
                variant="body"
                color="accent"
                accessibilityRole="link"
                onPress={() => setAlertOpen(true)}>
                {formatDayTime(week.scamAt)}
              </Text>
            </Text>
          ) : null}
          <Text variant="body" tabular style={styles.gapXs}>
            {s.suspicious(week.suspicious)}
          </Text>
        </View>

        {daily ? (
          <>
            <Text
              variant="label"
              color="inkMuted"
              accessibilityRole="header"
              style={styles.section}>
              {formatDay(daily.day)}
            </Text>
            <DailyCard daily={daily} name={who} />
          </>
        ) : null}

        <Text
          variant="label"
          color="inkMuted"
          accessibilityRole="header"
          style={styles.section}>
          {s.canSeeTitle}
        </Text>
        <View testID="can-see" style={[card, {padding: metrics.cardPadding}]}>
          <SeeList yes={s.canSee} no={s.cannotSee(who)} />
          <View style={[styles.rule, {backgroundColor: colors.hairline}]} />
          <Text variant="caption" color="inkMuted">
            {s.allowed(who, formatDayMonth(data.allowedOn))}
          </Text>
        </View>

        <Text
          variant="label"
          color="inkMuted"
          accessibilityRole="header"
          style={styles.section}>
          {s.linked(data.members.length, data.maxMembers)}
        </Text>
        <View style={[card, styles.clip]}>
          {data.members.map((m, i) => (
            <View
              key={m.name}
              style={[
                styles.member,
                {
                  paddingHorizontal: metrics.cardPadding,
                  borderTopWidth: i === 0 ? 0 : 1,
                  borderTopColor: colors.hairline,
                },
              ]}>
              <Text variant="bodyLarge">{m.name}</Text>
              <Text variant="caption" color="inkMuted" tabular>
                {s.addedBy(m.addedBy, formatDayMonthShort(m.at))}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <Button
            testID="family-contacts"
            kind="outline"
            label={s.contacts(who)}
            onPress={() => onOpenRules(who)}
          />
        </View>
      </ScrollView>
      {lastAlert ? (
        <Modal
          visible={alertOpen}
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => setAlertOpen(false)}>
          <GuardianAlert
            alert={lastAlert}
            onClose={() => setAlertOpen(false)}
          />
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},
  list: {paddingTop: 8, paddingBottom: 48},
  centered: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  footer: {paddingTop: 12, paddingBottom: 28},
  card: {borderWidth: 1},
  clip: {overflow: 'hidden'},
  gapXs: {marginTop: 4},
  gapSm: {marginTop: 8},
  gapLg: {marginTop: 24},
  section: {marginTop: 24, marginBottom: 8},
  seeRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 5},
  seeText: {flex: 1, marginLeft: 10},
  rule: {height: 1, marginVertical: 12},
  member: {minHeight: 64, justifyContent: 'center', paddingVertical: 8},
  dailyRow: {flexDirection: 'row', paddingVertical: 4},
  mirrorRow: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  mirrorText: {flex: 1, marginLeft: 12},
  ring: {width: 20, height: 20, borderRadius: 10, margin: 2},
  field: {height: 56, marginTop: 12, paddingHorizontal: 16, fontSize: 17},
});
