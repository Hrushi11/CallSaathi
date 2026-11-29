import {contrastRatio} from '../src/lib/format';
import {metrics, palettes, typeScales} from '../src/theme/tokens';

describe('theme tokens', () => {
  it('exports light and dark palettes with identical keys', () => {
    expect(Object.keys(palettes.light).sort()).toEqual(
      Object.keys(palettes.dark).sort(),
    );
  });

  it('keeps the warm paper tones exactly as specified', () => {
    expect(palettes.light.paper).toBe('#FBFBF9');
    expect(palettes.dark.paper).toBe('#0E0F12');
  });

  it.each(['light', 'dark'] as const)(
    'meets 4.5:1 for body text pairings in %s',
    scheme => {
      const p = palettes[scheme];
      const pairs: [string, string][] = [
        [p.ink, p.paper],
        [p.ink, p.surface],
        [p.ink, p.surfaceSunken],
        [p.inkMuted, p.paper],
        [p.inkMuted, p.surface],
        [p.accentInk, p.accent],
        [p.ink, p.attentionWash],
        [p.ink, p.dangerWash],
        [p.ink, p.okWash],
        [p.accent, p.paper],
        [p.ok, p.paper],
        [p.attention, p.paper],
        [p.danger, p.paper],
      ];
      for (const [fg, bg] of pairs) {
        expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it('never goes below the minimum type size', () => {
    for (const v of Object.values(typeScales.default)) {
      expect(v.fontSize).toBeGreaterThanOrEqual(12);
    }
    for (const v of Object.values(typeScales.senior)) {
      expect(v.fontSize).toBeGreaterThanOrEqual(16);
    }
  });

  it('uses 48dp touch targets, 72dp in Senior', () => {
    expect(metrics.default.touchTarget).toBe(48);
    expect(metrics.senior.touchTarget).toBe(72);
  });
});
