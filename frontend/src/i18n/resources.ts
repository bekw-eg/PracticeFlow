import { landingRu, landingEn, landingKk } from "./locales/landing";
import { en } from "./locales/en";
import { kk } from "./locales/kk";
import { ru } from "./locales/ru";
import { disciplinesRu, disciplinesEn, disciplinesKk } from "./locales/disciplines";

export const resources = {
  ru: { ...ru, disciplines: disciplinesRu, landing: landingRu },
  kk: { ...kk, disciplines: disciplinesKk, landing: landingKk },
  en: { ...en, disciplines: disciplinesEn, landing: landingEn },
} as const;

export type TranslationResources = typeof resources.ru;
