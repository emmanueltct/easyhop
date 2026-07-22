import { useTranslation } from "react-i18next";
import { Globe } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const LANGS: { code: "en" | "rw"; labelKey: string; short: string }[] = [
  { code: "en", labelKey: "language.english", short: "EN" },
  { code: "rw", labelKey: "language.kinyarwanda", short: "RW" },
];

export default function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const current = i18n.language?.startsWith("rw") ? "rw" : "en";
  const currentShort = LANGS.find((l) => l.code === current)?.short || "EN";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("nav.language")}
        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
      >
        <Globe className="h-3.5 w-3.5" />
        {!compact && <span>{currentShort}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44 z-[60]">
        <DropdownMenuLabel>{t("nav.language")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {LANGS.map((l) => (
          <DropdownMenuItem
            key={l.code}
            onClick={() => i18n.changeLanguage(l.code)}
            className={l.code === current ? "font-semibold text-primary" : ""}
          >
            <span className="mr-2 text-[10px] rounded bg-muted px-1.5 py-0.5">{l.short}</span>
            {t(l.labelKey)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
