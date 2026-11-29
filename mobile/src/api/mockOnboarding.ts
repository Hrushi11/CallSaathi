import {ForwardCondition, OnboardingApi, OnboardingStep, Sim} from './types';

const sample: number = require('../../assets/mock/sample.wav');

/** The number CallSaathi answers on for the demo user: the Exotel number. */
export const MOCK_SAATHI_NUMBER = '+912048565367';

export type MockOnboardingOptions = {
  delayMs: number;
  /** Start as a user returning mid-setup. */
  resumeAt?: OnboardingStep | null;
  sims?: Sim[];
};

/**
 * A stand-in for the backend and the phone during setup. Ways to see the
 * unhappy paths by hand:
 *  - code 000000 is wrong, 999999 has expired; anything else is accepted
 *  - on BSNL, the "when you don't answer" code is refused the first time
 *  - on Vi, the first test call does not forward
 */
export function createMockOnboarding({
  delayMs,
  resumeAt = null,
  sims = [
    {slot: 1, operator: 'Jio', last4: '4471'},
    {slot: 2, operator: 'Airtel', last4: '8832'},
  ],
}: MockOnboardingOptions): OnboardingApi {
  const wait = (factor = 1) =>
    delayMs > 0
      ? new Promise<void>(resolve => setTimeout(resolve, delayMs * factor))
      : Promise.resolve();
  let bsnlRefused = false;
  let viFailed = false;
  let resume = resumeAt;

  const codes: Record<ForwardCondition, string> = {
    busy: `**67*${MOCK_SAATHI_NUMBER}#`,
    no_answer: `**61*${MOCK_SAATHI_NUMBER}**30#`,
    unreachable: `**62*${MOCK_SAATHI_NUMBER}#`,
  };

  return {
    guided: false,
    async getResume() {
      return resume;
    },
    async saveProgress(step) {
      resume = step;
    },
    async sendCode() {
      await wait();
    },
    async verifyCode(code) {
      await wait();
      if (code === '000000') {
        return 'wrong';
      }
      return code === '999999' ? 'expired' : 'ok';
    },
    async setLanguage() {},
    async saveConsent() {},
    async requestPermission() {
      // Expo Go cannot show the real system dialogs; "Allow" grants.
      await wait();
      return true;
    },
    async setContactScope() {},
    async getSims() {
      return sims;
    },
    async activateForwarding(condition, operator) {
      await wait(3);
      if (operator === 'BSNL' && condition === 'no_answer' && !bsnlRefused) {
        bsnlRefused = true;
        return false;
      }
      return true;
    },
    manualCode(condition) {
      return codes[condition];
    },
    async placeTestCall(operator) {
      await wait(6);
      if (operator === 'Vi' && !viFailed) {
        viFailed = true;
        return 'no_forward';
      }
      return 'success';
    },
    async setName() {},
    namePreview() {
      return sample;
    },
    greeting(name) {
      return {
        text: `Hello, I’m ${name}’s AI assistant on a recorded line. May I know what this is about?`,
        audio: sample,
        durationSec: 4,
      };
    },
    async complete() {
      resume = null;
    },
  };
}
