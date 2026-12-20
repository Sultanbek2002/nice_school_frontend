"use client";
import React from "react";
import { useTranslations } from "next-intl";

export interface PlayerCard {
  name: string;
  class_name: string;
  solved: number;
  games: { id: number; title: string; solved: number; total: number }[] | null;
  last_active: string;
}

function useAgo() {
  const t = useTranslations("Room");
  return (iso: string) => {
    const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (min < 10) return { text: t("now"), online: true };
    if (min < 60) return { text: t("minAgo", { n: min }), online: false };
    const h = Math.round(min / 60);
    if (h < 24) return { text: t("hAgo", { n: h }), online: false };
    const d = Math.round(h / 24);
    return { text: d <= 1 ? t("yesterday") : t("dAgo", { n: d }), online: false };
  };
}

/** One student: short name, class, when they played and the total progress. */
export default function PlayerRow({ a }: { a: PlayerCard }) {
  const when = useAgo()(a.last_active);
  const total = (a.games ?? []).reduce((n, g) => n + g.total, 0);
  const pct = total ? Math.round((a.solved / total) * 100) : 0;
  return (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-bold text-slate-700 truncate">
          {when.online && <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 mr-1 align-middle" />}
          {a.name}
          {a.class_name && <span className="text-slate-400 font-semibold"> · {a.class_name}</span>}
        </p>
        <span className={`text-[10px] shrink-0 ${when.online ? "text-green-600 font-bold" : "text-slate-400"}`}>{when.text}</span>
      </div>
      <div className="mt-1 flex items-center gap-1.5">
        <div className="h-1 flex-1 bg-slate-100 rounded-full overflow-hidden">
          <div className={`h-full rounded-full ${pct >= 100 ? "bg-amber-400" : "bg-teal-500"}`} style={{ width: `${pct}%` }} />
        </div>
        <span className="text-[10px] font-bold text-slate-600 shrink-0">
          {a.solved}/{total}
        </span>
      </div>
    </>
  );
}
