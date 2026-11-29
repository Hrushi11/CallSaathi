import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import React, {useEffect, useMemo, useState} from 'react';
import {DevSettings, StatusBar} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {ApiProvider} from './api/ApiProvider';
import {Scenario, createMockClient, scenarios} from './api/mock';
import {ApiClient} from './api/types';
import {RootTabs} from './navigation/RootTabs';
import {ThemeProvider, useTheme} from './theme/ThemeProvider';

function Shell() {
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
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'}
      />
      <RootTabs />
    </NavigationContainer>
  );
}

type Props = {
  /** Injected in tests. The app uses the mock client until app-api exists. */
  client?: ApiClient;
};

export default function App({client}: Props) {
  const [scenario, setScenario] = useState<Scenario>('healthy');

  // Development only: step through the Home states from the dev menu.
  useEffect(() => {
    if (__DEV__ && !client) {
      DevSettings.addMenuItem('CallSaathi: next demo state', () =>
        setScenario(
          s => scenarios[(scenarios.indexOf(s) + 1) % scenarios.length],
        ),
      );
    }
  }, [client]);

  const api = useMemo(
    () => client ?? createMockClient(scenario),
    [client, scenario],
  );

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ApiProvider client={api}>
          <Shell />
        </ApiProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
