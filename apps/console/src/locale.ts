import { i18n } from './i18n';

/**
 * How dates and numbers are written: the way of the browser for the chosen language, such as de-CH, else
 * that of the language. English without a country puts the day first, as most of the world does.
 */
export const locale = () =>
  navigator.languages.find((one) => one.split('-')[0] === i18n.language) ??
  (i18n.language === 'en' ? 'en-GB' : i18n.language);
