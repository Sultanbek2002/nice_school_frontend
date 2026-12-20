import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/utils/seo";
import AllPlayers from "./AllPlayers";

type Props = { params: Promise<{ locale: string }> };

// Children's names: the page is for the school, not for search engines.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Room" });
  return pageMetadata({ title: t("allPlayers"), description: t("allPlayersSub"), path: "/games/players", noindex: true, locale });
}

export default async function PlayersPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Room" });
  return (
    <main className="min-h-screen pt-28 pb-16 px-4">
      <div className="max-w-7xl mx-auto">
        <Link href="/games" className="inline-block text-slate-500 hover:text-teal-600 text-sm mb-4 transition-colors">
          ← {t("backToGames")}
        </Link>
        <h1 className="!text-3xl md:!text-4xl font-black text-slate-800 mb-2">{t("allPlayers")}</h1>
        <p className="text-slate-500">{t("allPlayersSub")}</p>
        <AllPlayers />
      </div>
    </main>
  );
}
