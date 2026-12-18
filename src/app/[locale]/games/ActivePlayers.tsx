"use client";
import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { GO_API_URL } from "@/utils/apiData";

interface Active {
  name: string;
  class_name: string;
  solved: number;
  games: { id: number; title: string; solved: number; total: number }[] | null;
  last_active: string;
}

const SHOW = 8;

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

/** Students who played in the last 7 days and where they are now. */
export default function ActivePlayers({ refreshKey }: { refreshKey?: unknown }) {
  const t = useTranslations("Room");
  const ago = useAgo();
  const [list, setList] = useState<Active[]>([]);
  const [all, setAll] = useState(false);

  useEffect(() => {
    fetch(`${GO_API_URL}/api/play-active`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setList(Array.isArray(d) ? d : []))
      .catch(() => {});
  }, [refreshKey]);

  if (list.length === 0) return null;
  const shown = all ? list : list.slice(0, SHOW);

  return (
    <aside className="bg-white rounded-2xl border border-slate-100 shadow-sm p-3.5">
      <div className="flex items-center gap-1.5 mb-0.5">
        <span className="relative flex w-2 h-2">
          <span className="absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-60 animate-ping" />
          <span className="relative inline-flex w-2 h-2 rounded-full bg-teal-500" />
        </span>
        <h2 className="!text-sm font-black text-slate-800">{t("activeTitle")}</h2>
        <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-1.5 rounded-full">{list.length}</span>
      </div>
      <p className="text-[10px] text-slate-400 mb-2.5">{t("activeSub")}</p>
      <ul className="grid sm:grid-cols-2 lg:grid-cols-1 sm:gap-x-6">
        {shown.map((a, i) => {
          const when = ago(a.last_active);
          return (
            <li key={i} className="py-2 border-b border-slate-100 last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0 lg:[&:nth-last-child(2):nth-child(odd)]:border-b">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-bold text-slate-700 truncate">
                  {when.online && <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 mr-1 align-middle" />}
                  {a.name}
                  {a.class_name && <span className="text-slate-400 font-semibold"> · {a.class_name}</span>}
                </p>
                <span className={`text-[10px] shrink-0 ${when.online ? "text-green-600 font-bold" : "text-slate-400"}`}>{when.text}</span>
              </div>
              {(() => {
                const total = (a.games ?? []).reduce((n, g) => n + g.total, 0);
                const pct = total ? Math.round((a.solved / total) * 100) : 0;
                return (
                  <div className="mt-1 flex items-center gap-1.5">
                    <div className="h-1 flex-1 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${pct >= 100 ? "bg-amber-400" : "bg-teal-500"}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-[10px] font-bold text-slate-600 shrink-0">
                      {a.solved}/{total}
                    </span>
                  </div>
                );
              })()}
            </li>
          );
        })}
      </ul>
      {list.length > SHOW && (
        <button onClick={() => setAll(!all)} className="mt-2 w-full text-[11px] font-bold text-teal-600 hover:text-teal-700">
          {all ? t("showLess") : t("showAll", { n: list.length })}
        </button>
      )}
    </aside>
  );
}
