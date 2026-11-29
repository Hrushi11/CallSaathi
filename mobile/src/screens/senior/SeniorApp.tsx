import React, {useCallback, useState} from 'react';
import {Linking, Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useApi} from '../../api/ApiProvider';
import {SeniorCall, SeniorData} from '../../api/types';
import {usePlayback} from '../../components/AudioProvider';
import {BigButton} from '../../components/BigButton';
import {ErrorCard} from '../../components/ErrorCard';
import {Icon} from '../../components/Icon';
import {Skeleton} from '../../components/Skeleton';
import {StateLine} from '../../components/StateLine';
import {Text} from '../../components/Text';
import {useUndoBar} from '../../components/UndoBar';
import {useLoad} from '../../lib/useLoad';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {SeniorPromptView} from './SeniorPrompts';
import {clockWords, nameList, seniorQuietChoices} from './seniorTime';

const s = strings.senior;
type View3 = 'home' | 'who' | 'quiet' | 'family';

function Bar({title, onBack}: {title: string; onBack: () => void}) {
  return (
    <View style={styles.bar}>
      <Pressable
        testID="senior-back"
        accessibilityRole="button"
        accessibilityLabel={strings.detail.back}
        onPress={onBack}
        style={styles.back}>
        <Icon name="back" size={32} />
      </Pressable>
      <Text variant="title" accessibilityRole="header" style={styles.flex}>
        {title}
      </Text>
    </View>
  );
}

