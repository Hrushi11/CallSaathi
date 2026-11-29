import React, {useMemo, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {Rule} from '../../api/types';
import {Button} from '../../components/Button';
import {ErrorCard} from '../../components/ErrorCard';
import {Icon} from '../../components/Icon';
import {RuleCard} from '../../components/RuleCard';
import {ScreenHeader} from '../../components/ScreenHeader';
import {Sheet} from '../../components/Sheet';
import {Skeleton} from '../../components/Skeleton';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {groupRules} from '../../lib/rules';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';

type Props = {
  /** Opens the voice overlay (P-19). Rules are created by voice only. */
  onTellMe?: () => void;
  /** Change this to re-read the rules, e.g. when the tab regains focus. */
  refreshToken?: number;
};

/**
 * Rules tab (P-26, P-27): everything the agent has been told, in the user's
 * own words. There is no "Add rule" button anywhere.
 */
export function RulesScreen({onTellMe, refreshToken = 0}: Props) {
  const {colors, metrics} = useTheme();
  const api = useApi();
  const notify = useUndoBar();
  const fetcher = useMemo(() => {
    void refreshToken;
    return () => api.getRules();
  }, [api, refreshToken]);
  const {state, setState, reload, refresh} = useLoad(fetcher);
  const [deleting, setDeleting] = useState<Rule | null>(null);
  const [expiredOpen, setExpiredOpen] = useState(false);

  const notBuilt = (name: string) => notify({text: strings.notBuilt(name)});
  const tellMe = onTellMe ?? (() => notBuilt(strings.rules.tellMe));
  const pad = {paddingHorizontal: metrics.screenPadding};
  const root = [styles.root, {backgroundColor: colors.paper}];
  const header = <ScreenHeader title={strings.rules.title} />;

  if (state.phase === 'loading') {
    return (
      <View style={root}>
        {header}
        <View style={pad}>
          <Skeleton lines={2} />
          <View style={{height: metrics.cardGap}} />
          <Skeleton lines={2} />
        </View>
      </View>
    );
  }
  if (state.phase === 'error') {
    return (
      <View style={root}>
        {header}
        <View style={pad}>
          <ErrorCard
            testID="rules-error"
            message={strings.home.loadError}
            onRetry={reload}
          />
        </View>
      </View>
    );
  }

  const rules = state.data;
  if (rules.length === 0) {
    return (
      <View style={root}>
        {header}
        <View testID="rules-empty" style={[styles.empty, pad]}>
          <Text variant="bodyLarge" color="inkMuted" align="center">
            {strings.rules.emptyLine}
          </Text>
          <View
            style={[
              styles.example,
              {
                padding: metrics.cardPadding,
                borderRadius: metrics.radiusCard,
                borderColor: colors.hairline,
                backgroundColor: colors.surface,
              },
            ]}>
            <Text variant="bodyLarge">{strings.rules.emptyExample}</Text>
          </View>
          <Pressable
            testID="tell-me"
            accessibilityRole="button"
            onPress={tellMe}
            style={[
              styles.tellMe,
              {
                minHeight: metrics.buttonHeight,
                borderRadius: metrics.radiusControl,
                backgroundColor: colors.accent,
              },
            ]}>
            <Icon name="mic" color="accentInk" />
            <Text
              variant="bodyLarge"
              weight="600"
              color="accentInk"
              style={styles.tellMeText}>
              {strings.rules.tellMe}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const setRule = (id: string, change: Partial<Rule>) =>
    setState({
      phase: 'ready',
      data: rules.map(r => (r.id === id ? {...r, ...change} : r)),
    });

  const toggle = (rule: Rule, active: boolean) => {
    const before = rule.state;
    setRule(rule.id, {state: active ? 'active' : 'paused'});
    api.setRuleActive(rule.id, active).catch(() => {
      setRule(rule.id, {state: before});
      notify({text: strings.actionFailed});
    });
  };

  const confirmDelete = (rule: Rule) => {
    setDeleting(null);
    api
      .deleteRule(rule.id)
      .then(() => {
        refresh();
        notify({
          text: strings.rules.deleted,
          onUndo: () => {
            api
              .restoreRule(rule.id)
              .then(refresh)
              .catch(() => {});
          },
        });
      })
      .catch(() => notify({text: strings.actionFailed}));
  };

  const {sections, expired} = groupRules(rules);
  const cardProps = {
    onToggle: toggle,
    onDelete: setDeleting,
    onGrant: () => notBuilt(strings.rules.grant),
  };

  return (
    <View style={root}>
      {header}
      <ScrollView contentContainerStyle={[pad, styles.list]}>
        {sections.map(({section, rules: inSection}, i) => (
          <View key={section} style={i === 0 ? null : styles.section}>
            <Text
              variant="label"
              color="inkMuted"
              accessibilityRole="header"
              style={styles.sectionLabel}>
              {strings.rules.section[section]}
            </Text>
            {inSection.map(rule => (
              <View key={rule.id} style={styles.card}>
                <RuleCard rule={rule} {...cardProps} />
              </View>
            ))}
          </View>
        ))}
        {expired.length > 0 ? (
          <View style={styles.section}>
            <Pressable
              testID="expired-toggle"
              accessibilityRole="button"
              accessibilityState={{expanded: expiredOpen}}
              onPress={() => setExpiredOpen(o => !o)}
              style={[styles.row, {minHeight: metrics.touchTarget}]}>
              <Text variant="body" color="inkMuted" style={styles.flex}>
                {strings.rules.expired(expired.length)}
              </Text>
              <View style={expiredOpen ? styles.turned : null}>
                <Icon name="chevron" size={20} color="inkMuted" />
              </View>
            </Pressable>
            {expiredOpen
              ? expired.map(rule => (
                  <View key={rule.id} style={styles.card}>
                    <RuleCard rule={rule} {...cardProps} />
                  </View>
                ))
              : null}
          </View>
        ) : null}
      </ScrollView>
      <Sheet
        visible={!!deleting}
        onClose={() => setDeleting(null)}
        testID="rule-delete-sheet">
        {deleting ? (
          <>
            <Text variant="headline">{strings.rules.deleteTitle}</Text>
            <Text
              variant="bodyLarge"
              color="inkMuted"
              style={styles.deleteBody}>
              {deleting.sentence}
            </Text>
            <Button
              testID="rule-delete-confirm"
              danger
              label={strings.rules.deleteConfirm}
              onPress={() => confirmDelete(deleting)}
            />
            <Button
              kind="text"
              tone="inkMuted"
              label={strings.cancel}
              onPress={() => setDeleting(null)}
            />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},
  row: {flexDirection: 'row', alignItems: 'center'},
  list: {paddingBottom: 96},
  section: {marginTop: 24},
  sectionLabel: {marginBottom: 0},
  card: {marginTop: 8},
  turned: {transform: [{rotate: '90deg'}]},
  empty: {flex: 1, justifyContent: 'center'},
  example: {marginTop: 12, borderWidth: 1},
  tellMe: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tellMeText: {marginLeft: 8},
  deleteBody: {marginTop: 8, marginBottom: 16},
});
