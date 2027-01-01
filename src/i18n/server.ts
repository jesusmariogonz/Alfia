import { cookies } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, translate, type Locale } from "@/i18n/dictionaries";

export async function getServerLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return value === "es" ? "es" : DEFAULT_LOCALE;
}

export async function getServerT() {
  const locale = await getServerLocale();
  return (key: string) => translate(locale, key);
}
