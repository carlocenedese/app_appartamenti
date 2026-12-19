import { MONTH_NAMES } from '@bollette/core';
import { texts } from './i18n';

/**
 * The words of the formats (plan 106, answer 1): amounts and dates are written the same in both
 * languages, only the names of months and days and the joining of a list change. The rest of
 * view-util.ts is not converted yet.
 */
export const TEXT = texts({
  it: {
    months: MONTH_NAMES as readonly string[],
    and: 'e',
    dateLocale: 'it-IT',
  },
  en: {
    months: [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ],
    and: 'and',
    dateLocale: 'en-GB',
  },
});
