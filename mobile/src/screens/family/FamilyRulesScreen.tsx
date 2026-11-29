import React, {useMemo} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {Rule} from '../../api/types';
import {ErrorCard} from '../../components/ErrorCard';
import {RuleCard} from '../../components/RuleCard';
import {ScreenHeader} from '../../components/ScreenHeader';
import {Skeleton} from '../../components/Skeleton';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';

type Props = {name: string; onBack: () => void};

/**
 * Editing a parent's rules from afar (P-45). Nothing here happens behind
 * their back: the banner says so, and every change is spoken to them.
 */
export function FamilyRulesScreen({name, onBack}: Props) {
  const {colors, metrics} = useTheme();
  const api = useApi();
  const notify = useUndoBar();
  const fetcher = useMemo(() => () => api.getFamilyRules(), [api]);
  const {state, setState, reload} = useLoad(fetcher);
  const s = strings.fam;

  const root = [styles.root, {backgroundColor: colors.paper}];
  const pad = {paddingHorizontal: metrics.screenPadding};
  const header = <ScreenHeader title={s.contacts(name)} onBack={onBack} />;

  if (state.phase !== 'ready') {
    return (
      <View style={root}>
        {header}
        <View style={pad}>
          {state.phase === 'error' ? (
            <ErrorCard
              testID="family-rules-error"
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

  const rules = state.data;
  const set = (id: string, active: boolean) =>
    setState({
      phase: 'ready',
      data: rules.map(r =>
        r.id === id ? {...r, state: active ? 'active' : 'paused'} : r,
      ),
    });

  const toggle = (rule: Rule, active: boolean) => {
    set(rule.id, active);
    api
      .setFamilyRuleActive(rule.id, active)
      .then(({told}) =>
        notify({
          text: s.remote.told(name, told),
          onUndo: () => {
            set(rule.id, !active);
            api.setFamilyRuleActive(rule.id, !active).catch(() => {});
          },
        }),
      )
      .catch(() => {
        set(rule.id, !active);
        notify({text: strings.actionFailed});
      });
  };

  return (
    <View style={root}>
      {header}
      <View
        testID="remote-banner"
        style={[styles.banner, pad, {backgroundColor: colors.attentionWash}]}>
        <Text variant="body">{s.remote.banner(name)}</Text>
      </View>
      <ScrollView contentContainerStyle={[pad, styles.list]}>
        {rules.map(rule => (
          <View key={rule.id} style={{marginBottom: metrics.cardGap}}>
            <RuleCard
              rule={rule}
              onToggle={toggle}
              onDelete={() => {}}
              onGrant={() => {}}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  banner: {minHeight: 56, justifyContent: 'center', paddingVertical: 10},
  list: {paddingTop: 16, paddingBottom: 96},
});
