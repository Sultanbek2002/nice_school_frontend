"use client";
import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { PLATFORM_INFO } from "@/utils/games";

export interface GameDownload {
  platform: string;
  file_url?: string;
  file_name?: string;
  file_size?: number;
  url?: string; // store link (Google Play, App Store…) instead of a file
}

// Best guess at the visitor's OS, so their build is offered first.
function detectPlatform(): string {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Mac OS X|Macintosh/.test(ua)) return "macos";
  if (/Windows/.test(ua)) return "windows";
  if (/Linux|X11/.test(ua)) return "linux";
  return "";
}

interface Props {
  downloads: { d: GameDownload; href: string; size: string }[];
}

export default function GameDownloads({ downloads }: Props) {
  const t = useTranslations("Games");
  const [mine, setMine] = useState("");
  useEffect(() => setMine(detectPlatform()), []);

  const primary = downloads.find((x) => x.d.platform === mine);
  const others = downloads.filter((x) => x !== primary);

  const button = (x: Props["downloads"][number], big: boolean) => {
    const info = PLATFORM_INFO[x.d.platform] || { label: x.d.platform, logo: "" };
    const isStore = !!x.d.url;
    const base = big
      ? "inline-flex items-center gap-3 bg-teal-500 hover:bg-teal-400 text-white px-8 py-4 rounded-2xl font-black text-lg shadow-xl shadow-teal-900/50"
      : "inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 border border-white/20 text-white px-4 py-2.5 rounded-xl font-bold text-sm";
    return (
      <a
        key={x.d.platform}
        href={x.href}
        {...(isStore ? { target: "_blank", rel: "noopener noreferrer" } : { download: x.d.file_name || true })}
        className={`${base} transition-all active:scale-95`}
      >
        {/* white tile so the black Apple logo stays visible on the dark buttons */}
        <span aria-hidden className={`shrink-0 flex items-center justify-center bg-white rounded-lg ${big ? "w-10 h-10 p-1.5" : "w-7 h-7 p-1"}`}>
          {info.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={info.logo} alt="" className="w-full h-full object-contain" />
          ) : (
            <span className="text-slate-700">⬇</span>
          )}
        </span>
        <span className="text-left leading-tight">
          {t("downloadFor", { platform: info.label })}
          {x.size && <span className={`block font-medium opacity-70 ${big ? "text-xs" : "text-[11px]"}`}>{x.size}</span>}
        </span>
        {isStore && <span aria-hidden>↗</span>}
      </a>
    );
  };

  return (
    <div className="flex flex-col items-center gap-5">
      {primary ? (
        <>
          <div className="flex flex-col items-center gap-2">
            <span className="text-teal-300 text-xs font-bold uppercase tracking-wider">{t("yourSystem")}</span>
            {button(primary, true)}
          </div>
          {others.length > 0 && (
            <div className="flex flex-col items-center gap-2">
              <span className="text-slate-400 text-xs">{t("otherPlatforms")}</span>
              <div className="flex flex-wrap justify-center gap-2">{others.map((x) => button(x, false))}</div>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center gap-3">
          <span className="text-slate-300 text-sm">{t("choosePlatform")}</span>
          <div className="flex flex-wrap justify-center gap-3">{downloads.map((x) => button(x, downloads.length === 1))}</div>
        </div>
      )}
    </div>
  );
}
