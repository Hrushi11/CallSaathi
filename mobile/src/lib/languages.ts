import {LanguageCode} from '../api/types';

/** The five launch languages, each named in its own script (LNG-1). */
export const languages: {code: LanguageCode; own: string; english: string}[] = [
  {code: 'hi', own: 'हिन्दी', english: 'Hindi'},
  {code: 'hinglish', own: 'Hinglish', english: 'Hindi and English mixed'},
  {code: 'en', own: 'English', english: 'Indian English'},
  {code: 'ta', own: 'தமிழ்', english: 'Tamil'},
  {code: 'bn', own: 'বাংলা', english: 'Bengali'},
];

export function languageOf(code: LanguageCode) {
  return languages.find(l => l.code === code) ?? languages[2];
}
