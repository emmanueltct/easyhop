import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import en from "./locales/en.json";
import rw from "./locales/rw.json";

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      rw: { translation: rw },
    },
    fallbackLng: "en",
    supportedLngs: ["en", "rw"],
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
      lookupLocalStorage: "sokofresh_lang",
    },
  });

export default i18n;

/** Pick a translated field with graceful fallback: field_<lang> -> field. */
export function tField<T extends Record<string, any>>(row: T | null | undefined, field: string): string {
  if (!row) return "";
  const lang = i18n.language?.startsWith("rw") ? "rw" : "en";
  const translated = row[`${field}_${lang}`];
  return (translated && String(translated).trim()) || row[field] || "";
}
