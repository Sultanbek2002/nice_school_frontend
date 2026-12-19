import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import GameScreenshots from "../../[id]/GameScreenshots";
import SiteGameProgress from "./SiteGameProgress";
import ExpandableText from "../../ExpandableText";
import { GO_API_URL, fixImageUrl } from "@/utils/apiData";
import { imgUrl } from "@/utils/imageLoader";
import { RelatedGameCard, RelatedSectionBlock } from "@/app/components/RelatedSection";
import { pageMetadata, truncate, SITE_NAME } from "@/utils/seo";

interface SiteGameInfo {
  id: number;
  title: string;
  description: string;
  instructions: string;
  thumbnail: string;
  screenshots: string[];
  lang: string;
  task_count: number;
  created_at: string;
}

const LANG_NAMES: Record<string, string> = { ru: "Русский", ky: "Кыргызча", en: "English" };

async function getGame(id: string): Promise<SiteGameInfo | null> {
  if (!/^\d{1,9}$/.test(id)) return null;
  try {
    const r = await fetch(`${GO_API_URL}/api/play-courses/${id}/info`, { cache: "no-store" });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

function formatDate(d: string, locale: string) {
  try {
    return new Date(d).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return "";
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string; locale: string }> }): Promise<Metadata> {
  const { id, locale } = await params;
  const t = await getTranslations({ locale, namespace: "Games" });
  const g = await getGame(id);
  if (!g) return pageMetadata({ title: t("metaFallback"), path: `/games/site/${id}`, noindex: true, locale });
  const title = g.title.trim();
  return pageMetadata({
    title: t("metaTitle", { title }),
    description: truncate(g.description) || t("metaDescription", { title, site: SITE_NAME }),
    path: `/games/site/${id}`,
    image: g.thumbnail,
    locale,
  });
}

export default async function SiteGamePage({ params }: { params: Promise<{ id: string; locale: string }> }) {
  const { id, locale } = await params;
  const t = await getTranslations({ locale, namespace: "Games" });
  const tr = await getTranslations({ locale, namespace: "Room" });
  const game = await getGame(id);
  if (!game) notFound();

  let others: { id: number; title: string; thumbnail: string }[] = [];
  try {
    const r = await fetch(`${GO_API_URL}/api/play-courses`, { cache: "no-store" });
    if (r.ok) others = ((await r.json()) as typeof others).filter((g) => g.id !== game.id).slice(0, 3);
  } catch {}

  const thumb = game.thumbnail ? fixImageUrl(game.thumbnail, "") : "";
  const screenshots = (game.screenshots ?? []).map((s) => fixImageUrl(s, "")).filter(Boolean);

  return (
    <main className="min-h-screen pt-24 pb-16">
      <div className="w-full bg-black">
        <div className="relative w-full min-h-[420px] flex flex-col items-center justify-center text-center px-4 py-16 bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900 overflow-hidden">
          {thumb && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imgUrl(thumb, 384)} alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover opacity-20 blur-sm" />
          )}
          <div className="relative">
            {thumb ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imgUrl(thumb, 640)} alt={game.title} className="w-64 max-w-full aspect-video object-cover rounded-2xl shadow-2xl mx-auto mb-6 border border-white/10" />
            ) : null}
            <h2 className="text-white text-2xl md:text-3xl font-black mb-6">{game.title}</h2>
            <SiteGameProgress id={game.id} total={game.task_count} />
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 mt-8">
        <Link href="/games" className="inline-flex items-center gap-1.5 text-slate-500 hover:text-teal-600 text-sm mb-6 transition-colors">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          {t("allGames")}
        </Link>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="md:col-span-2 space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="bg-teal-50 text-teal-700 text-xs font-bold px-2.5 py-1 rounded-full">{tr("site")}</span>
              </div>
              <h1 className="text-3xl font-black text-slate-800">{game.title}</h1>
              {game.description && <ExpandableText text={game.description} className="text-slate-500 mt-2 leading-relaxed" />}
            </div>

            {game.instructions && (
              <div className="bg-slate-50 rounded-2xl p-5">
                <h2 className="!text-base font-bold text-slate-700 mb-3 flex items-center gap-2">
                  <span className="w-6 h-6 bg-teal-100 rounded-full flex items-center justify-center text-teal-600 text-xs">?</span>
                  {t("instructions")}
                </h2>
                <ExpandableText text={game.instructions} className="text-sm text-slate-600 leading-relaxed" maxChars={500} maxLines={8} foldedHeight="10rem" />
              </div>
            )}

            <GameScreenshots images={screenshots} title={game.title} />
          </div>

          <div>
            <div className="bg-white rounded-2xl border p-5 shadow-sm">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">{t("developer")}</p>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-teal-400 to-teal-600 flex items-center justify-center flex-shrink-0">
                  <span className="text-white font-bold text-lg">N</span>
                </div>
                <div>
                  <p className="font-bold text-slate-800">NICE School</p>
                  <p className="text-xs text-slate-400 mt-0.5">{t("developer")}</p>
                </div>
              </div>
              <div className="border-t mt-4 pt-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">{t("format")}</span>
                  <span className="font-semibold text-slate-700">{tr("site")}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">{tr("taskCount")}</span>
                  <span className="font-semibold text-slate-700">{game.task_count}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">{tr("lang")}</span>
                  <span className="font-semibold text-slate-700">{LANG_NAMES[game.lang] ?? game.lang}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">{t("added")}</span>
                  <span className="font-semibold text-slate-700">{formatDate(game.created_at, locale)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {others.length > 0 && (
        <div className="max-w-4xl mx-auto px-4">
          <RelatedSectionBlock title={t("otherGames")}>
            {others.map((g) => (
              <RelatedGameCard
                key={g.id}
                game={{ title: g.title, game_type: "HTML", developer_name: "NICE School", thumbnail: g.thumbnail ? fixImageUrl(g.thumbnail, "") : "" }}
                href={`/games/site/${g.id}`}
              />
            ))}
          </RelatedSectionBlock>
        </div>
      )}
    </main>
  );
}
