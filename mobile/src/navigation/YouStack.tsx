import {
  NativeStackScreenProps,
  createNativeStackNavigator,
} from '@react-navigation/native-stack';
import React from 'react';
import {View} from 'react-native';
import {ScreenHeader} from '../components/ScreenHeader';
import {Text} from '../components/Text';
import {useVoice} from '../components/VoiceProvider';
import {useFocusToken} from '../lib/useFocusToken';
import {FamilyRulesScreen} from '../screens/family/FamilyRulesScreen';
import {FamilyScreen} from '../screens/family/FamilyScreen';
import {BlockedScreen} from '../screens/you/BlockedScreen';
import {KnowsScreen} from '../screens/you/KnowsScreen';
import {PeopleScreen} from '../screens/you/PeopleScreen';
import {RemindersScreen} from '../screens/you/RemindersScreen';
import {TasksScreen} from '../screens/you/TasksScreen';
import {YouDestination, YouScreen} from '../screens/you/YouScreen';
import {strings} from '../strings';
import {useTheme} from '../theme/ThemeProvider';

export type YouStackParams = {
  YouHub: undefined;
  People: undefined;
  Blocked: undefined;
  Knows: undefined;
  Tasks: undefined;
  Reminders: undefined;
  Family: undefined;
  FamilyRules: {name: string};
  /** A destination whose screen lands in a later part of BUILD_PLAN.md. */
  Later: {destination: YouDestination};
};

const Stack = createNativeStackNavigator<YouStackParams>();
type P<T extends keyof YouStackParams> = NativeStackScreenProps<
  YouStackParams,
  T
>;

function HubRoute({navigation}: P<'YouHub'>) {
  const token = useFocusToken();
  return (
    <YouScreen
      refreshToken={token}
      onOpen={destination => {
        if (destination === 'people') {
          navigation.navigate('People');
        } else if (destination === 'knows') {
          navigation.navigate('Knows');
        } else if (destination === 'tasks') {
          navigation.navigate('Tasks');
        } else if (destination === 'reminders') {
          navigation.navigate('Reminders');
        } else if (destination === 'family') {
          navigation.navigate('Family');
        } else {
          navigation.navigate('Later', {destination});
        }
      }}
    />
  );
}

function PeopleRoute({navigation}: P<'People'>) {
  const token = useFocusToken();
  return (
    <PeopleScreen
      refreshToken={token}
      onBack={() => navigation.goBack()}
      onOpenBlocked={() => navigation.navigate('Blocked')}
    />
  );
}

function BlockedRoute({navigation}: P<'Blocked'>) {
  return <BlockedScreen onBack={() => navigation.goBack()} />;
}

function KnowsRoute({navigation}: P<'Knows'>) {
  const voice = useVoice();
  return (
    <KnowsScreen
      onBack={() => navigation.goBack()}
      onAsk={() => voice.talk('knows')}
    />
  );
}

function TasksRoute({navigation}: P<'Tasks'>) {
  const voice = useVoice();
  return (
    <TasksScreen
      refreshToken={useFocusToken() + voice.epoch}
      onBack={() => navigation.goBack()}
    />
  );
}

function RemindersRoute({navigation}: P<'Reminders'>) {
  return (
    <RemindersScreen
      refreshToken={useFocusToken()}
      onBack={() => navigation.goBack()}
    />
  );
}

function FamilyRoute({navigation}: P<'Family'>) {
  return (
    <FamilyScreen
      refreshToken={useFocusToken()}
      onBack={() => navigation.goBack()}
      onOpenRules={name => navigation.navigate('FamilyRules', {name})}
    />
  );
}

function FamilyRulesRoute({navigation, route}: P<'FamilyRules'>) {
  return (
    <FamilyRulesScreen
      name={route.params.name}
      onBack={() => navigation.goBack()}
    />
  );
}

function LaterRoute({navigation, route}: P<'Later'>) {
  const {colors, metrics} = useTheme();
  const name = strings.you[route.params.destination];
  return (
    <View style={{flex: 1, backgroundColor: colors.paper}}>
      <ScreenHeader title={name} onBack={() => navigation.goBack()} />
      <View style={{paddingHorizontal: metrics.screenPadding, paddingTop: 8}}>
        <Text variant="bodyLarge" color="inkMuted">
          {strings.notBuilt(name)}
        </Text>
      </View>
    </View>
  );
}

export function YouStack() {
  return (
    <Stack.Navigator screenOptions={{headerShown: false}}>
      <Stack.Screen name="YouHub" component={HubRoute} />
      <Stack.Screen name="People" component={PeopleRoute} />
      <Stack.Screen name="Blocked" component={BlockedRoute} />
      <Stack.Screen name="Knows" component={KnowsRoute} />
      <Stack.Screen name="Tasks" component={TasksRoute} />
      <Stack.Screen name="Reminders" component={RemindersRoute} />
      <Stack.Screen name="Family" component={FamilyRoute} />
      <Stack.Screen name="FamilyRules" component={FamilyRulesRoute} />
      <Stack.Screen name="Later" component={LaterRoute} />
    </Stack.Navigator>
  );
}
