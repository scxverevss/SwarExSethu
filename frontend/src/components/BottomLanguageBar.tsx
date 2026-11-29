"use client";

import { Globe } from "lucide-react";
import { UI_LANGUAGES, UiLang } from "@/lib/i18n";

export function BottomLanguageBar({
  lang,
  onChange,
  label,
}: {
  lang: UiLang;
  onChange: (next: UiLang) => void;
  label: string;
}) {
  return (
    <footer className="mt-10 border-t border-slate-200/90 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-4 sm:flex-row sm:px-6">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Globe className="h-4 w-4 text-indigo-600" />
          <span>{label}</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {UI_LANGUAGES.map((item) => {
            const active = lang === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => onChange(item.code)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                    : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40"
                }`}
              >
                {item.code === "en" ? "English" : `${item.nativeLabel} (${item.englishName})`}
              </button>
            );
          })}
        </div>
      </div>
    </footer>
  );
}
