import React, {useCallback, useState} from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useApi} from '../../api/ApiProvider';
import {CallDetail, TranscriptTurn} from '../../api/types';
import {Button} from '../../components/Button';
import {Chip} from '../../components/Chip';
import {ErrorCard} from '../../components/ErrorCard';
import {Icon} from '../../components/Icon';
import {Player} from '../../components/Player';
import {Sheet} from '../../components/Sheet';
import {Skeleton} from '../../components/Skeleton';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {presentCall} from '../../lib/calls';
import {
  formatDayMonth,
  formatDayTime,
  formatDuration,
  formatNumber,
} from '../../lib/format';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {useCallActions} from './useCallActions';

type Props = {
  callId: string;
  onBack: () => void;
  /** Called after the call is deleted or restored, so lists can refresh. */
  onChanged?: () => void;
};

function Transcript({
  turns,
  callerLabel,
}: {
  turns: TranscriptTurn[];
  callerLabel: string;
}) {
  const {colors} = useTheme();
  const [flagged, setFlagged] = useState<number | null>(null);
  return (
    <View testID="transcript">
      {turns.map((turn, i) => (
        <View key={i} style={styles.turn}>
          <Text variant="label" color="inkMuted">
            {turn.speaker === 'agent' ? strings.detail.saathi : callerLabel}
          </Text>
          <Text variant="body">
            {turn.segments.map((seg, j) =>
              seg.uncertain ? (
                <RNText
                  key={j}
                  accessibilityHint={strings.detail.misheard}
                  onPress={() => setFlagged(flagged === i ? null : i)}
                  style={{
                    textDecorationLine: 'underline',
                    textDecorationStyle: 'dotted',
                    textDecorationColor: colors.inkFaint,
                  }}>
                  {seg.text}
                </RNText>
              ) : (
                seg.text
              ),
            )}
          </Text>
          {flagged === i ? (
            <Text variant="caption" color="inkMuted">
              {strings.detail.misheard}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** A single handled call (P-22 message, P-23 scam, P-24 cross-language). */
export function CallDetailScreen({callId, onBack, onChanged}: Props) {
  const {colors, metrics, scheme} = useTheme();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const notify = useUndoBar();
  const fetcher = useCallback(() => api.getCall(callId), [api, callId]);
  const {state, reload} = useLoad(fetcher);
  const {perform, correct, sheets} = useCallActions();
  const [menuOpen, setMenuOpen] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [tab, setTab] = useState<'summary' | 'original'>('summary');
  const [unblocked, setUnblocked] = useState(false);

  const call: CallDetail | undefined =
    state.phase === 'ready' ? state.data : undefined;
  const p = call ? presentCall(call) : undefined;
  const flaggedScam = !!call && (!!call.scamTier || call.outcome === 'scam');
  const likelyScam = p?.frame === 'scam';
  const pad = {paddingHorizontal: metrics.screenPadding};
  const card = {
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: metrics.radiusCard,
    backgroundColor: colors.surface,
  };

  const appBar = (
    <View
      style={[
        styles.appBar,
        {
          paddingTop: insets.top + 4,
          backgroundColor: likelyScam ? colors.dangerWash : colors.paper,
          borderBottomColor: likelyScam ? colors.hairline : 'transparent',
        },
      ]}>
      <Pressable
        testID="detail-back"
        accessibilityRole="button"
        accessibilityLabel={strings.detail.back}
        onPress={onBack}
        style={styles.iconButton}>
        <Icon name="back" />
      </Pressable>
      <View style={styles.flex}>
        {call && p ? (
          <>
            <Text variant="headline" accessibilityRole="header">
              {p.title}
            </Text>
            <Text variant="caption" color="inkMuted" tabular>
              {`${formatDayTime(call.at)} · ${formatDuration(call.durationSec)}`}
            </Text>
          </>
        ) : null}
      </View>
      {call ? (
        <Pressable
          testID="detail-more"
          accessibilityRole="button"
          accessibilityLabel={strings.detail.more}
          onPress={() => setMenuOpen(true)}
          style={styles.iconButton}>
          <Icon name="more" />
        </Pressable>
      ) : null}
    </View>
  );

  const root = [styles.root, {backgroundColor: colors.paper}];
  if (!call || !p) {
    return (
      <View style={root}>
        {appBar}
        <View style={[pad, styles.body]}>
          {state.phase === 'error' ? (
            <ErrorCard
              testID="detail-error"
              message={strings.detail.loadError}
              onRetry={reload}
            />
          ) : (
            <Skeleton lines={5} />
          )}
        </View>
      </View>
    );
  }

  const unsupported = call.flags.includes('language_unsupported');
  const crossLanguage = !!call.language && !!call.originalTranscript;
  const m = call.message;
  const who = m?.who ?? call.callerName;
  const fields: [string, string][] = [];
  if (!flaggedScam || m) {
    const number = call.callerNumber
      ? formatNumber(call.callerNumber)
      : undefined;
    const whoValue = [who, number].filter(Boolean).join(' · ');
    if (whoValue) {
      fields.push([strings.detail.whoCalled, whoValue]);
    }
  }
  if (m?.body) {
    fields.push([strings.detail.message, m.body]);
  }
  if (m?.when) {
    fields.push([strings.detail.when, formatDayTime(m.when)]);
  }
  if (m?.callbackNumber) {
    fields.push([strings.detail.callBackOn, formatNumber(m.callbackNumber)]);
  } else if (m?.callbackSameNumber) {
    fields.push([strings.detail.callBackOn, strings.detail.sameNumber]);
  }

  const notBuilt = (name: string) => notify({text: strings.notBuilt(name)});

  const scamCard = flaggedScam ? (
    <View
      testID="scam-card"
      style={[
        styles.block,
        {
          padding: metrics.cardPadding,
          borderRadius: metrics.radiusCard,
          borderWidth: 1,
          backgroundColor: likelyScam ? colors.dangerWash : colors.surface,
          borderColor: likelyScam ? colors.danger : colors.attention,
        },
      ]}>
      <View style={styles.row}>
        <Icon name={p.icon} color={p.tone} />
        <Text variant="headline" style={styles.cardTitle}>
          {p.outcome}
        </Text>
      </View>
      {call.flags.includes('guarded') ? (
        <View style={styles.gapSm}>
          <Chip label={strings.calls.flag.guarded} />
        </View>
      ) : null}
      {call.scam ? (
        <View style={styles.gapMd}>
          <Text variant="label" color="inkMuted">
            {strings.detail.theyClaimed}
          </Text>
          <Text variant="body">{call.scam.claimed}</Text>
          <Text variant="label" color="inkMuted" style={styles.gapSm}>
            {strings.detail.theyAskedFor}
          </Text>
          <Text variant="body">{call.scam.askedFor}</Text>
        </View>
      ) : null}
    </View>
  ) : null;

  const fieldsCard =
    fields.length > 0 ? (
      <View style={styles.block}>
        <Text variant="label" color="inkMuted" style={styles.sectionLabel}>
          {strings.detail.theMessage}
        </Text>
        <View style={card}>
          {fields.map(([label, value], i) => (
            <View
              key={label}
              style={[
                styles.field,
                {
                  paddingHorizontal: metrics.cardPadding,
                  borderTopWidth: i === 0 ? 0 : 1,
                  borderTopColor: colors.hairline,
                },
              ]}>
              <Text variant="label" color="inkMuted" style={styles.fieldLabel}>
                {label}
              </Text>
              <Text variant="body" tabular style={styles.flex}>
                {value}
              </Text>
            </View>
          ))}
        </View>
      </View>
    ) : null;

  const transcript = call.transcript ? (
    <View style={styles.block}>
      <Pressable
        testID="see-transcript"
        accessibilityRole="button"
        accessibilityState={{expanded: transcriptOpen}}
        onPress={() => setTranscriptOpen(o => !o)}
        style={[styles.row, {minHeight: metrics.touchTarget}]}>
        <Text variant="body" color="inkMuted" style={styles.flex}>
          {strings.detail.seeTranscript}
        </Text>
        <View style={transcriptOpen ? styles.turned : null}>
          <Icon name="chevron" size={20} color="inkMuted" />
        </View>
      </Pressable>
      {transcriptOpen ? (
        <Transcript turns={call.transcript} callerLabel={call.callerLabel} />
      ) : null}
    </View>
  ) : null;

  const tabs = crossLanguage ? (
    <View
      accessibilityRole="tablist"
      style={[
        styles.tabs,
        styles.block,
        {
          borderRadius: metrics.radiusControl,
          backgroundColor: colors.surfaceSunken,
          borderColor: colors.hairline,
          borderWidth: scheme === 'dark' ? 1 : 0,
        },
      ]}>
      {(
        [
          ['summary', strings.detail.summaryTab(call.userLanguage)],
          ['original', strings.detail.originalTab(call.language!.english)],
        ] as const
      ).map(([key, label]) => (
        <Pressable
          key={key}
          testID={`tab-${key}`}
          accessibilityRole="tab"
          accessibilityState={{selected: tab === key}}
          onPress={() => setTab(key)}
          style={[
            styles.tab,
            {
              borderRadius: metrics.radiusControl - 2,
              backgroundColor: tab === key ? colors.surface : 'transparent',
              borderColor: tab === key ? colors.hairline : 'transparent',
            },
          ]}>
          <Text variant="label" color={tab === key ? 'ink' : 'inkMuted'}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  ) : null;

  const blocked =
    call.scam?.blockedUntil && !unblocked ? (
      <View
        style={[
          card,
          styles.block,
          styles.row,
          {padding: metrics.cardPadding},
        ]}>
        <Text variant="body" style={styles.flex}>
          {strings.detail.blockedUntil(formatDayMonth(call.scam.blockedUntil))}
        </Text>
        <Button
          kind="text"
          label={strings.detail.unblock}
          onPress={() => {
            api
              .unblockCaller(call.id)
              .then(() => {
                setUnblocked(true);
                notify({text: strings.detail.unblocked});
              })
              .catch(() => notify({text: strings.actionFailed}));
          }}
        />
      </View>
    ) : null;

  const saved = call.scam?.savedContact;
  const bottom = flaggedScam ? (
    <View style={styles.stack}>
      {call.scamVariant === 'impersonation' && saved ? (
        <Button
          label={strings.detail.ringSaved}
          onPress={() => {
            Linking.openURL(`tel:${saved.number}`).catch(() =>
              notify({text: strings.actionFailed}),
            );
          }}
        />
      ) : call.scamVariant ? null : (
        <Button
          testID="detail-report"
          label={strings.detail.reportSanchar}
          onPress={() => perform('report', call)}
        />
      )}
      <View style={styles.gapSm} />
      <Button
        testID="detail-genuine"
        kind="outline"
        label={strings.calls.action.genuine}
        onPress={() => perform('genuine', call)}
      />
    </View>
  ) : (
    <View style={styles.bar}>
      {call.callerNumber ? (
        <Button
          kind="text"
          label={strings.calls.action.call_back}
          onPress={() => perform('call_back', call)}
        />
      ) : null}
      {call.outcome === 'message' || call.outcome === 'callback' ? (
        <>
          <Button
            kind="text"
            label={strings.detail.reply}
            onPress={() => notBuilt(strings.detail.reply)}
          />
          <Button
            kind="text"
            label={strings.detail.remindMe}
            onPress={() => notBuilt(strings.detail.remindMe)}
          />
        </>
      ) : null}
    </View>
  );

  const menu: {label: string; danger?: boolean; run: () => void}[] = [
    ...(likelyScam
      ? []
      : [
          {
            label: strings.calls.action.put_through_next,
            run: () => perform('put_through_next', call),
          },
        ]),
    {label: strings.detail.thisWasWrong, run: () => correct(call)},
    {
      label: strings.detail.deleteCall,
      danger: true,
      run: () => {
        api
          .deleteCall(call.id)
          .then(() => {
            onChanged?.();
            onBack();
            notify({
              text: strings.detail.deleted,
              onUndo: () => {
                api
                  .restoreCall(call.id)
                  .then(() => onChanged?.())
                  .catch(() => {});
              },
            });
          })
          .catch(() => notify({text: strings.actionFailed}));
      },
    },
  ];

  return (
    <View style={root}>
      {appBar}
      <ScrollView contentContainerStyle={[pad, styles.body]}>
        {scamCard}
        <Player
          id={call.id}
          audio={call.audio}
          durationSec={call.durationSec}
          size="large"
        />
        {p.chips
          .filter(c => c !== strings.calls.flag.guarded)
          .filter(c => c !== strings.calls.flag.language_unsupported)
          .map(c => (
            <View key={c} style={styles.gapMd}>
              <Chip label={c} />
            </View>
          ))}
        {unsupported ? (
          <View
            testID="unsupported-language"
            style={[
              styles.block,
              {
                padding: metrics.cardPadding,
                borderRadius: metrics.radiusCard,
                backgroundColor: colors.attentionWash,
              },
            ]}>
            <Text variant="body">{strings.detail.unsupported}</Text>
          </View>
        ) : (
          <>
            {tabs}
            {tab === 'original' && call.originalTranscript ? (
              <View style={styles.block}>
                <Text
                  variant="caption"
                  color="inkMuted"
                  style={styles.sectionLabel}>
                  {strings.detail.keptOriginal}
                </Text>
                <Transcript
                  turns={call.originalTranscript}
                  callerLabel={call.callerLabel}
                />
              </View>
            ) : (
              <>
                {fieldsCard}
                {transcript}
              </>
            )}
          </>
        )}
        {blocked}
      </ScrollView>
      <View
        style={[
          styles.bottom,
          pad,
          {
            paddingBottom: 12,
            borderTopColor: colors.hairline,
            backgroundColor: colors.surface,
          },
        ]}>
        {bottom}
      </View>
      <Sheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        testID="detail-menu">
        {menu.map(item => (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            onPress={() => {
              setMenuOpen(false);
              item.run();
            }}
            style={[styles.row, {minHeight: 56}]}>
            <Text variant="bodyLarge" color={item.danger ? 'danger' : 'ink'}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </Sheet>
      {sheets}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},
  row: {flexDirection: 'row', alignItems: 'center'},
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  iconButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {paddingTop: 16, paddingBottom: 32},
  block: {marginTop: 24},
  sectionLabel: {marginBottom: 8},
  cardTitle: {flex: 1, marginLeft: 12},
  gapSm: {marginTop: 8},
  gapMd: {marginTop: 12},
  field: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  fieldLabel: {width: 104},
  turn: {marginBottom: 12},
  turned: {transform: [{rotate: '90deg'}]},
  tabs: {flexDirection: 'row', height: 40, padding: 3},
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  bottom: {borderTopWidth: 1, paddingTop: 8},
  bar: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  stack: {paddingTop: 4},
});
