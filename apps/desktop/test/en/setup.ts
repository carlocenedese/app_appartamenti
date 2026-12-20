// The `en` project (plan 106): English before any view is loaded, as main.ts does in the app.
import { setLanguage } from '../../src/i18n';

setLanguage('en');
document.documentElement.lang = 'en';
