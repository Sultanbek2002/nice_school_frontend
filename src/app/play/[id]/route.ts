// A game of the Games section, played as a page of the site (nice.kg/play/12).
// The page is the game's own engine (its look and logic, unchanged — see
// src/engines) filled with the game's content from the admin. No site header:
// the game takes the whole screen, as it always did.
import { readFile } from "node:fs/promises";
import path from "node:path";

const BACKEND = process.env.BACKEND_URL || "http://172.20.10.2:8080";
const ENGINES = new Set(["html-css", "python-bek", "python-life", "python-lab", "python-pro", "python-math"]);
const LANGS = new Set(["ru", "ky", "en"]);

// JSON inside <script>: nothing in it may end the script.
const scriptJSON = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
const escHTML = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function notFound() {
  return new Response("<!DOCTYPE html><meta charset=utf-8><title>404</title><p style='font:18px system-ui;padding:40px'>Игра не найдена. <a href='/ru/games'>Все игры</a></p>", {
    status: 404,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) return notFound();
  const res = await fetch(`${BACKEND}/api/play-courses/${id}`, { cache: "no-store" }).catch(() => null);
  if (!res || !res.ok) return notFound();
  const game = (await res.json()) as { id: number; title: string; engine: string; lang: string; content: unknown };
  const lang = LANGS.has(game.lang) ? game.lang : "ru";
  if (!ENGINES.has(game.engine)) return notFound();
  let page: string;
  try {
    page = await readFile(path.join(process.cwd(), "src/engines", `${game.engine}.${lang === "en" ? "ru" : lang}.html`), "utf8");
  } catch {
    return notFound();
  }
  const boot =
    `<script>window.__NICE_BOOT=${scriptJSON({ id: game.id, title: game.title, lang, content: game.content })}</script>` +
    `<script src="/engines/nice-boot.js?v=5"></script>`;
  page = page.replace("<!--NICE_TITLE-->", () => escHTML(game.title)).replace("<!--NICE_BOOT-->", () => boot);
  return new Response(page, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
