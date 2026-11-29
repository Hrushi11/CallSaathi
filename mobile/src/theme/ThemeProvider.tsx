import React, {createContext, useContext, useMemo} from 'react';
import {useColorScheme} from 'react-native';
import {
  ColorScheme,
  Metrics,
  Palette,
  Scale,
  TypeStyle,
  TypeVariant,
  metrics,
  palettes,
  typeScales,
} from './tokens';

export type Theme = {
  scheme: ColorScheme;
  scale: Scale;
  colors: Palette;
  type: Record<TypeVariant, TypeStyle>;
  metrics: Metrics;
};

export function buildTheme(scheme: ColorScheme, scale: Scale): Theme {
  return {
    scheme,
    scale,
    colors: palettes[scheme],
    type: typeScales[scale],
    metrics: metrics[scale],
  };
}

const ThemeContext = createContext<Theme>(buildTheme('light', 'default'));

type Props = {
  /** Force a scheme. Defaults to the system setting. */
  scheme?: ColorScheme;
  /** Senior mode is a theme scale, not a separate app. */
  scale?: Scale;
  children: React.ReactNode;
};

export function ThemeProvider({scheme, scale = 'default', children}: Props) {
  const system = useColorScheme();
  const resolved: ColorScheme =
    scheme ?? (system === 'dark' ? 'dark' : 'light');
  const theme = useMemo(() => buildTheme(resolved, scale), [resolved, scale]);
  return (
    <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
