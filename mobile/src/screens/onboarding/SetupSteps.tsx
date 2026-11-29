import React, {useState} from 'react';
import {Pressable, StyleSheet, Switch, View} from 'react-native';
import {useApi} from '../../api/ApiProvider';
import {
  ConsentChoices,
  ContactScope,
  LanguageCode,
  PermissionKind,
  Sim,
} from '../../api/types';
import {usePlayback} from '../../components/AudioProvider';
import {Button} from '../../components/Button';
import {Icon} from '../../components/Icon';
import {Text} from '../../components/Text';
import {strings} from '../../strings';
import {useTheme} from '../../theme/ThemeProvider';
import {permissionOrder} from './flow';
import {StepLayout} from './StepLayout';

const languages: {code: LanguageCode; own: string; english: string}[] = [
  {code: 'hi', own: 'हिन्दी', english: 'Hindi'},
  {code: 'hinglish', own: 'Hinglish', english: 'Hindi and English mixed'},
  {code: 'en', own: 'English', english: 'Indian English'},
  {code: 'ta', own: 'தமிழ்', english: 'Tamil'},
  {code: 'bn', own: 'বাংলা', english: 'Bengali'},
];

function LanguageRow({
  lang,
  selected,
  onSelect,
}: {
  lang: (typeof languages)[number];
  selected: boolean;
  onSelect: () => void;
}) {
  const {colors} = useTheme();
  const api = useApi();
  const sample = usePlayback(`lang-${lang.code}`, api.onboarding.namePreview());
  return (
    <Pressable
      testID={`lang-${lang.code}`}
      accessibilityRole="radio"
      accessibilityState={{selected}}
      onPress={onSelect}
      style={[
        styles.langRow,
        {
          backgroundColor: selected ? colors.accentWash : colors.surface,
          borderColor: selected ? colors.accent : colors.hairline,
          borderWidth: selected ? 2 : 1,
        },
      ]}>
      <View style={styles.flex}>
        <Text variant="headline">{lang.own}</Text>
        <Text variant="caption" color="inkMuted">
          {lang.english}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.onb.language.hear(lang.english)}
        onPress={sample.toggle}
        style={styles.iconButton}>
        <Icon name="speaker" color="inkMuted" />
      </Pressable>
    </Pressable>
  );
}

/** Language first, each in its own script (P-03). */
export function LanguageStep({onNext}: {onNext: (code: LanguageCode) => void}) {
  const s = strings.onb.language;
  const [picked, setPicked] = useState<LanguageCode | null>(null);
  return (
    <StepLayout
      testID="step-language"
      footer={
        <Button
          testID="language-next"
          label={s.next}
          disabled={!picked}
          onPress={() => picked && onNext(picked)}
        />
      }>
      <Text variant="title" accessibilityRole="header">
        {s.title}
      </Text>
      <Text variant="body" color="inkMuted" style={styles.gapSm}>
        {s.body}
      </Text>
      <View style={styles.gapXl}>
        {languages.map(lang => (
          <LanguageRow
            key={lang.code}
            lang={lang}
            selected={picked === lang.code}
            onSelect={() => setPicked(lang.code)}
          />
        ))}
      </View>
    </StepLayout>
  );
}

const choiceKeys = ['contacts', 'calendar', 'family', 'improve'] as const;

/**
 * The itemised notice (P-04): what, why, how long, then four separate
 * choices. Product improvement is off and visibly off. No "Accept all".
 */
