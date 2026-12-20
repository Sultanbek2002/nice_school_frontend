"use client";
import React, { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@iconify/react";
import { Link } from "@/i18n/navigation";
import { imgUrl } from "@/utils/imageLoader";
import { playerApi, playHref, setSession, siteGameHref, type MyGame, type Player, type SiteGame } from "@/utils/playerSession";

const INPUT =
  "w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-400 placeholder:text-slate-300";
const BTN = "px-5 py-3 rounded-2xl font-bold text-sm transition-colors active:scale-95 duration-150";

function Modal({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[1000] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md max-h-[92vh] overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

function Field({ label, hint, type, ...rest }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const t = useTranslations("Room");
  const [show, setShow] = useState(false);
  const secret = type === "password";
  return (
    <label className="block">
      <span className="block text-xs font-bold text-slate-500 mb-1">{label}</span>
      <span className="relative block">
        <input {...rest} type={secret && show ? "text" : type} className={`${INPUT} ${secret ? "!pr-12" : ""}`} />
        {secret && (
          <button
            type="button"
            onClick={() => setShow(!show)}
            aria-label={show ? t("hidePass") : t("showPass")}
            title={show ? t("hidePass") : t("showPass")}
            className="absolute inset-y-0 right-0 px-3.5 flex items-center text-slate-400 hover:text-teal-600 transition-colors"
          >
            <Icon icon={show ? "solar:eye-closed-bold" : "solar:eye-bold"} width={20} />
          </button>
        )}
      </span>
      {hint && <span className="block text-[11px] text-slate-400 mt-1">{hint}</span>}
    </label>
  );
}

export function AuthModal({ mode: initial, onClose }: { mode: "login" | "register"; onClose: () => void }) {
  const t = useTranslations("Room");
  const locale = useLocale();
  const [mode, setMode] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const reg = mode === "register";

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = Object.fromEntries([...f.entries()].map(([k, x]) => [k, String(x).trim()]));
    v.login = v.login.toLowerCase();
    v.password = String(f.get("password"));
    if (reg && v.password !== String(f.get("password2"))) {
      setErr(t("differ"));
      return;
    }
    delete v.password2;
    setBusy(true);
    setErr("");
    try {
      const s = await playerApi<{ token: string; player: Player }>("POST", reg ? "/play/register" : "/play/login", v, locale);
      setSession(s);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("err"));
    }
    setBusy(false);
  }

  return (
    <Modal onClose={onClose}>
      <div className="text-center mb-5">
        <h2 className="text-2xl font-black text-slate-800">{t("bannerTitle")}</h2>
      </div>
      <div className="grid grid-cols-2 gap-1 bg-slate-100 rounded-2xl p-1 mb-5">
        {(["login", "register"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setErr("");
            }}
            className={`py-2.5 rounded-xl text-sm font-bold transition-colors ${mode === m ? "bg-white text-teal-600 shadow-sm" : "text-slate-500"}`}
          >
            {m === "login" ? t("go") : t("register")}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-3" key={mode}>
        {reg && (
          <>
            <Field name="last_name" label={t("lastName")} required maxLength={60} autoComplete="family-name" />
            <Field name="first_name" label={t("firstName")} required maxLength={60} autoComplete="given-name" />
            <Field name="class_name" label={t("className")} maxLength={20} />
          </>
        )}
        <Field name="login" label={t("login")} hint={reg ? t("loginHint") : undefined} required autoComplete="username" autoCapitalize="none" spellCheck={false} />
        <Field name="password" type="password" label={t("password")} hint={reg ? t("passHint") : undefined} required autoComplete={reg ? "new-password" : "current-password"} />
        {reg && <Field name="password2" type="password" label={t("password2")} required autoComplete="new-password" />}
        {err && <p className="text-sm text-red-600 bg-red-50 rounded-xl px-4 py-2.5">{err}</p>}
        <button disabled={busy} className={`${BTN} w-full bg-teal-500 hover:bg-teal-600 text-white disabled:opacity-60`}>
          {busy ? t("wait") : reg ? t("create") : t("go")}
        </button>
        {!reg && <p className="text-xs text-slate-400 text-center">{t("forgot")}</p>}
      </form>
    </Modal>
  );
}

function PasswordModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations("Room");
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setMsg(null);
    try {
      const s = await playerApi<{ token: string; player: Player }>(
        "PUT",
        "/play/me/password",
        { old_password: f.get("old"), new_password: f.get("next") },
        locale
      );
      setSession(s);
      setMsg({ ok: true, text: t("passChanged") });
      setTimeout(onClose, 900);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : t("err") });
    }
    setBusy(false);
  }

  return (
    <Modal onClose={onClose}>
      <h2 className="text-xl font-black text-slate-800 mb-4">{t("changePass")}</h2>
      <form onSubmit={submit} className="space-y-3">
        <Field name="old" type="password" label={t("oldPass")} required autoComplete="current-password" />
        <Field name="next" type="password" label={t("newPass")} hint={t("passHint")} required minLength={6} autoComplete="new-password" />
        {msg && <p className={`text-sm rounded-xl px-4 py-2.5 ${msg.ok ? "text-teal-700 bg-teal-50" : "text-red-600 bg-red-50"}`}>{msg.text}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className={`${BTN} flex-1 bg-slate-100 text-slate-600 hover:bg-slate-200`}>
            {t("cancel")}
          </button>
          <button disabled={busy} className={`${BTN} flex-1 bg-teal-500 hover:bg-teal-600 text-white disabled:opacity-60`}>
            {busy ? t("wait") : t("save")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Bar({ value, total }: { value: number; total: number }) {
  const p = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
      <div className="h-full bg-gradient-to-r from-teal-400 to-teal-600 rounded-full transition-all" style={{ width: `${p}%` }} />
    </div>
  );
}

const MINI_BUTTON = "shrink-0 px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-600 text-white text-xs font-bold";

function MiniGame({ g, mine, action }: { g: SiteGame; mine?: MyGame; action: string }) {
  const t = useTranslations("Room");
  const done = !!mine && mine.total > 0 && mine.solved >= mine.total;
  return (
    <div className="flex gap-3 items-center bg-white rounded-2xl p-3 border border-slate-100 hover:shadow-md transition-shadow">
      <Link href={siteGameHref(g.id)} className="w-20 h-14 rounded-xl overflow-hidden bg-gradient-to-br from-[#0d1117] to-[#1f2a44] flex items-center justify-center shrink-0">
        {g.thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imgUrl(g.thumbnail, 256)} alt="" loading="lazy" className="w-full h-full object-cover" />
        ) : null}
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={siteGameHref(g.id)} className="block font-bold text-slate-800 text-sm truncate hover:text-teal-600">
          {g.title}
        </Link>
        {mine ? (
          <>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-0.5 mb-1">
              <span>{t("progress", { s: mine.solved, t: mine.total })}</span>
              {done && <span className="text-teal-600 font-bold">✓ {t("doneBadge")}</span>}
            </div>
            <Bar value={mine.solved} total={mine.total} />
          </>
        ) : (
          <p className="text-[11px] text-slate-400 mt-0.5">{t("tasks", { n: g.task_count })}</p>
        )}
      </div>
      {mine ? (
        // a started game continues right where the student stopped
        <a href={playHref(g.id)} target="_blank" rel="noopener" className={MINI_BUTTON}>
          {action} ▶
        </a>
      ) : (
        // a new game opens its page first: description, instructions, screenshots
        <Link href={siteGameHref(g.id)} className={MINI_BUTTON}>
          {action} ▶
        </Link>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-xs font-black text-slate-400 uppercase tracking-wider mb-2.5">{title}</h3>
      <div className="grid md:grid-cols-2 gap-2.5">{children}</div>
    </div>
  );
}

/** Top of the games page: sign-in for a guest, the student's own room after. */
export default function PlayerRoom({ player, games, mine }: { player: Player | null; games: SiteGame[]; mine: Record<number, MyGame> }) {
  const t = useTranslations("Room");
  const locale = useLocale();
  const [auth, setAuth] = useState<"login" | "register" | null>(null);
  const [pass, setPass] = useState(false);

  if (!player) {
    return (
      <>
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-500 to-teal-700 text-white p-6 md:p-8 mb-8 shadow-lg shadow-teal-100">
          <div className="relative flex flex-col md:flex-row md:items-center gap-5">
            <div className="flex-1">
              <h2 className="text-2xl font-black mb-1 !text-white">{t("bannerTitle")}</h2>
              <p className="text-teal-50 text-sm max-w-xl">{t("bannerText")}</p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={() => setAuth("login")} className={`${BTN} bg-white text-teal-700 hover:bg-teal-50 shadow-md`}>
                {t("enter")} →
              </button>
              <button onClick={() => setAuth("register")} className={`${BTN} bg-teal-800/40 hover:bg-teal-800/60 text-white`}>
                {t("register")}
              </button>
            </div>
          </div>
        </div>
        {auth && <AuthModal mode={auth} onClose={() => setAuth(null)} />}
      </>
    );
  }

  const list = Object.values(mine);
  const byId = new Map(games.map((g) => [g.id, g]));
  const solved = list.reduce((a, g) => a + g.solved, 0);
  const helped = list.reduce((a, g) => a + Math.min(g.helped ?? 0, g.solved), 0);
  const isDone = (g: MyGame) => g.total > 0 && g.solved >= g.total;
  const done = list.filter(isDone);
  const active = list.filter((g) => !isDone(g)).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  // not started yet: games in the visitor's language first
  const prefer = locale === "ky" ? "ky" : locale === "en" ? "en" : "ru";
  const fresh = games.filter((g) => !mine[g.id]).sort((a, b) => Number(b.lang === prefer) - Number(a.lang === prefer));
  const recommended = fresh.slice(0, 4);
  const rest = fresh.slice(4);
  const initials = `${player.last_name.charAt(0)}${player.first_name.charAt(0)}`.toUpperCase();

  const stats = [
    { label: t("statSolved"), value: solved, icon: "✅" },
    { label: t("statSelf"), value: solved - helped, icon: "💪" },
    { label: t("statDone"), value: done.length, icon: "🏆" },
    { label: t("statActive"), value: active.length, icon: "⏳" },
  ];

  return (
    <div className="bg-gradient-to-br from-teal-50 to-white rounded-3xl border border-teal-100 p-5 md:p-7 mb-10 shadow-sm space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-400 to-teal-600 text-white flex items-center justify-center text-2xl font-black shadow-md shrink-0">
          {initials}
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-2xl font-black text-slate-800 truncate">{t("hello", { name: player.first_name })}</h2>
          <p className="text-sm text-slate-500">
            {player.last_name} {player.first_name}
            {player.class_name && <> · {t("classN", { c: player.class_name })}</>} · {t("login")}: <span className="font-mono">{player.login}</span>
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setPass(true)} className={`${BTN} !py-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50`}>
            🔑 {t("changePass")}
          </button>
          <button onClick={() => setSession(null)} className={`${BTN} !py-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-red-50 hover:text-red-600`}>
            {t("signOut")}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="bg-white rounded-2xl p-4 border border-slate-100">
            <div className="text-2xl mb-1">{s.icon}</div>
            <div className="text-3xl font-black text-slate-800">{s.value}</div>
            <div className="text-xs text-slate-400 font-semibold">{s.label}</div>
          </div>
        ))}
      </div>

      <Section title={t("myGames")}>
        {active.length === 0 ? (
          <p className="text-sm text-slate-400 md:col-span-2">{t("noneStarted")}</p>
        ) : (
          active.map((m) => byId.get(m.course_id) && <MiniGame key={m.course_id} g={byId.get(m.course_id)!} mine={m} action={t("cont")} />)
        )}
      </Section>

      {done.length > 0 && (
        <Section title={`🏆 ${t("completed")}`}>
          {done.map((m) => byId.get(m.course_id) && <MiniGame key={m.course_id} g={byId.get(m.course_id)!} mine={m} action={t("again")} />)}
        </Section>
      )}

      {recommended.length > 0 && (
        <Section title={`⭐ ${t("recommended")}`}>
          {recommended.map((g) => (
            <MiniGame key={g.id} g={g} action={t("start")} />
          ))}
        </Section>
      )}

      {rest.length > 0 && (
        <Section title={t("siteGames")}>
          {rest.map((g) => (
            <MiniGame key={g.id} g={g} action={t("start")} />
          ))}
        </Section>
      )}

      {pass && <PasswordModal onClose={() => setPass(false)} />}
    </div>
  );
}
