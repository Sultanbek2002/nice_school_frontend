import React from "react";
import { GAMEQUIZ_PAUSED } from "@/utils/games";

/** While «Гонка кораблей» is paused, its pages show this notice instead of the game. */
export default function GameQuizPaused({ children }: { children: React.ReactNode }) {
  if (!GAMEQUIZ_PAUSED) return <>{children}</>;
  return (
    <main className="min-h-screen flex items-center justify-center px-4 pt-24 pb-16">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-sm border border-slate-100 p-8 text-center">
        <h1 className="!text-2xl font-black text-slate-800 mb-3">Гонка кораблей</h1>
        <p className="text-slate-600">Игра временно остановлена.</p>
        <p className="text-slate-400 text-sm mt-1">Оюн убактылуу токтотулду.</p>
        <a
          href="/games"
          className="inline-block mt-6 px-6 py-3 rounded-2xl bg-teal-500 hover:bg-teal-600 text-white font-bold text-sm"
        >
          ← Все игры
        </a>
      </div>
    </main>
  );
}
