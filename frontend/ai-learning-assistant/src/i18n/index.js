import i18n from "i18next";
import { initReactI18next } from "react-i18next";

/*
 * Translations live in src/locales/<lang>/<namespace>.json (one namespace per area:
 * common, auth, dashboard, documents, profile, landing, legal, ...).
 * English is bundled; other languages are loaded on demand.
 */
export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "am", label: "አማርኛ" },
];
const SUPPORTED = LANGUAGES.map((l) => l.code);

const namespaceOf = (path) => path.match(/([\w-]+)\.json$/)[1];
const toBundles = (modules) =>
  Object.fromEntries(Object.entries(modules).map(([path, data]) => [namespaceOf(path), data]));

const english = toBundles(import.meta.glob("../locales/en/*.json", { eager: true, import: "default" }));
const lazyLanguages = {
  am: import.meta.glob("../locales/am/*.json", { import: "default" }),
};
const loaded = new Set(["en"]);

i18n.use(initReactI18next).init({
  resources: { en: english },
  lng: "en",
  fallbackLng: "en",
  ns: Object.keys(english),
  defaultNS: "common",
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** The language to start with: saved choice, else the browser language, else English. */
export const detectLanguage = () => {
  const saved = localStorage.getItem("lang");
  if (SUPPORTED.includes(saved)) return saved;
  return navigator.language?.toLowerCase().startsWith("am") ? "am" : "en";
};

/** Switch the UI language (loading its translations if needed) and remember the choice. */
export const setLanguage = async (code) => {
  const lng = SUPPORTED.includes(code) ? code : "en";
  if (!loaded.has(lng) && lazyLanguages[lng]) {
    const entries = await Promise.all(
      Object.entries(lazyLanguages[lng]).map(async ([path, load]) => [namespaceOf(path), await load()])
    );
    for (const [ns, data] of entries) i18n.addResourceBundle(lng, ns, data, true, true);
    loaded.add(lng);
  }
  localStorage.setItem("lang", lng);
  document.documentElement.lang = lng;
  await i18n.changeLanguage(lng);
  return lng;
};

export default i18n;
