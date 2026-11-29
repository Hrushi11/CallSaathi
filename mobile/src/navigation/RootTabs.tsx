import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {useNavigation} from '@react-navigation/native';
import React from 'react';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Icon, IconName} from '../components/Icon';
import {useUndoBar} from '../components/UndoBar';
import {useVoice} from '../components/VoiceProvider';
import {HomeScreen} from '../screens/home/HomeScreen';
import {RulesScreen} from '../screens/rules/RulesScreen';
import {useFocusToken} from '../lib/useFocusToken';
import {strings} from '../strings';
import {CallsStack} from './CallsStack';
import {YouStack} from './YouStack';
import {useTheme} from '../theme/ThemeProvider';

export type RootTabParams = {
  Home: undefined;
  Calls: undefined;
  Rules: undefined;
  You: undefined;
};

const Tab = createBottomTabNavigator<RootTabParams>();

const icons: Record<keyof RootTabParams, IconName> = {
  Home: 'home',
  Calls: 'phone',
  Rules: 'rules',
  You: 'person',
};

function RulesTab() {
  const voice = useVoice();
  return (
    <RulesScreen
      refreshToken={useFocusToken() + voice.epoch}
      onTellMe={() => voice.talk('rules')}
    />
  );
}
function HomeTab() {
  const voice = useVoice();
  const notify = useUndoBar();
  const later = (name: string) => () => notify({text: strings.notBuilt(name)});
  const navigation = useNavigation();
  // Family lives inside the You tab; it never gets a tab of its own.
  const openInYou = (screen: string) => () =>
    navigation.navigate(...(['You', {screen, initial: false}] as never));
  const openFamily = openInYou('Family');
  return (
    <HomeScreen
      refreshToken={useFocusToken() + voice.epoch}
      actions={{
        onTalk: () => voice.talk('home'),
        onRepairForwarding: openInYou('Forwarding'),
        onRenew: openInYou('Plan'),
        onDemoCall: later(strings.home.tryDemo),
        onFamilyDetails: openFamily,
        onHelpFamily: openFamily,
      }}
    />
  );
}

function tabIcon(name: IconName) {
  const TabIcon = ({focused}: {focused: boolean}) => (
    <Icon name={name} color={focused ? 'accent' : 'inkMuted'} />
  );
  TabIcon.displayName = `TabIcon(${name})`;
  return TabIcon;
}

/** Exactly four tabs, icon plus label, always. Never a fifth (DESIGN_SPEC Navigation). */
export function RootTabs({onHomeLongPress}: {onHomeLongPress?: () => void}) {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      backBehavior="initialRoute"
      screenOptions={({route}) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarAllowFontScaling: true,
        tabBarLabelStyle: {
          fontSize: 13,
          lineHeight: 18,
          fontFamily: 'Inter_500Medium',
        },
        tabBarStyle: {
          height: 56 + insets.bottom,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.hairline,
          elevation: 0,
        },
        tabBarIcon: tabIcon(icons[route.name]),
      })}>
      <Tab.Screen
        name="Home"
        component={HomeTab}
        options={{tabBarLabel: strings.tabs.home}}
        listeners={
          onHomeLongPress ? {tabLongPress: onHomeLongPress} : undefined
        }
      />
      <Tab.Screen
        name="Calls"
        component={CallsStack}
        options={{tabBarLabel: strings.tabs.calls}}
      />
      <Tab.Screen
        name="Rules"
        component={RulesTab}
        options={{tabBarLabel: strings.tabs.rules}}
      />
      <Tab.Screen
        name="You"
        component={YouStack}
        options={{tabBarLabel: strings.tabs.you}}
      />
    </Tab.Navigator>
  );
}