export function ConsentStep({
  onBack,
  onNext,
}: {
  onBack: () => void;
  onNext: (choices: ConsentChoices) => void;
}) {
  const {colors, metrics} = useTheme();
  const s = strings.onb.consent;
  const [choices, setChoices] = useState<ConsentChoices>({
    contacts: true,
    calendar: false,
    family: false,
    improve: false,
  });
  const [adult, setAdult] = useState(false);
  const card = {
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: metrics.radiusCard,
    backgroundColor: colors.surface,
  };
  return (
    <StepLayout
      testID="step-consent"
      onBack={onBack}
      footer={
        <Button
          testID="consent-agree"
          label={s.agree}
          disabled={!adult}
          onPress={() => onNext(choices)}
        />
      }>
      <Text variant="title" accessibilityRole="header">
        {s.title}
      </Text>
      <Text variant="body" color="inkMuted" style={styles.gapSm}>
        {s.body}
      </Text>
      <View style={[card, styles.gapXl]}>
        {s.rows.map(([what, why, kept], i) => (
          <View
            key={what}
            style={[
              styles.notice,
              {
                paddingHorizontal: metrics.cardPadding,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: colors.hairline,
              },
            ]}>
            <Text variant="label">{what}</Text>
            <Text variant="body" color="inkMuted">
              {why}
            </Text>
            <Text variant="caption" color="inkFaint">
              {kept}
            </Text>
          </View>
        ))}
      </View>
      <Text variant="label" style={styles.gapXl}>
        {s.choices}
      </Text>
      {choiceKeys.map(key => {
        const [label, why] = s.choice[key];
        return (
          <View key={key} style={styles.choice}>
            <View style={styles.flex}>
              <Text variant="bodyLarge">{label}</Text>
              {why ? (
                <Text variant="caption" color="inkMuted">
                  {why}
                </Text>
              ) : null}
            </View>
            <Switch
              testID={`consent-${key}`}
              accessibilityLabel={label}
              value={choices[key]}
              onValueChange={v => setChoices(c => ({...c, [key]: v}))}
              trackColor={{false: colors.hairline, true: colors.accent}}
              thumbColor={colors.surface}
              ios_backgroundColor={colors.hairline}
            />
          </View>
        );
      })}
      <View
        style={[
          styles.promise,
          {
            padding: metrics.cardPadding,
            borderRadius: metrics.radiusCard,
            backgroundColor: colors.okWash,
          },
        ]}>
        <Text variant="body">{s.promise}</Text>
      </View>
      <Pressable
        testID="consent-adult"
        accessibilityRole="checkbox"
        accessibilityState={{checked: adult}}
        onPress={() => setAdult(a => !a)}
        style={styles.adult}>
        <View
          style={[
            styles.checkbox,
            {
              borderColor: adult ? colors.accent : colors.inkFaint,
              backgroundColor: adult ? colors.accent : 'transparent',
            },
          ]}>
          {adult ? <Icon name="check" size={16} color="accentInk" /> : null}
        </View>
        <Text variant="bodyLarge" style={styles.adultText}>
          {s.adult}
        </Text>
      </Pressable>
    </StepLayout>
  );
}

const scopes: Exclude<ContactScope, 'none'>[] = ['priority', 'groups', 'all'];

type PermissionProps = {
  kind: PermissionKind;
  onBack: () => void;
  /** `scope` is set only for contacts, and only when granted. */
  onNext: (granted: boolean, scope?: ContactScope) => void;
};

/**
 * One permission per screen (P-05). The explanation always comes before
 * the system dialog. "Not now" is a real option: it leads to a screen that
 * names exactly what stops working, and setup carries on (P-06).
 */
