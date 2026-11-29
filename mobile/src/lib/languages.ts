import {LanguageCode} from '../api/types';

/** The languages on offer, each named in its own script (LNG-1). */
export const languages: {code: LanguageCode; own: string; english: string}[] = [
  {code: 'hi', own: 'हिन्दी', english: 'Hindi'},
  {code: 'hinglish', own: 'Hinglish', english: 'Hindi and English mixed'},
  {code: 'en', own: 'English', english: 'Indian English'},
];

export function languageOf(code: LanguageCode) {
  return languages.find(l => l.code === code) ?? languages[2];
}
