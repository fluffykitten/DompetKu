import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';

import idTrans from './locales/id.json';
import enTrans from './locales/en.json';

export const LANGUAGE_KEY = '@dompetku_language';

const resources = {
  id: { translation: idTrans },
  en: { translation: enTrans },
};

// Initialize synchronously so React never renders before i18n is ready
i18n.use(initReactI18next).init({
  resources,
  lng: 'id',
  fallbackLng: 'id',
  interpolation: {
    escapeValue: false, // react already safes from xss
  },
  compatibilityJSON: 'v4',
});

let loadLanguagePromise: Promise<void> | null = null;

export const loadSavedLanguage = (): Promise<void> => {
  if (!loadLanguagePromise) {
    loadLanguagePromise = (async () => {
      try {
        const lang = await AsyncStorage.getItem(LANGUAGE_KEY);
        if ((lang === 'id' || lang === 'en') && lang !== i18n.language) {
          await i18n.changeLanguage(lang);
        }
      } catch (e) {
        console.error('Failed to load language from storage', e);
      }
    })();
  }
  return loadLanguagePromise;
};

loadSavedLanguage();

export default i18n;
