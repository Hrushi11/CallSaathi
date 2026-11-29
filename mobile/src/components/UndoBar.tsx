import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';
import {Button} from './Button';
import {Text} from './Text';

type Notice = {text: string; onUndo?: () => void};
type Show = (notice: Notice) => void;

const UndoContext = createContext<Show>(() => {});

/** Show a confirmation, with Undo when the action can be reversed. */
export function useUndoBar(): Show {
  return useContext(UndoContext);
}

/**
 * Every destructive or rule-creating action confirms here for 6 seconds
 * (12 in Senior mode) with a way back.
 */
export function UndoProvider({
  children,
  bottomOffset = 0,
}: {
  children: React.ReactNode;
  /** Space taken by the tab bar, so the bar sits above it. */
  bottomOffset?: number;
}) {
  const {colors, metrics} = useTheme();
  const insets = useSafeAreaInsets();
  const [notice, setNotice] = useState<Notice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const show = useCallback<Show>(
    next => {
      clear();
      setNotice(next);
      timer.current = setTimeout(() => setNotice(null), metrics.undoMs);
    },
    [clear, metrics.undoMs],
  );

  useEffect(() => clear, [clear]);

  return (
    <UndoContext.Provider value={show}>
      {children}
      {notice ? (
        <View
          testID="undo-bar"
          accessibilityLiveRegion="polite"
          style={[
            styles.bar,
            {
              left: metrics.screenPadding,
              right: metrics.screenPadding,
              bottom: insets.bottom + bottomOffset + 12,
              borderRadius: metrics.radiusControl,
              borderColor: colors.hairline,
              backgroundColor: colors.surface,
            },
          ]}>
          <Text variant="body" style={styles.text}>
            {notice.text}
          </Text>
          {notice.onUndo ? (
            <Button
              kind="text"
              label={strings.undo}
              onPress={() => {
                const undo = notice.onUndo;
                clear();
                setNotice(null);
                undo?.();
              }}
            />
          ) : null}
        </View>
      ) : null}
    </UndoContext.Provider>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 4,
    borderWidth: 1,
  },
  text: {flex: 1, paddingVertical: 12},
});
