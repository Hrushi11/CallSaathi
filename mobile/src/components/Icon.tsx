import React from 'react';
import {View, ViewStyle} from 'react-native';
import {useTheme} from '../theme/ThemeProvider';
import {Palette} from '../theme/tokens';

/**
 * Icons drawn from plain Views so the app needs no vector library yet.
 * DESIGN_SPEC asks for one 2dp-stroke set on a 24dp grid; this file is the
 * single place to swap in a proper SVG set once a library is approved.
 * Icons are decorative: the adjacent word carries the meaning.
 */
export type IconName =
  | 'dot'
  | 'alert'
  | 'play'
  | 'chevron'
  | 'check'
  | 'x'
  | 'mic'
  | 'home'
  | 'phone'
  | 'rules'
  | 'person';

type Props = {
  name: IconName;
  size?: number;
  color?: keyof Palette;
  /** Colour of the cut-out mark inside a filled glyph (alert). */
  knockout?: keyof Palette;
};

const STROKE = 2;

export function Icon({
  name,
  size = 24,
  color = 'ink',
  knockout = 'paper',
}: Props) {
  const {colors} = useTheme();
  const c = colors[color];
  const box: ViewStyle = {
    width: size,
    height: size,
    alignItems: 'center',
    justifyContent: 'center',
  };
  const hidden = {
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants' as const,
  };
  const u = size / 24;

  switch (name) {
    case 'dot':
      return (
        <View
          {...hidden}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: c,
          }}
        />
      );
    case 'alert':
      return (
        <View {...hidden} style={box}>
          <View
            style={{
              width: 0,
              height: 0,
              borderLeftWidth: size / 2,
              borderRightWidth: size / 2,
              borderBottomWidth: size * 0.88,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
              borderBottomColor: c,
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: size * 0.36,
              width: STROKE * u,
              height: size * 0.26,
              backgroundColor: colors[knockout],
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: size * 0.7,
              width: STROKE * u,
              height: STROKE * u,
              backgroundColor: colors[knockout],
            }}
          />
        </View>
      );
    case 'play':
      return (
        <View {...hidden} style={box}>
          <View
            style={{
              width: 0,
              height: 0,
              marginLeft: size * 0.12,
              borderTopWidth: size * 0.34,
              borderBottomWidth: size * 0.34,
              borderLeftWidth: size * 0.56,
              borderTopColor: 'transparent',
              borderBottomColor: 'transparent',
              borderLeftColor: c,
            }}
          />
        </View>
      );
    case 'chevron':
      return (
        <View {...hidden} style={box}>
          <View
            style={{
              width: size * 0.36,
              height: size * 0.36,
              marginRight: size * 0.12,
              borderTopWidth: STROKE,
              borderRightWidth: STROKE,
              borderColor: c,
              transform: [{rotate: '45deg'}],
            }}
          />
        </View>
      );
    case 'check':
      return (
        <View {...hidden} style={box}>
          <View
            style={{
              width: size * 0.56,
              height: size * 0.3,
              marginTop: -size * 0.12,
              borderLeftWidth: STROKE,
              borderBottomWidth: STROKE,
              borderColor: c,
              transform: [{rotate: '-45deg'}],
            }}
          />
        </View>
      );
    case 'x':
      return (
        <View {...hidden} style={box}>
          {['45deg', '-45deg'].map(r => (
            <View
              key={r}
              style={{
                position: 'absolute',
                width: size * 0.7,
                height: STROKE,
                backgroundColor: c,
                transform: [{rotate: r}],
              }}
            />
          ))}
        </View>
      );
    case 'mic':
      return (
        <View {...hidden} style={box}>
          {/* capsule */}
          <View
            style={{
              position: 'absolute',
              top: 2 * u,
              width: 8 * u,
              height: 12 * u,
              borderRadius: 4 * u,
              borderWidth: STROKE * u,
              borderColor: c,
            }}
          />
          {/* cradle */}
          <View
            style={{
              position: 'absolute',
              top: 9 * u,
              width: 14 * u,
              height: 8 * u,
              borderWidth: STROKE * u,
              borderTopWidth: 0,
              borderBottomLeftRadius: 7 * u,
              borderBottomRightRadius: 7 * u,
              borderColor: c,
            }}
          />
          {/* stem and base */}
          <View
            style={{
              position: 'absolute',
              top: 17 * u,
              width: STROKE * u,
              height: 3 * u,
              backgroundColor: c,
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: 20 * u,
              width: 8 * u,
              height: STROKE * u,
              borderRadius: u,
              backgroundColor: c,
            }}
          />
        </View>
      );
    case 'home':
      return (
        <View {...hidden} style={box}>
          <View
            style={{
              position: 'absolute',
              top: 5 * u,
              width: 11 * u,
              height: 11 * u,
              borderTopWidth: STROKE,
              borderLeftWidth: STROKE,
              borderColor: c,
              transform: [{rotate: '45deg'}],
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: 11 * u,
              width: 14 * u,
              height: 9 * u,
              borderWidth: STROKE,
              borderTopWidth: 0,
              borderBottomLeftRadius: 2 * u,
              borderBottomRightRadius: 2 * u,
              borderColor: c,
            }}
          />
        </View>
      );
    case 'phone':
      return (
        <View {...hidden} style={box}>
          <View
            style={{
              width: 12 * u,
              height: 18 * u,
              borderWidth: STROKE,
              borderRadius: 3 * u,
              borderColor: c,
              alignItems: 'center',
              justifyContent: 'flex-end',
            }}>
            <View
              style={{
                width: 4 * u,
                height: STROKE,
                marginBottom: 2 * u,
                backgroundColor: c,
              }}
            />
          </View>
        </View>
      );
    case 'rules':
      return (
        <View {...hidden} style={[box, {justifyContent: 'space-evenly'}]}>
          {[0.25, 0.65, 0.4].map((knob, i) => (
            <View
              key={i}
              style={{width: 16 * u, height: STROKE, backgroundColor: c}}>
              <View
                style={{
                  position: 'absolute',
                  left: 16 * u * knob,
                  top: -2 * u,
                  width: 6 * u - STROKE + 2,
                  height: 6 * u - STROKE + 2,
                  borderRadius: 3 * u,
                  borderWidth: STROKE,
                  borderColor: c,
                  backgroundColor: 'transparent',
                }}
              />
            </View>
          ))}
        </View>
      );
    case 'person':
      return (
        <View {...hidden} style={box}>
          <View
            style={{
              position: 'absolute',
              top: 3 * u,
              width: 8 * u,
              height: 8 * u,
              borderRadius: 4 * u,
              borderWidth: STROKE,
              borderColor: c,
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: 14 * u,
              width: 16 * u,
              height: 7 * u,
              borderWidth: STROKE,
              borderBottomWidth: 0,
              borderTopLeftRadius: 8 * u,
              borderTopRightRadius: 8 * u,
              borderColor: c,
            }}
          />
        </View>
      );
  }
}
