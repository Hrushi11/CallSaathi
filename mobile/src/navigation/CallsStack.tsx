import {
  NativeStackScreenProps,
  createNativeStackNavigator,
} from '@react-navigation/native-stack';
import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import {useFocusToken} from '../lib/useFocusToken';
import {CallDetailScreen} from '../screens/calls/CallDetailScreen';
import {CallsScreen} from '../screens/calls/CallsScreen';

export type CallsStackParams = {
  CallsList: undefined;
  CallDetail: {callId: string};
};

const Stack = createNativeStackNavigator<CallsStackParams>();

/** Bumped when a call is deleted or restored, so the list re-reads. */
const RefreshContext = createContext<{token: number; bump: () => void}>({
  token: 0,
  bump: () => {},
});

function ListRoute({
  navigation,
}: NativeStackScreenProps<CallsStackParams, 'CallsList'>) {
  const {token} = useContext(RefreshContext);
  // Re-read when the tab is opened too, so a call just handled shows up.
  const focus = useFocusToken();
  return (
    <CallsScreen
      refreshToken={token + focus}
      onOpenCall={callId => navigation.navigate('CallDetail', {callId})}
    />
  );
}

function DetailRoute({
  navigation,
  route,
}: NativeStackScreenProps<CallsStackParams, 'CallDetail'>) {
  const {bump} = useContext(RefreshContext);
  return (
    <CallDetailScreen
      callId={route.params.callId}
      onBack={() => navigation.goBack()}
      onChanged={bump}
    />
  );
}

export function CallsStack() {
  const [token, setToken] = useState(0);
  const bump = useCallback(() => setToken(t => t + 1), []);
  const value = useMemo(() => ({token, bump}), [token, bump]);
  return (
    <RefreshContext.Provider value={value}>
      <Stack.Navigator screenOptions={{headerShown: false}}>
        <Stack.Screen name="CallsList" component={ListRoute} />
        <Stack.Screen name="CallDetail" component={DetailRoute} />
      </Stack.Navigator>
    </RefreshContext.Provider>
  );
}
