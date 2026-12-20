// Student account of the Games section (login + password, separate from site
// accounts). The session is shared with the games themselves
// (public/engines/nice-boot.js reads the same localStorage key).
import { GO_API_URL } from "@/utils/apiData";

export interface Player {
  id: number;
  last_name: string;
  first_name: string;
  class_name: string;
  login: string;
}

export interface SiteGame {
  id: number;
  title: string;
  description: string;
  instructions: string;
  thumbnail: string;
  lang: string;
  task_count: number;
  created_at: string;
}

export interface MyGame {
  course_id: number;
  title: string;
  thumbnail: string;
  solved: number;
  helped: number;
  total: number;
  updated_at: string;
}

const KEY = "nice_player";
const EVENT = "nice-player";

export function getSession(): { token: string; player: Player } | null {
  if (typeof window === "undefined") return null;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    return s?.token && s?.player ? s : null;
  } catch {
    return null;
  }
}

export function setSession(s: { token: string; player: Player } | null) {
  if (s) localStorage.setItem(KEY, JSON.stringify(s));
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}

/** Calls fn when the student signs in or out (here or in another tab). */
export function onSessionChange(fn: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && fn();
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener("storage", onStorage);
  };
}

/** Calls fn when the visitor comes back to this tab: a game played in another tab has new progress. */
export function onTabReturn(fn: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  const onChange = () => {
    clearTimeout(timer);
    // the game saves at the moment its tab is left: give that a second to finish
    if (document.visibilityState === "visible") timer = setTimeout(fn, 1000);
  };
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

// The server answers in Russian; these are the Kyrgyz versions.
const KY_ERRORS: Record<string, string> = {
  "Неверный логин или пароль": "Логин же сырсөз туура эмес",
  "Такой логин уже занят — придумайте другой": "Бул логин бош эмес — башкасын ойлоп тап",
  "Укажите фамилию": "Фамилияңды жаз",
  "Укажите имя": "Атыңды жаз",
  "Пароль должен быть не короче 6 символов": "Сырсөз кеминде 6 белгиден турушу керек",
  "Логин: 3–32 символа — латинские буквы, цифры, точка, _ или -": "Логин: 3–32 белги — латын тамгалары, сандар, чекит, _ же -",
  "Старый пароль неверный": "Азыркы сырсөз туура эмес",
  "Аккаунт отключён. Обратитесь к учителю": "Аккаунт өчүрүлгөн. Мугалимге кайрыл",
  "Слишком много неверных попыток. Подождите": "Өтө көп туура эмес аракет. Бир аз күт",
  "Слишком много попыток. Попробуйте чуть позже": "Өтө көп аракет. Бир аздан кийин кайра аракет кыл",
};

export async function playerApi<T>(method: string, path: string, body?: unknown, locale = "ru"): Promise<T> {
  const s = getSession();
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (s) headers.Authorization = `Bearer ${s.token}`;
  const r = await fetch(`${GO_API_URL}/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && s && path !== "/play/login") setSession(null); // session ended (password changed, account off)
    const m: string = d.error || `Error ${r.status}`;
    throw new Error((locale === "ky" && KY_ERRORS[m]) || m);
  }
  return d as T;
}

/** Published games of the site and, for a signed-in student, their progress by game id. */
export async function loadSiteGames(): Promise<{ games: SiteGame[]; mine: Record<number, MyGame> }> {
  const games = await fetch(`${GO_API_URL}/api/play-courses`)
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);
  let mine: Record<number, MyGame> = {};
  if (getSession()) {
    try {
      const list = await playerApi<MyGame[]>("GET", "/play/games");
      mine = Object.fromEntries(list.map((g) => [g.course_id, g]));
    } catch {}
  }
  return { games: Array.isArray(games) ? games : [], mine };
}

export const siteGameHref = (id: number) => `/games/site/${id}`;
export const playHref = (id: number) => `/play/${id}`;
