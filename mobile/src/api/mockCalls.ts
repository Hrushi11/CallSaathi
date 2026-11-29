import {CallDetail} from './types';

// A short neutral tone stands in for call recordings in the mock.
const sample: number = require('../../assets/mock/sample.wav');

function at(daysAgo: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function blockedUntil(): string {
  const d = new Date();
  d.setDate(d.getDate() + 29);
  return d.toISOString();
}

const say = (text: string) => ({text});

/** The cards drawn in DESIGN_SPEC P-20 to P-24, plus their detail. */
export function demoCalls(): CallDetail[] {
  const base = {userLanguage: 'English', flags: []};
  return [
    {
      ...base,
      id: 'c1',
      at: at(0, 11, 10),
      callerName: 'Rahul Mehta',
      callerNumber: '+919876543210',
      callerLabel: 'Rahul',
      outcome: 'message',
      gist: 'Wants to meet at 7 pm',
      durationSec: 31,
      audio: sample,
      message: {
        who: 'Rahul Mehta',
        body: 'Wants to meet at 7 pm',
        when: at(0, 19, 0),
        callbackSameNumber: true,
      },
      transcript: [
        {
          speaker: 'agent',
          segments: [
            say(
              'Hello, I’m Rohan’s AI assistant on a recorded line. May I know what this is about?',
            ),
          ],
        },
        {
          speaker: 'caller',
          segments: [
            say('This is Rahul. Tell Rohan we should meet at '),
            {text: '7', uncertain: true},
            say(' this evening.'),
          ],
        },
        {
          speaker: 'agent',
          segments: [
            say(
              'I’ll tell him you’d like to meet at 7 pm today. Is this the best number for you?',
            ),
          ],
        },
        {speaker: 'caller', segments: [say('Yes, this one.')]},
        {
          speaker: 'agent',
          segments: [say('Thank you. He is free after 5.')],
        },
      ],
    },
    {
      ...base,
      id: 'c2',
      at: at(0, 10, 40),
      callerName: 'Priya Sharma',
      callerNumber: '+919876548832',
      callerLabel: 'Priya',
      outcome: 'put_through',
      durationSec: 72,
      audio: sample,
    },
    {
      ...base,
      id: 'c3',
      at: at(0, 10, 2),
      callerNumber: '+919812344471',
      callerLabel: 'Caller',
      outcome: 'declined',
      category: 'sales',
      gist: 'Pre-approved personal loan',
      durationSec: 12,
      audio: sample,
    },
    {
      ...base,
      id: 'c4',
      at: at(0, 9, 40),
      callerNumber: '+919830012290',
      callerLabel: 'Caller',
      outcome: 'declined',
      category: 'sales',
      gist: 'Credit card upgrade offer',
      durationSec: 9,
      audio: sample,
    },
    {
      ...base,
      id: 'c9',
      at: at(0, 9, 15),
      callerName: 'Lakshmi Iyer',
      callerNumber: '+919840055123',
      callerLabel: 'Lakshmi',
      outcome: 'message',
      gist: 'Asks if you can come at 10 tomorrow morning',
      durationSec: 26,
      audio: sample,
      language: {own: 'தமிழ்', english: 'Tamil'},
      message: {
        who: 'Lakshmi Iyer',
        body: 'Asks if you can come at 10 tomorrow morning',
        callbackSameNumber: true,
      },
      originalTranscript: [
        {
          speaker: 'agent',
          segments: [
            say(
              'வணக்கம், நான் ரோஹனின் AI உதவியாளர். இந்த அழைப்பு பதிவு செய்யப்படுகிறது. என்ன விஷயமாக அழைக்கிறீர்கள்?',
            ),
          ],
        },
        {
          speaker: 'caller',
          segments: [
            say(
              'நான் லக்ஷ்மி பேசுகிறேன். நாளை காலை பத்து மணிக்கு வர முடியுமா என்று கேட்க அழைத்தேன்.',
            ),
          ],
        },
      ],
    },
    {
      ...base,
      id: 'c5',
      at: at(1, 14, 30),
      callerNumber: '+919700011122',
      callerLabel: 'Caller',
      outcome: 'scam',
      scamTier: 'likely',
      gist: 'Claimed to be police, asked for money',
      durationSec: 21,
      audio: sample,
      scam: {
        claimed: 'To be a police officer',
        askedFor: 'A money transfer to avoid arrest',
        blockedUntil: blockedUntil(),
      },
      transcript: [
        {
          speaker: 'caller',
          segments: [
            say(
              'This is the police. A parcel in this number’s name contains drugs.',
            ),
          ],
        },
        {
          speaker: 'agent',
          segments: [
            say('May I have your name and your station’s landline number?'),
          ],
        },
        {
          speaker: 'caller',
          segments: [
            say(
              'There is no time. Transfer 50,000 rupees to the verification account immediately.',
            ),
          ],
        },
        {
          speaker: 'agent',
          segments: [say('This call is being ended. Goodbye.')],
        },
      ],
    },
    {
      ...base,
      id: 'c6',
      at: at(1, 12, 5),
      callerNumber: '+919655500871',
      callerLabel: 'Caller',
      outcome: 'message',
      scamTier: 'suspicious',
      gist: 'Said he was from your bank',
      durationSec: 34,
      audio: sample,
      scam: {
        claimed: 'To be from your bank',
        askedFor: 'To speak to you about your account',
      },
    },
    {
      ...base,
      id: 'c10',
      at: at(1, 11, 20),
      callerNumber: '+919611100234',
      callerLabel: 'Caller',
      outcome: 'message',
      scamTier: 'suspicious',
      scamVariant: 'impersonation',
      gist: 'Said they were Amma — number not recognised',
      durationSec: 28,
      audio: sample,
      scam: {
        claimed: 'To be your mother',
        askedFor: 'To be put through at once',
        savedContact: {name: 'Amma', number: '+919876500011'},
      },
    },
    {
      ...base,
      id: 'c11',
      at: at(1, 10, 45),
      callerNumber: '+912244556677',
      callerLabel: 'Caller',
      outcome: 'message',
      scamTier: 'suspicious',
      scamVariant: 'institution',
      gist: 'A fraud check on your card',
      durationSec: 40,
      audio: sample,
      scam: {
        claimed: 'To be your bank’s fraud team',
        askedFor: 'To confirm a recent card payment',
      },
    },
    {
      ...base,
      id: 'c7',
      at: at(1, 9, 30),
      callerNumber: '+919822211456',
      callerLabel: 'Caller',
      outcome: 'message',
      durationSec: 18,
      audio: sample,
      flags: ['degraded'],
    },
    {
      ...base,
      id: 'c8',
      at: at(2, 16, 10),
      callerNumber: '+919447700812',
      callerLabel: 'Caller',
      outcome: 'message',
      durationSec: 22,
      audio: sample,
      flags: ['language_unsupported'],
    },
  ];
}

/** Twenty-two ordinary calls, so the search field appears (US-MSG-9). */
export function manyCalls(): CallDetail[] {
  const names = [
    'Anil Kumar',
    'Sunita Rao',
    'Vikram Jain',
    'Dr Mehta’s clinic',
  ];
  const gists = [
    'Asked you to call back',
    'Confirmed Tuesday at 11',
    'Wants the Q2 figures',
    'Running ten minutes late',
  ];
  return Array.from({length: 22}, (_, i) => ({
    userLanguage: 'English',
    flags: [],
    id: `m${i}`,
    at: at(Math.floor(i / 6), 18 - (i % 6), (i * 7) % 60),
    callerName: names[i % names.length],
    callerNumber: `+9198765${String(10000 + i * 37).slice(0, 5)}`,
    callerLabel: names[i % names.length].split(' ')[0],
    outcome: 'message' as const,
    gist: gists[i % gists.length],
    durationSec: 20 + i,
    audio: sample,
    message: {
      who: names[i % names.length],
      body: gists[i % gists.length],
      callbackSameNumber: true,
    },
  }));
}