function CallRow({call}: {call: SeniorCall}) {
  const {colors, metrics} = useTheme();
  const audio = usePlayback(`senior-${call.id}`, call.audio);
  if (call.scam) {
    return (
      <View
        testID={`senior-call-${call.id}`}
        style={[
          styles.callRow,
          {
            padding: metrics.cardPadding,
            borderRadius: metrics.radiusCard,
            backgroundColor: colors.dangerWash,
            borderColor: colors.hairline,
          },
        ]}>
        <Text variant="bodyLarge" style={styles.flex}>
          {call.gist}
        </Text>
      </View>
    );
  }
  return (
    <View
      testID={`senior-call-${call.id}`}
      style={[
        styles.callRow,
        {
          padding: metrics.cardPadding,
          borderRadius: metrics.radiusCard,
          backgroundColor: colors.surface,
          borderColor: colors.hairline,
        },
      ]}>
      <View style={styles.flex}>
        <Text variant="bodyLarge">{call.who}</Text>
        <Text variant="body">{call.gist}</Text>
      </View>
      {audio.available ? (
        <Pressable
          testID={`senior-play-${call.id}`}
          accessibilityRole="button"
          accessibilityLabel={`${audio.playing ? strings.calls.pause : strings.calls.play}, ${call.who}`}
          onPress={audio.toggle}
          style={[styles.play, {backgroundColor: colors.accentWash}]}>
          <Icon
            name={audio.playing ? 'pause' : 'play'}
            size={28}
            color="accent"
          />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * The senior's entire app (P-47 to P-49): one screen, three buttons, each
 * opening one full-screen view. No tabs, no settings, no scroll on Home.
 * It is the same product at a second scale, not a cut-down version.
 */
export function SeniorApp() {
  const {colors, metrics} = useTheme();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const notify = useUndoBar();
  const fetcher = useCallback(() => api.getSenior(), [api]);
  const {state, reload, refresh} = useLoad(fetcher);
  const [view, setView] = useState<View3>('home');

  const root = [
    styles.root,
    {backgroundColor: colors.paper, paddingTop: insets.top},
  ];
  const pad = {paddingHorizontal: metrics.screenPadding};
  const home = () => setView('home');

  if (state.phase !== 'ready') {
    return (
      <View style={[root, pad]}>
        <View style={styles.loading}>
          {state.phase === 'error' ? (
            <ErrorCard
              testID="senior-error"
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

  const data: SeniorData = state.data;

  if (data.prompt) {
    const prompt = data.prompt;
    return (
      <SeniorPromptView
        prompt={prompt}
        onAnswer={choice => {
          api
            .answerSeniorPrompt(prompt.id, choice)
            .then(refresh)
            .catch(() => notify({text: strings.actionFailed}));
        }}
      />
    );
  }

  if (view === 'who') {
    const groups: {when: string; calls: SeniorCall[]}[] = [];
    for (const call of data.calls) {
      const last = groups[groups.length - 1];
      if (last && last.when === call.when) {
        last.calls.push(call);
      } else {
        groups.push({when: call.when, calls: [call]});
      }
    }
    return (
      <View style={root}>
        <Bar title={s.whoTitle} onBack={home} />
        {data.calls.length === 0 ? (
          <View testID="senior-nobody" style={[styles.centred, pad]}>
            <Text variant="bodyLarge" align="center">
              {s.nobody}
            </Text>
          </View>
        ) : (
          <>
            <ScrollView contentContainerStyle={[pad, styles.list]}>
              {groups.map(group => (
                <View key={group.when}>
                  <Text variant="body" style={styles.when}>
                    {group.when}
                  </Text>
                  {group.calls.map(call => (
                    <View key={call.id} style={styles.rowGap}>
                      <CallRow call={call} />
                    </View>
                  ))}
                </View>
              ))}
            </ScrollView>
            <View style={[pad, {paddingBottom: insets.bottom + 16}]}>
              <BigButton
                testID="senior-hear-all"
                kind="accent"
                icon="play"
                label={s.hearAll}
                onPress={() => notify({text: strings.notBuilt(s.hearAll)})}
              />
            </View>
          </>
        )}
      </View>
    );
  }

  if (view === 'quiet') {
    const quietUntil = data.quietUntil;
    return (
      <View style={root}>
        <Bar title={s.quietTitle} onBack={home} />
        {quietUntil ? (
          <View testID="senior-quiet-on" style={[styles.centred, pad]}>
            <Icon name="check" size={64} color="ok" />
            <Text variant="title" align="center" style={styles.gapLg}>
              {s.quietUntil(clockWords(quietUntil))}
            </Text>
            <View style={styles.stretch}>
              <BigButton
                testID="senior-quiet-off"
                label={s.turnOff}
                onPress={() => {
                  api
                    .seniorEndQuiet()
                    .then(refresh)
                    .catch(() => {});
                }}
              />
            </View>
          </View>
        ) : (
          <View style={[pad, styles.list]}>
            <Text variant="bodyLarge">
              {data.reachable.length > 0
                ? s.quietBody(nameList(data.reachable))
                : s.quietBodyNobody}
            </Text>
            <View style={styles.gapLg} />
            {seniorQuietChoices().map(choice => (
              <View key={choice.key} style={styles.buttonGap}>
                <BigButton
                  testID={`senior-quiet-${choice.key}`}
                  label={choice.label}
                  onPress={() => {
                    api
                      .seniorStartQuiet(choice.until.toISOString())
                      .then(refresh)
                      .catch(() => {});
                  }}
                />
              </View>
            ))}
          </View>
        )}
      </View>
    );
  }

  if (view === 'family') {
    return (
      <View style={root}>
        <Bar title={s.familyTitle} onBack={home} />
        <View style={[pad, styles.list]}>
          {data.family.slice(0, 3).map(person => (
            <View key={person.id} style={styles.buttonGap}>
              <BigButton
                testID={`senior-family-${person.id}`}
                initial={person.name.charAt(0)}
                label={person.name}
                onPress={() => {
                  Linking.openURL(`tel:${person.number}`).catch(() => {});
                }}
              />
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View testID="senior-home" style={root}>
      <StateLine
        kind={data.answering ? 'ok' : 'attention'}
        text={data.answering ? s.answering : s.notAnswering}
      />
      <View style={[pad, styles.homeButtons]}>
        {data.answering ? null : (
          <View style={styles.buttonGap}>
            <BigButton
              testID="senior-fix"
              kind="accent"
              label={s.fix}
              onPress={() => notify({text: strings.notBuilt(s.fix)})}
            />
          </View>
        )}
        <View style={styles.buttonGap}>
          <BigButton
            testID="senior-who"
            icon="phone"
            label={s.whoCalled}
            onPress={() => setView('who')}
          />
        </View>
        <View style={styles.buttonGap}>
          <BigButton
            testID="senior-quiet"
            icon="bell-off"
            label={s.dontDisturb}
            onPress={() => setView('quiet')}
          />
        </View>
        <View style={styles.buttonGap}>
          <BigButton
            testID="senior-family"
            icon="heart"
            label={s.callFamily}
            onPress={() => setView('family')}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},
  stretch: {alignSelf: 'stretch', marginTop: 32},
  loading: {paddingTop: 48},
  bar: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  back: {width: 56, height: 56, alignItems: 'center', justifyContent: 'center'},
  centred: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  list: {paddingTop: 8, paddingBottom: 24},
  when: {marginTop: 12, marginBottom: 8},
  rowGap: {marginBottom: 12},
  callRow: {
    minHeight: 96,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  play: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginLeft: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gapLg: {marginTop: 24},
  buttonGap: {marginBottom: 20},
  homeButtons: {paddingTop: 32},
});
