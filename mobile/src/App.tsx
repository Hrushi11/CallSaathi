import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import {StatusBar} from 'expo-status-bar';
import {useFonts} from 'expo-font';
import React, {useCallback, useMemo, useState} from 'react';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {ApiProvider} from './api/ApiProvider';
import {AudioProvider} from './components/AudioProvider';
import {UndoProvider} from './components/UndoBar';
import {fontAssets} from './theme/fonts';
import {Scenario, createMockClient, scenarios} from './api/mock';
import {ApiClient} from './api/types';
import {RootTabs} from './navigation/RootTabs';
import {ThemeProvider, useTheme} from './theme/ThemeProvider';

function Shell({onHomeLongPress}: {onHomeLongPress?: () => void}) {
  const {colors, scheme} = useTheme();
  const navTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: colors.paper,
        card: colors.surface,
        border: colors.hairline,
        primary: colors.accent,
        text: colors.ink,
      },
    };
  }, [colors, scheme]);
  return (
    <NavigationContainer theme={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <UndoProvider bottomOffset={56}>
        <RootTabs onHomeLongPress={onHomeLongPress} />
      </UndoProvider>
    </NavigationContainer>
  );
}

type Props = {
  /** Injected in tests. The app uses the mock client until app-api exists. */
  client?: ApiClient;
};

export default function App({client}: Props) {
  const [fontsReady] = useFonts(fontAssets);
  const [scenario, setScenario] = useState<Scenario>('healthy');

  // Development only: long-press the Home tab to step through the Home
  // states (healthy, first run, broken forwarding, ...) on mock data.
  const nextScenario = useCallback(
    () =>
      setScenario(
        s => scenarios[(scenarios.indexOf(s) + 1) % scenarios.length],
      ),
    [],
  );
  const onHomeLongPress = __DEV__ && !client ? nextScenario : undefined;

  const api = useMemo(
    () => client ?? createMockClient(scenario),
    [client, scenario],
  );

  if (!fontsReady) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ApiProvider client={api}>
          <AudioProvider>
            <Shell onHomeLongPress={onHomeLongPress} />
          </AudioProvider>
        </ApiProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
