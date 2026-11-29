import React, {useCallback, useMemo, useState} from 'react';
import {
  Pressable,
  SectionList,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useApi} from '../../api/ApiProvider';
import {CallSummary} from '../../api/types';
import {Button} from '../../components/Button';
import {CallCard} from '../../components/CallCard';
import {ErrorCard} from '../../components/ErrorCard';
import {Icon} from '../../components/Icon';
import {Skeleton} from '../../components/Skeleton';
import {Text} from '../../components/Text';
import {CallRow, filterCalls, sectionCalls} from '../../lib/calls';
import {fontFamily} from '../../lib/script';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {useCallActions} from './useCallActions';

/** Search appears only once there is enough history to need it (US-MSG-9). */
export const SEARCH_THRESHOLD = 20;

type Props = {
  onOpenCall: (id: string) => void;
  /** Starts the demo call (P-13). */
  onDemoCall?: () => void;
  /** Change this to re-read the list, e.g. after a delete. */
  refreshToken?: number;
};

/** Calls tab (P-20, P-21): what the agent did, one card per call. */
export function CallsScreen({
  onOpenCall,
  onDemoCall = () => {},
  refreshToken = 0,
}: Props) {
  const {colors, metrics, scheme} = useTheme();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const fetcher = useMemo(() => {
    void refreshToken;
    return () => api.getCalls();
  }, [api, refreshToken]);
  const {state, reload} = useLoad(fetcher);
  const {perform, sheets} = useCallActions();
  const [query, setQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const calls = state.phase === 'ready' ? state.data : undefined;
  const sections = useMemo(
    () =>
      calls ? sectionCalls(filterCalls(calls, query), new Date(), !query) : [],
    [calls, query],
  );
  const open = useCallback((c: CallSummary) => onOpenCall(c.id), [onOpenCall]);

  const pad = {paddingHorizontal: metrics.screenPadding};
  const header = (
    <View style={[pad, styles.header, {paddingTop: insets.top + 16}]}>
      <Text variant="title" accessibilityRole="header">
        {strings.calls.title}
      </Text>
    </View>
  );
  const root = [styles.root, {backgroundColor: colors.paper}];

  if (state.phase === 'loading') {
    return (
      <View style={root}>
        {header}
        <View style={pad}>
          <Skeleton lines={4} />
          <View style={{height: metrics.cardGap}} />
          <Skeleton lines={4} />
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
            testID="calls-error"
            message={strings.home.loadError}
            onRetry={reload}
          />
        </View>
      </View>
    );
  }
  if (state.data.length === 0) {
    return (
      <View style={root}>
        {header}
        <View testID="calls-empty" style={[styles.empty, pad]}>
          <Text variant="bodyLarge" color="inkMuted" align="center">
            {strings.calls.emptyFirst}
          </Text>
          <View style={styles.emptyAction}>
            <Button
              kind="text"
              label={strings.home.tryDemo}
              onPress={onDemoCall}
            />
          </View>
        </View>
      </View>
    );
  }

  const renderRow = ({item}: {item: CallRow}) => {
    if (item.kind === 'emptyToday') {
      return (
        <Text
          testID="calls-empty-today"
          variant="bodyLarge"
          color="inkMuted"
          style={styles.quiet}>
          {strings.calls.emptyToday}
        </Text>
      );
    }
    if (item.kind === 'call') {
      return <CallCard call={item.call} onOpen={open} onAction={perform} />;
    }
    const expanded = !!openGroups[item.id];
    return (
      <View>
        <Pressable
          testID={item.id}
          accessibilityRole="button"
          accessibilityState={{expanded}}
          onPress={() => setOpenGroups(g => ({...g, [item.id]: !expanded}))}
          style={[
            styles.group,
            {
              minHeight: metrics.touchTarget,
              paddingHorizontal: metrics.cardPadding,
              borderRadius: metrics.radiusCard,
              borderColor: colors.hairline,
              backgroundColor: colors.surface,
            },
          ]}>
          <Icon name="x" size={16} color="inkMuted" />
          <Text variant="body" style={styles.groupText}>
            {strings.calls.salesDeclined(item.calls.length)}
          </Text>
          <View style={expanded ? styles.turned : null}>
            <Icon name="chevron" size={20} color="inkMuted" />
          </View>
        </Pressable>
        {expanded
          ? item.calls.map(c => (
              <View key={c.id} style={{marginTop: metrics.cardGap}}>
                <CallCard call={c} onOpen={open} onAction={perform} />
              </View>
            ))
          : null}
      </View>
    );
  };

  return (
    <View style={root}>
      {header}
      {state.data.length >= SEARCH_THRESHOLD ? (
        <View style={[pad, styles.searchWrap]}>
          <View
            style={[
              styles.search,
              {
                borderRadius: metrics.radiusControl,
                backgroundColor: colors.surfaceSunken,
                borderColor: colors.hairline,
                borderWidth: scheme === 'dark' ? 1 : 0,
              },
            ]}>
            <Icon name="search" size={20} color="inkMuted" />
            <TextInput
              testID="calls-search"
              accessibilityLabel={strings.calls.search}
              placeholder={strings.calls.search}
              placeholderTextColor={colors.inkFaint}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              returnKeyType="search"
              style={[
                styles.searchInput,
                {color: colors.ink, fontFamily: fontFamily('latin', '400')},
              ]}
            />
          </View>
        </View>
      ) : null}
      <SectionList
        sections={sections}
        keyExtractor={row => (row.kind === 'call' ? row.call.id : row.id)}
        renderItem={renderRow}
        stickySectionHeadersEnabled
        initialNumToRender={20}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={() => (
          <View style={{height: metrics.cardGap}} />
        )}
        renderSectionHeader={({section}) => (
          <View style={[styles.day, {backgroundColor: colors.paper}]}>
            <Text variant="label" color="inkMuted" accessibilityRole="header">
              {section.title}
            </Text>
          </View>
        )}
        ListEmptyComponent={
          <Text variant="bodyLarge" color="inkMuted" style={styles.quiet}>
            {strings.calls.noMatches}
          </Text>
        }
        contentContainerStyle={[pad, styles.list]}
      />
      {sheets}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  header: {paddingBottom: 12},
  empty: {flex: 1, justifyContent: 'center', alignItems: 'center'},
  emptyAction: {marginTop: 12},
  quiet: {paddingVertical: 12},
  day: {paddingTop: 12, paddingBottom: 8},
  list: {paddingBottom: 96},
  group: {flexDirection: 'row', alignItems: 'center', borderWidth: 1},
  groupText: {flex: 1, marginLeft: 10},
  turned: {transform: [{rotate: '90deg'}]},
  searchWrap: {paddingBottom: 4},
  search: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  searchInput: {flex: 1, marginLeft: 8, fontSize: 17, paddingVertical: 0},
});
