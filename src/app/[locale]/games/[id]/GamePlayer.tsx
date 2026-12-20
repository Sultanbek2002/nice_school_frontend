import React from "react";
import { useTranslations } from "next-intl";

/** Start screen of an uploaded HTML game: the game itself opens in a new tab. */
export default function GamePlayer({ gameUrl, title }: { gameUrl: string; title: string }) {
  const t = useTranslations("Games");

  if (!gameUrl) {
    return (
      <div className="w-full h-[400px] flex items-center justify-center bg-slate-900 text-slate-400">
        <div className="text-center">
          <div className="text-5xl mb-3">🔧</div>
          <p>{t("noFile")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-[420px] px-4 py-16 flex flex-col items-center justify-center text-center bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900">
      <h2 className="text-white text-2xl font-black mb-2">{title}</h2>
      <p className="text-slate-400 text-sm mb-8">{t("clickToStart")}</p>
      <a
        href={gameUrl}
        target="_blank"
        rel="noopener"
        className="bg-teal-500 hover:bg-teal-400 text-white px-10 py-4 rounded-2xl font-black text-lg shadow-xl shadow-teal-900/50 transition-all active:scale-95 flex items-center gap-3"
      >
        <span className="text-2xl" aria-hidden>▶</span>
        {t("startPlaying")}
      </a>
    </div>
  );
}
