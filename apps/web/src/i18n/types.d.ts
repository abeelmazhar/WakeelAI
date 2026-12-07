/**
 * Tells TypeScript which keys exist, so t("team.titel") (typo) is a
 * compile error and the editor autocompletes every key.
 */
import "i18next";
import type { en } from "./locales/en";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: { translation: typeof en };
  }
}
