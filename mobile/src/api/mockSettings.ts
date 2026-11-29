import {MOCK_SAATHI_NUMBER} from './mockOnboarding';
import {Settings} from './types';

function daysAhead(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
}

export function demoSettings(broken: boolean): Settings {
  return {
    userName: 'Rohan',
    language: 'en',
    callerLanguages: ['hi', 'hinglish', 'en'],
    voiceId: 'en-asha',
    voices: [
      {
        id: 'en-asha',
        name: 'Asha',
        description: 'a woman’s voice',
        language: 'en',
      },
      {
        id: 'en-vikram',
        name: 'Vikram',
        description: 'a man’s voice',
        language: 'en',
      },
      {
        id: 'hi-asha',
        name: 'Asha',
        description: 'a woman’s voice',
        language: 'hi',
      },
      {
        id: 'hi-vikram',
        name: 'Vikram',
        description: 'a man’s voice',
        language: 'hi',
      },
    ],
    audioRetention: 30,
    transcriptRetention: 90,
    choices: {contacts: true, calendar: false, family: false, improve: false},
    forwarding: {
      operator: 'Jio',
      number: MOCK_SAATHI_NUMBER,
      checkedAt: new Date(Date.now() - 20 * 60000).toISOString(),
      conditions: {
        busy: 'done',
        no_answer: broken ? 'failed' : 'done',
        unreachable: 'done',
      },
    },
    rhythm: {preset: 'two_hourly', autoPlay: false, holdInMeetings: true},
    plan: {
      pricePerMonth: 299,
      renewsOn: daysAhead(14),
      paidWith: 'UPI ••••@okaxis',
      payees: [{name: 'You'}, {name: 'Amma', price: 299}],
    },
  };
}
