import React, {useMemo} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useApi} from '../../api/ApiProvider';
import {Fact, FactSection, Suggestion} from '../../api/types';
import {Button} from '../../components/Button';
import {ErrorCard} from '../../components/ErrorCard';
import {ScreenHeader} from '../../components/ScreenHeader';
import {Skeleton} from '../../components/Skeleton';
import {SuggestionCard} from '../../components/SuggestionCards';
import {SwipeRow} from '../../components/SwipeRow';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {formatDayMonthShort} from '../../lib/format';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';

const sectionOrder: FactSection[] = [
  'hours',
  'routines',
  'interests',
  'expected',
];

function factSource(fact: Fact): string {
  const base = strings.knows.source[fact.source];
  return fact.sourceAt && fact.source !== 'calendar'
    ? `${base} · ${formatDayMonthShort(fact.sourceAt)}`
    : base;
}

type Props = {
  onBack: () => void;
  /** Opens the voice overlay (P-19). */
  onAsk?: () => void;
};

/**
 * "What Saathi knows" (P-30): a plain list of facts, each with its source,
 * any of which can be deleted. Nothing is scored or grouped by confidence.
 */
export function KnowsScreen({onBack, onAsk}: Props) {
  const {colors, metrics} = useTheme();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const notify = useUndoBar();
  const fetcher = useMemo(() => () => api.getKnowledge(), [api]);
  const {state, reload, refresh} = useLoad(fetcher);

  const root = [styles.root, {backgroundColor: colors.paper}];
  const pad = {paddingHorizontal: metrics.screenPadding};
  const header = (
    <ScreenHeader
      title={strings.knows.title}
      subtitle={strings.knows.subtitle}
      onBack={onBack}
    />
  );
  const failed = () => notify({text: strings.actionFailed});
  const ask =
    onAsk ?? (() => notify({text: strings.notBuilt(strings.knows.ask)}));

  if (state.phase !== 'ready') {
    return (
      <View style={root}>
        {header}
        <View style={pad}>
          {state.phase === 'error' ? (
            <ErrorCard
              testID="knows-error"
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

  const {facts, suggestions} = state.data;

  const remove = (fact: Fact) => {
    api
      .deleteFact(fact.id)
      .then(() => {
        refresh();
        notify({
          text: strings.knows.deleted,
          onUndo: () => {
            api.restoreFact(fact.id).then(refresh).catch(failed);
          },
        });
      })
      .catch(failed);
  };

  const answer = (s: Suggestion, accept: boolean) => {
    api
      .answerSuggestion(s.id, accept)
      .then(receipt => {
        refresh();
        if (receipt) {
          notify({
            text: receipt.sentence,
            onUndo: () => {
              api.undoRule(receipt.ruleId).catch(failed);
            },
          });
        }
      })
      .catch(failed);
  };

  const sections = sectionOrder
    .map(section => ({
      section,
      facts: facts.filter(f => f.section === section),
    }))
    .filter(s => s.facts.length > 0);

  return (
    <View style={root}>
      {header}
      <ScrollView contentContainerStyle={[pad, styles.list]}>
        {suggestions.map(s => (
          <View key={s.id} style={styles.suggestion}>
            <SuggestionCard suggestion={s} onAnswer={answer} />
          </View>
        ))}
        {sections.length === 0 && suggestions.length === 0 ? (
          <Text
            testID="knows-empty"
            variant="bodyLarge"
            color="inkMuted"
            align="center"
            style={styles.empty}>
            {strings.knows.empty}
          </Text>
        ) : null}
        {sections.map(({section, facts: inSection}, i) => (
          <View key={section} style={i === 0 ? null : styles.section}>
            <Text
              variant="label"
              color="inkMuted"
              accessibilityRole="header"
              style={styles.sectionLabel}>
              {strings.knows.section[section]}
            </Text>
            <View
              style={[
                styles.card,
                {
                  borderRadius: metrics.radiusCard,
                  borderColor: colors.hairline,
                  backgroundColor: colors.surface,
                },
              ]}>
              {inSection.map((fact, j) => (
                <View
                  key={fact.id}
                  style={{
                    borderTopWidth: j === 0 ? 0 : 1,
                    borderTopColor: colors.hairline,
                  }}>
                  <SwipeRow
                    testID={`fact-${fact.id}`}
                    actionLabel={strings.knows.delete}
                    onAction={() => remove(fact)}>
                    <View
                      style={[
                        styles.fact,
                        {paddingHorizontal: metrics.cardPadding},
                      ]}>
                      <Text variant="bodyLarge">{fact.text}</Text>
                      <Text variant="caption" color="inkMuted" tabular>
                        {factSource(fact)}
                      </Text>
                      {fact.waitingSince ? (
                        <Text variant="caption" color="attention">
                          {strings.knows.waiting(fact.waitingSince)}
                        </Text>
                      ) : null}
                      {fact.conflictsWithCalendar ? (
                        <Text variant="caption" color="attention">
                          {strings.knows.conflict}
                        </Text>
                      ) : null}
                    </View>
                  </SwipeRow>
                </View>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
      <View
        style={[
          pad,
          styles.bottom,
          {
            paddingBottom: insets.bottom > 0 ? 8 : 12,
            backgroundColor: colors.paper,
          },
        ]}>
        <Button
          testID="knows-ask"
          kind="outline"
          label={strings.knows.ask}
          onPress={ask}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  list: {paddingTop: 8, paddingBottom: 24},
  suggestion: {marginBottom: 24},
  empty: {marginTop: 48},
  section: {marginTop: 24},
  sectionLabel: {marginBottom: 8},
  card: {borderWidth: 1, overflow: 'hidden'},
  fact: {minHeight: 72, justifyContent: 'center', paddingVertical: 12},
  bottom: {paddingTop: 8},
});
