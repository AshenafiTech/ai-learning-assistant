import React from "react";
import { useTranslation } from "react-i18next";
import { Sun, Moon, Monitor, Languages, Check } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";
import { setLanguage, LANGUAGES } from "../../i18n";
import { Button, Menu } from "../ui";

const THEME_ICONS = { light: Sun, dark: Moon, system: Monitor };

/** Theme picker (light / dark / system). */
export const ThemeMenu = () => {
  const { t } = useTranslation("common");
  const { theme, setTheme } = useTheme();
  const Icon = THEME_ICONS[theme] || Monitor;
  return (
    <Menu
      label={t("theme.label")}
      trigger={(props) => (
        <Button variant="ghost" size="icon" aria-label={`${t("theme.label")}: ${t(`theme.${theme}`)}`} {...props}>
          <Icon className="size-[18px]" aria-hidden="true" />
        </Button>
      )}
      items={["light", "dark", "system"].map((value) => ({
        label: t(`theme.${value}`),
        icon: theme === value ? Check : THEME_ICONS[value],
        onClick: () => setTheme(value),
      }))}
    />
  );
};

/** Language picker. Signed-in users also get AI output in the chosen language. */
export const LanguageMenu = () => {
  const { t, i18n } = useTranslation("common");
  const { isAuthenticated, changeLanguage } = useAuth();
  const current = LANGUAGES.find((l) => l.code === i18n.language) || LANGUAGES[0];
  return (
    <Menu
      label={t("language.label")}
      trigger={(props) => (
        <Button variant="ghost" size="sm" aria-label={`${t("language.label")}: ${current.label}`} {...props}>
          <Languages className="size-[18px]" aria-hidden="true" />
          <span className="hidden sm:inline">{current.label}</span>
        </Button>
      )}
      items={LANGUAGES.map((lang) => ({
        label: lang.label,
        icon: lang.code === current.code ? Check : undefined,
        onClick: () => (isAuthenticated ? changeLanguage(lang.code) : setLanguage(lang.code)),
      }))}
    />
  );
};
