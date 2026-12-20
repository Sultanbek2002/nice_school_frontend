"use client";
import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { GO_API_URL } from "@/utils/apiData";
import PlayerRow, { type PlayerCard } from "../PlayerRow";

const STEP = 60;

/** Every student who has started a game, latest first, with a search by surname or class. */
export default function AllPlayers() {
  const t = useTranslations("Room");
  const [list, setList] = useState<PlayerCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(STEP);

  useEffect(() => {
    fetch(`${GO_API_URL}/api/play-players`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setList(Array.isArray(d) ? d : []))
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <p className="py-16 text-center text-slate-400">{t("playersError")}</p>;
  if (!list) return <p className="py-16 text-center text-slate-400">{t("wait")}</p>;

  const q = search.trim().toLowerCase();
  const found = q ? list.filter((a) => `${a.name} ${a.class_name}`.toLowerCase().includes(q)) : list;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mt-6 mb-5">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setLimit(STEP);
          }}
          placeholder={t("findPlayer")}
          aria-label={t("findPlayer")}
          className="w-full sm:w-80 px-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-400 placeholder:text-slate-300 shadow-sm"
        />
        <span className="text-sm font-bold text-slate-500">{t("playersCount", { n: found.length })}</span>
      </div>
      {found.length === 0 ? (
        <p className="py-16 text-center text-slate-400">{t("playersNone")}</p>
      ) : (
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {found.slice(0, limit).map((a, i) => (
            <li key={i} className="min-w-0 bg-white rounded-2xl border border-slate-100 shadow-sm px-4 py-3">
              <PlayerRow a={a} />
            </li>
          ))}
        </ul>
      )}
      {found.length > limit && (
        <button
          onClick={() => setLimit(limit + STEP)}
          className="block mx-auto mt-6 px-6 py-3 rounded-2xl bg-teal-500 hover:bg-teal-600 text-white text-sm font-bold transition-colors"
        >
          {t("morePlayers")}
        </button>
      )}
    </>
  );
}
