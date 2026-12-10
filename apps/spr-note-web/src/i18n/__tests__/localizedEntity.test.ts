import {
  detectScriptLanguage,
  extractNewlyTypedSegment,
  getLocalizedValue,
  hasLettersForLanguage,
  sanitizeScriptForLanguage,
} from '../localizedEntity';

function assertEqual<T>(actual: T, expected: T, label: string): void {
  if (actual !== expected) {
    throw new Error(`Assertion failed (${label}): expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

export function runLocalizedEntityUnitTests(): void {
  // 1. Live whitespace preservation in getLocalizedValue and sanitizeScriptForLanguage
  assertEqual(getLocalizedValue({ en: 'Abdullah ' }, 'en'), 'Abdullah ', 'preserve trailing space en');
  assertEqual(getLocalizedValue({ en: 'Md Rahim ' }, 'bn', 'en'), 'Md Rahim ', 'preserve trailing space fallback');
  assertEqual(getLocalizedValue({ en: '   ', bn: 'রহিম ' }, 'en'), '', 'ignore whitespace-only value');

  assertEqual(sanitizeScriptForLanguage('Md Abdullah ', 'en'), 'Md Abdullah ', 'sanitize en preserves spaces');
  assertEqual(sanitizeScriptForLanguage('আব্দুল্লাহ আল মামুন ', 'bn'), 'আব্দুল্লাহ আল মামুন ', 'sanitize bn preserves spaces');
  assertEqual(sanitizeScriptForLanguage('عبد الله بن عمر ', 'ar'), 'عبد الله بن عمر ', 'sanitize ar preserves spaces');
  assertEqual(sanitizeScriptForLanguage('عبداللہ خان ', 'ur'), 'عبداللہ خان ', 'sanitize ur preserves spaces');

  // 2. Smart script detection across en / bn / ar / ur and allowedLanguages scoping
  assertEqual(detectScriptLanguage('Md', 'bn'), 'en', 'detect en from bn');
  assertEqual(detectScriptLanguage('রহিম', 'en'), 'bn', 'detect bn from en');
  assertEqual(detectScriptLanguage('محمد', 'en'), 'ar', 'detect ar from en');
  assertEqual(detectScriptLanguage('پاکستان', 'en'), 'ur', 'detect ur-specific script');
  assertEqual(detectScriptLanguage('عبد', 'ur'), 'ur', 'preserve ur fallback for shared Arabic script');
  assertEqual(detectScriptLanguage('123 ', 'bn'), 'bn', 'digits/spaces keep fallback lang');
  assertEqual(detectScriptLanguage('محمد', 'en', ['en', 'ur']), 'ur', 'fallback ar -> ur when ar disabled');
  assertEqual(detectScriptLanguage('রহিম', 'en', ['en', 'ar']), 'en', 'respect allowedLanguages when bn disabled');

  // 3. Newly inserted segment isolation & script ownership helpers
  assertEqual(extractNewlyTypedSegment('', 'আ'), 'আ', 'newly typed on empty field');
  assertEqual(extractNewlyTypedSegment('Rahim ', 'Rahim র'), 'র', 'newly typed appended foreign script');
  assertEqual(extractNewlyTypedSegment('Rahim Ullah', 'Rahim কUllah'), 'ক', 'newly typed mid-string insertion');
  assertEqual(extractNewlyTypedSegment('Rahim Ullah', 'Rahim ক Ullah'), 'ক ', 'newly typed mid-string word with space');
  assertEqual(extractNewlyTypedSegment('Rahim', 'Rahi'), '', 'backspace produces empty newly typed');

  assertEqual(hasLettersForLanguage('Rahim ', 'en'), true, 'en letters check');
  assertEqual(hasLettersForLanguage('123 ', 'en'), false, 'digits have no en letters');
  assertEqual(hasLettersForLanguage('রহিম', 'bn'), true, 'bn letters check');
  assertEqual(hasLettersForLanguage('عبد', 'ar'), true, 'ar letters check');
  assertEqual(hasLettersForLanguage('عبد', 'ur'), true, 'ur letters check');
}

runLocalizedEntityUnitTests();
console.log('localizedEntity unit tests passed.');
