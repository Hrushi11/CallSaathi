/**
 * Script detection for type. Indian scripts use their Noto Sans family and
 * need 2dp more line height than Latin (DESIGN_SPEC "Type").
 */
export type Script = 'latin' | 'devanagari';

export function scriptOf(text: string): Script {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 0x0900 && c <= 0x097f) {
      return 'devanagari';
    }
  }
  return 'latin';
}

export type Weight = '400' | '500' | '600';

const families: Record<Script, Record<Weight, string>> = {
  latin: {
    '400': 'Inter_400Regular',
    '500': 'Inter_500Medium',
    '600': 'Inter_600SemiBold',
  },
  devanagari: {
    '400': 'NotoSansDevanagari_400Regular',
    '500': 'NotoSansDevanagari_500Medium',
    '600': 'NotoSansDevanagari_600SemiBold',
  },
};

export function fontFamily(script: Script, weight: Weight): string {
  return families[script][weight];
}

/** Extra line height, in dp, a script needs over Latin. */
export function extraLeading(script: Script): number {
  return script === 'latin' ? 0 : 2;
}
