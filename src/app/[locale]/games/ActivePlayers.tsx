"use client";
import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { GO_API_URL } from "@/utils/apiData";
import PlayerRow, { type PlayerCard } from "./PlayerRow";

/** Students who played in the last 7 days (the server sends up to 30); the rest are on their own page. */
export default function ActivePlayers({ refreshKey }: { refreshKey?: unknown }) {
  const t = useTranslations("Room");
  const [list, setList] = useState<PlayerCard[] | null>(null);

  useEffect(() => {
    fetch(`${GO_API_URL}/api/play-active`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setList(Array.isArray(d) ? d : []))
      .catch(() => {});
  }, [refreshKey]);

  if (!list) return null;

  return (
    <aside className="bg-white rounded-2xl border border-slate-100 shadow-sm p-3.5">
      <div className="flex items-center gap-1.5 mb-0.5">
        <span className="relative flex w-2 h-2">
          <span className="absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-60 animate-ping" />
          <span className="relative inline-flex w-2 h-2 rounded-full bg-teal-500" />
        </span>
        <h2 className="!text-sm font-black text-slate-800">{t("activeTitle")}</h2>
      </div>
      <p className="text-[10px] text-slate-400 mb-2.5">{list.length ? t("activeSub") : t("activeNone")}</p>
      <ul className="grid sm:grid-cols-2 lg:grid-cols-1 sm:gap-x-6">
        {list.map((a, i) => (
          <li key={i} className="min-w-0 py-2 border-b border-slate-100">
            <PlayerRow a={a} />
          </li>
        ))}
      </ul>
      <Link href="/games/players" className="block mt-2.5 text-center text-[11px] font-bold text-teal-600 hover:text-teal-700">
        {t("allPlayers")} →
      </Link>
    </aside>
  );
}
