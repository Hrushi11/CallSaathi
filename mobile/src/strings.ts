/**
 * User-facing copy. Strings are verbatim from DESIGN_SPEC.md and are
 * load-bearing: do not rewrite, shorten or add exclamation marks.
 * English only for now; the other launch languages are written natively
 * later (LNG-6), not translated from these.
 */
export const strings = {
  tabs: {home: 'Home', calls: 'Calls', rules: 'Rules', you: 'You'},
  stateLine: {
    answering: 'Answering your calls',
    notAnswering: 'Not answering — tap to fix',
    paymentNeeded: 'Not answering — payment needed',
    trouble: 'Saathi is having trouble',
    checking: 'Checking…',
  },
  strips: {
    offline: 'No connection — I’ll text you anything urgent',
    outage: 'Your calls are going to voicemail. I’ll tell you when I’m back.',
  },
  home: {
    emptyLine1: 'Nothing yet today.',
    emptyLine2: 'I’ll tell you when someone calls.',
    tryDemo: 'Try the demo call',
    holdToTalk: 'Hold to talk',
    micDisabled: 'Microphone permission needed — tap to grant',
    earlierToday: 'Earlier today',
    lastUpdated: (time: string) => `last updated ${time}`,
    play: 'Play',
    loadError: 'I couldn’t load this.',
    retry: 'Try again',
  },
  repair: {
    simTitle: 'Your new SIM turned off call forwarding.',
    simBody: (time: string) =>
      `Strangers are reaching you directly since ${time}.`,
    simAction: 'Turn it back on',
    planTitle: (date: string) => `Your plan ended on ${date}`,
    planBody: 'You can still talk to me and read old messages.',
    planAction: 'Renew',
  },
  notBuilt: (name: string) => `${name} is not built yet.`,
} as const;
