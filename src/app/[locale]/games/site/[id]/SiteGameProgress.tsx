"use client";
import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { getSession, onSessionChange, onTabReturn, playerApi, playHref, type MyGame } from "@/utils/playerSession";
import { AuthModal } from "../../PlayerRoom";

/** The big «Play» button and, for a signed-in student, their progress in this game. */
export default function SiteGameProgress({ id, total }: { id: number; total: number }) {
  const t = useTranslations("Room");
  const [signedIn, setSignedIn] = useState(false);
  const [mine, setMine] = useState<MyGame | null>(null);
  const [auth, setAuth] = useState(false);

  useEffect(() => {
    const load = () => {
      const s = getSession();
      setSignedIn(!!s);
      if (!s) setMine(null);
      else
        playerApi<MyGame[]>("GET", "/play/games")
          .then((l) => setMine(l.find((g) => g.course_id === id) ?? null))
          .catch(() => setSignedIn(!!getSession()));
    };
    load();
    const off = onSessionChange(load);
    const offReturn = onTabReturn(load);
    return () => {
      off();
      offReturn();
    };
  }, [id]);

  const solved = mine?.solved ?? 0;
  const pct = total ? Math.round((solved / total) * 100) : 0;

  return (
    <div className="flex flex-col items-center gap-4">
      <a
        href={playHref(id)}
        target="_blank"
        rel="noopener"
        className="inline-flex items-center gap-3 bg-teal-500 hover:bg-teal-400 text-white px-10 py-4 rounded-2xl font-black text-lg shadow-xl shadow-teal-900/50 transition-all active:scale-95"
      >
        <span aria-hidden>▶</span>
        {mine && solved > 0 ? t("continueGame") : t("playNow")}
      </a>
      {signedIn ? (
        mine && (
          <div className="w-72 max-w-full">
            <div className="flex justify-between text-xs text-slate-300 mb-1.5">
              <span>{t("yourProgress")}</span>
              <span className="font-bold text-white">{t("progress", { s: solved, t: total })}</span>
            </div>
            <div className="h-2.5 bg-white/15 rounded-full overflow-hidden">
              <div className="h-full bg-teal-400 rounded-full" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )
      ) : (
        <button onClick={() => setAuth(true)} className="text-sm text-slate-300 hover:text-white underline underline-offset-4 max-w-sm">
          {t("signInToSave")}
        </button>
      )}
      {auth && <AuthModal mode="login" onClose={() => setAuth(false)} />}
    </div>
  );
}
