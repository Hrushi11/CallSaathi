import React, {useState} from 'react';
import {Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {useTheme} from '../theme/ThemeProvider';
import {Icon} from './Icon';
import {Text} from './Text';

type Props = {
  children: React.ReactNode;
  actionLabel: string;
  onAction: () => void;
  testID?: string;
};

const ACTION_WIDTH = 72;

/**
 * Swipe left to reveal one destructive action. Swiping is never the only
 * path: a long-press and an accessibility action do the same thing.
 */
export function SwipeRow({children, actionLabel, onAction, testID}: Props) {
  const {colors} = useTheme();
  const [width, setWidth] = useState(0);
  return (
    <View
      testID={testID}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      accessibilityActions={[{name: 'delete', label: actionLabel}]}
      onAccessibilityAction={e => {
        if (e.nativeEvent.actionName === 'delete') {
          onAction();
        }
      }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToOffsets={[0, ACTION_WIDTH]}
        decelerationRate="fast"
        bounces={false}
        overScrollMode="never">
        <Pressable
          onLongPress={onAction}
          style={{width: width || undefined, minWidth: width}}>
          {children}
        </Pressable>
        <Pressable
          testID={testID ? `${testID}-action` : undefined}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onAction}
          style={[styles.action, {backgroundColor: colors.dangerWash}]}>
          <Icon name="trash" size={20} color="danger" />
          <Text variant="caption" color="danger">
            {actionLabel}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  action: {
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
