import React from 'react';
import {StyleSheet, View} from 'react-native';
import {Button} from '../../components/Button';
import {Text} from '../../components/Text';
import {strings} from '../../strings';
import {StepLayout} from './StepLayout';

/**
 * The first screen (P-01): one sentence, one button, and the price, which
 * is stated here before any permission is ever requested (US-ACC-1).
 */
export function PromiseStep({onNext}: {onNext: () => void}) {
  const s = strings.onb.promise;
  return (
    <StepLayout
      testID="step-promise"
      footer={
        <>
          <Button testID="promise-start" label={s.start} onPress={onNext} />
          <Text
            variant="caption"
            color="inkMuted"
            align="center"
            tabular
            style={styles.price}>
            {s.price}
          </Text>
        </>
      }>
      <View style={styles.space} />
      <Text variant="display" accessibilityRole="header">
        {s.title}
      </Text>
      <Text variant="bodyLarge" color="inkMuted" style={styles.body}>
        {s.body}
      </Text>
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  space: {height: '30%'},
  body: {marginTop: 16},
  price: {marginTop: 12},
});
