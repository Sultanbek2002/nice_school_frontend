"use client";
import React, { useState } from "react";
import { useTranslations } from "next-intl";

/**
 * Long text (a game's description or instructions) starts folded to a few
 * lines with a fade and a «Show more» button; short text shows as is.
 */
export default function ExpandableText({
  text,
  className = "",
  maxChars = 320,
  maxLines = 6,
  foldedHeight = "9rem",
}: {
  text: string;
  className?: string;
  maxChars?: number;
  maxLines?: number;
  foldedHeight?: string;
}) {
  const t = useTranslations("Games");
  const [open, setOpen] = useState(false);
  const long = text.length > maxChars || text.split("\n").length > maxLines;

  if (!long) return <div className={`whitespace-pre-line ${className}`}>{text}</div>;

  return (
    <div>
      <div
        className={`whitespace-pre-line overflow-hidden ${className}`}
        style={
          open
            ? undefined
            : {
                maxHeight: foldedHeight,
                WebkitMaskImage: "linear-gradient(to bottom, black 55%, transparent)",
                maskImage: "linear-gradient(to bottom, black 55%, transparent)",
              }
        }
      >
        {text}
      </div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-teal-600 hover:text-teal-700"
      >
        {open ? t("showLess") : t("showMore")}
        <span aria-hidden className={`transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
      </button>
    </div>
  );
}
