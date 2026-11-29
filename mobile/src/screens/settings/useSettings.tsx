import React, {useCallback} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {Settings} from '../../api/types';
import {ErrorCard} from '../../components/ErrorCard';
import {ScreenHeader} from '../../components/ScreenHeader';
import {Skeleton} from '../../components/Skeleton';
import {useUndoBar} from '../../components/UndoBar';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';

/** Loads settings and saves changes optimistically, rolling back on failure. */
export function useSettings() {
  const api = useApi();
  const notify = useUndoBar();
  const fetcher = useCallback(() => api.getSettings(), [api]);
  const {state, setState, reload} = useLoad(fetcher);

  const save = useCallback(
    (patch: Partial<Settings>) => {
      if (state.phase !== 'ready') {
        return;
      }
      const before = state.data;
      setState({phase: 'ready', data: {...before, ...patch}});
      api
        .updateSettings(patch)
        .then(next => setState({phase: 'ready', data: next}))
        .catch(() => {
          setState({phase: 'ready', data: before});
          notify({text: strings.actionFailed});
        });
    },
    [api, notify, setState, state],
  );

  return {state, save, reload};
}

type FrameProps = {
  title: string;
  onBack: () => void;
  state: ReturnType<typeof useSettings>['state'];
  reload: () => void;
  children: (settings: Settings) => React.ReactNode;
  /** Pinned under the scroll area. */
  footer?: (settings: Settings) => React.ReactNode;
  testID?: string;
};

/** Header, loading and error states shared by every settings screen. */
export function SettingsFrame({
  title,
  onBack,
  state,
  reload,
  children,
  footer,
  testID,
}: FrameProps) {
  const {colors, metrics} = useTheme();
  const pad = {paddingHorizontal: metrics.screenPadding};
  return (
    <View
      testID={testID}
      style={[styles.root, {backgroundColor: colors.paper}]}>
      <ScreenHeader title={title} onBack={onBack} />
      {state.phase === 'ready' ? (
        <>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[pad, styles.list]}>
            {children(state.data)}
          </ScrollView>
          {footer ? (
            <View style={[pad, styles.footer]}>{footer(state.data)}</View>
          ) : null}
        </>
      ) : (
        <View style={pad}>
          {state.phase === 'error' ? (
            <ErrorCard
              testID="settings-error"
              message={strings.home.loadError}
              onRetry={reload}
            />
          ) : (
            <Skeleton lines={4} />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  list: {paddingBottom: 48},
  footer: {paddingTop: 12, paddingBottom: 28},
});