export function PermissionStep({kind, onBack, onNext}: PermissionProps) {
  const {colors, metrics} = useTheme();
  const api = useApi();
  const s = strings.onb.perm;
  const [denied, setDenied] = useState(false);
  const [scope, setScope] = useState<ContactScope>('priority');
  const index = permissionOrder.indexOf(kind);
  const [title, body] = s.ask[kind];

  const ask = () => {
    api.onboarding
      .requestPermission(kind)
      .then(granted => {
        if (granted) {
          onNext(true, kind === 'contacts' ? scope : undefined);
        } else {
          setDenied(true);
        }
      })
      .catch(() => setDenied(true));
  };

  if (denied) {
    return (
      <StepLayout
        testID={`step-denied-${kind}`}
        onBack={() => setDenied(false)}
        footer={
          <>
            <Button
              testID="denied-continue"
              label={s.continueAnyway}
              onPress={() => onNext(false)}
            />
            <View style={styles.gapSm} />
            <Button kind="text" label={s.letMeAllow} onPress={ask} />
          </>
        }>
        <View
          style={{
            padding: metrics.cardPadding,
            borderRadius: metrics.radiusCard,
            backgroundColor: colors.attentionWash,
          }}>
          <View style={styles.row}>
            <Icon name="alert" color="attention" />
            <Text variant="headline" style={styles.withoutTitle}>
              {s.without}
            </Text>
          </View>
          {s.lost[kind].map((line, i, all) => {
            const kept = i === all.length - 1;
            return (
              <View key={line} style={[styles.row, styles.lostRow]}>
                <Icon
                  name={kept ? 'check' : 'x'}
                  size={16}
                  color={kept ? 'ok' : 'inkMuted'}
                />
                <Text variant="body" style={styles.lostText}>
                  {line}
                </Text>
              </View>
            );
          })}
        </View>
      </StepLayout>
    );
  }

  return (
    <StepLayout
      testID={`step-perm-${kind}`}
      onBack={onBack}
      footer={
        <>
          <Button testID="perm-allow" label={s.allow} onPress={ask} />
          <View style={styles.gapSm} />
          <Button
            testID="perm-not-now"
            kind="text"
            tone="inkMuted"
            label={s.notNow}
            onPress={() => setDenied(true)}
          />
        </>
      }>
      <Text variant="label" color="inkMuted">
        {s.step(index + 1)}
      </Text>
      <View
        style={styles.dots}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        {permissionOrder.map((p, i) => (
          <View
            key={p}
            style={[
              styles.dot,
              {backgroundColor: i <= index ? colors.accent : colors.hairline},
            ]}
          />
        ))}
      </View>
      <Text variant="title" accessibilityRole="header" style={styles.gapXxl}>
        {title}
      </Text>
      <Text variant="bodyLarge" color="inkMuted" style={styles.gapMd}>
        {body}
      </Text>
      {kind === 'contacts' ? (
        <View style={styles.gapXl}>
          {scopes.map(key => {
            const [label, consequence] = s.scope[key];
            const selected = scope === key;
            return (
              <Pressable
                key={key}
                testID={`scope-${key}`}
                accessibilityRole="radio"
                accessibilityState={{selected}}
                onPress={() => setScope(key)}
                style={styles.scope}>
                <View
                  style={[
                    styles.radio,
                    {borderColor: selected ? colors.accent : colors.inkFaint},
                  ]}>
                  {selected ? (
                    <View
                      style={[
                        styles.radioDot,
                        {backgroundColor: colors.accent},
                      ]}
                    />
                  ) : null}
                </View>
                <View style={styles.flex}>
                  <Text variant="bodyLarge">
                    {key === 'priority' ? `${label} (${s.recommended})` : label}
                  </Text>
                  <Text variant="caption" color="inkMuted">
                    {consequence}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </StepLayout>
  );
}

/** Dual-SIM phones only (P-07): the unchosen SIM is plainly "not protected". */
export function SimStep({
  sims,
  onBack,
  onNext,
}: {
  sims: Sim[];
  onBack: () => void;
  onNext: (sim: Sim) => void;
}) {
  const {colors} = useTheme();
  const s = strings.onb.sim;
  const [picked, setPicked] = useState<Sim | null>(null);
  return (
    <StepLayout
      testID="step-sim"
      onBack={onBack}
      footer={
        <Button
          testID="sim-next"
          label={s.next}
          disabled={!picked}
          onPress={() => picked && onNext(picked)}
        />
      }>
      <Text variant="title" accessibilityRole="header">
        {s.title}
      </Text>
      <Text variant="body" color="inkMuted" style={styles.gapSm}>
        {s.body}
      </Text>
      <View style={styles.gapXl}>
        {sims.map(sim => {
          const selected = picked?.slot === sim.slot;
          return (
            <Pressable
              key={sim.slot}
              testID={`sim-${sim.slot}`}
              accessibilityRole="radio"
              accessibilityState={{selected}}
              onPress={() => setPicked(sim)}
              style={[
                styles.langRow,
                {
                  backgroundColor: selected
                    ? colors.accentWash
                    : colors.surface,
                  borderColor: selected ? colors.accent : colors.hairline,
                  borderWidth: selected ? 2 : 1,
                },
              ]}>
              <View style={styles.flex}>
                <Text variant="headline" weight="500" tabular>
                  {s.row(sim.slot, sim.operator, sim.last4)}
                </Text>
                {picked && !selected ? (
                  <View
                    style={[
                      styles.notProtected,
                      {backgroundColor: colors.attentionWash},
                    ]}>
                    <Text variant="caption" color="attention">
                      {s.notProtected}
                    </Text>
                  </View>
                ) : null}
              </View>
              {selected ? <Icon name="check" color="accent" /> : null}
            </Pressable>
          );
        })}
      </View>
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  row: {flexDirection: 'row', alignItems: 'center'},
  gapSm: {marginTop: 8},
  gapMd: {marginTop: 12},
  gapXl: {marginTop: 24},
  gapXxl: {marginTop: 32},
  langRow: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 8,
    marginBottom: 8,
    borderRadius: 12,
  },
  iconButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: {paddingVertical: 12},
  choice: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  promise: {marginTop: 16},
  adult: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 4,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adultText: {marginLeft: 12},
  dots: {flexDirection: 'row', marginTop: 8},
  dot: {width: 8, height: 8, borderRadius: 4, marginRight: 8},
  withoutTitle: {marginLeft: 12},
  lostRow: {marginTop: 12},
  lostText: {flex: 1, marginLeft: 10},
  scope: {minHeight: 56, flexDirection: 'row', alignItems: 'center'},
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {width: 10, height: 10, borderRadius: 5},
  notProtected: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
});
