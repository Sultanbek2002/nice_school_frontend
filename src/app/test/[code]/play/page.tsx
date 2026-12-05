"use client";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Cookies from "js-cookie";
import {createLiveTestCountdown, type LiveTestClock} from "@/utils/liveTestTimer";
import { GAME_WS_URL, GO_API_URL } from "@/utils/apiData";

interface Question { id: number; text: string; image_url?: string; type: string; options: string; points: number; time_limit: number; }
interface QMessage extends LiveTestClock { question: Question; index: number; total: number; ends_at: number; }
interface QuestionResult {
  session_id: number; user_id: number; display_name: string;
  answered: boolean; is_correct: boolean; points_awarded: number; needs_review: boolean; score: number;
}

const OPTION_COLOR = "#0c2440";
const OPTION_LABELS = ["A", "B", "C", "D", "E", "F"];
const TAB_WARNING_MS = 4000;

export default function PlayPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const wsRef = useRef<WebSocket | null>(null);

  const currentRef=useRef<QMessage|null>(null);
 const submittedRef=useRef(false);
 const [submission,setSubmission]=useState<"idle"|"sending"|"saved">("idle");
 const [answerError,setAnswerError]=useState("");
 const [connected,setConnected]=useState(false);
 const [manualGrade,setManualGrade]=useState<QuestionResult|null>(null);
 const [current, setCurrent] = useState<QMessage | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedMulti, setSelectedMulti] = useState<string[]>([]);
  const [textAnswer, setTextAnswer] = useState("");
  const [essayAnswer, setEssayAnswer] = useState("");
  const [orderPicked, setOrderPicked] = useState<string[]>([]);
  const [matchPairs, setMatchPairs] = useState<Record<number, string>>({});
  const [matchActiveLeft, setMatchActiveLeft] = useState<number | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaUploading, setMediaUploading] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const [questionEnded, setQuestionEnded] = useState<string | null>(null); // correct_answer JSON
  const [questionResults, setQuestionResults] = useState<QuestionResult[]>([]);
  const [score, setScore] = useState(0);
  const [myUserID, setMyUserID] = useState(0);
  const [displayName, setDisplayName] = useState("");
  const [tabSwitches, setTabSwitches] = useState(0);
  const [showTabWarning, setShowTabWarning] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tabWarningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const token = Cookies.get("auth_token");
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split(".")[1]));
        setMyUserID(payload.user_id || 0);
        setDisplayName(payload.full_name || payload.email?.split("@")[0] || "");
        return;
      } catch {}
    }
    const stored = sessionStorage.getItem("lt_anon_uid");
    setMyUserID(stored ? parseInt(stored, 10) : 0);
  }, []);

  useEffect(() => {
    if(!myUserID)return;
    let cancelled=false;
    let reconnectTimer:ReturnType<typeof setTimeout>|null=null;
    const connect=(existing?:WebSocket)=>{
      if(cancelled)return;
      const ws=existing?.readyState===WebSocket.OPEN?existing:new WebSocket(`${GAME_WS_URL}/api/live-test/${code}/ws`);
      wsRef.current=ws;(window as any).__ltWs=ws;
      const join=()=>{setConnected(true);ws.send(JSON.stringify({type:"join",data:{display_name:displayName,user_id:myUserID}}))};
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === "question") {
          setQuestionEnded(null);
          applyQuestion(msg.data as QMessage);
        } else if (msg.type === "question_ended") {
          if(currentRef.current?.question.id!==msg.data.question_id)return;
          const results: QuestionResult[] = msg.data.results || [];
          setQuestionEnded(msg.data.correct_answer);
          setQuestionResults(results);
          setAnswered(true);
 setTimeLeft(0);if(timerRef.current)clearInterval(timerRef.current);
          const mine = results.find((r) => r.user_id === myUserID);
          if (mine) setScore(mine.score);
         } else if (msg.type==="time_sync" && currentRef.current?.question.id===msg.data.question_id) {
          startTimer(msg.data);
        } else if (msg.type==="answer_ack" && currentRef.current?.question.id===msg.data.question_id) {
          submittedRef.current=true;setAnswered(true);setSubmission("saved");setAnswerError("");
          const answer=msg.data.answer || "";
          setSelected(answer);setTextAnswer(answer);setEssayAnswer(answer);
          try {const values=JSON.parse(answer);if(Array.isArray(values)){setSelectedMulti(values);setOrderPicked(values);setMatchPairs(Object.fromEntries(values.map((v:string,i:number)=>[i,v])))}}catch{}
          if(currentRef.current?.question.type==="media")setMediaUrl(answer);
        } else if (msg.type==="answer_rejected" && currentRef.current?.question.id===msg.data.question_id) {
          submittedRef.current=false;setAnswered(false);setSubmission("idle");setAnswerError(msg.data.message);
        } else if (msg.type==="grade_result" && currentRef.current?.question.id===msg.data.question_id) {
          setManualGrade(msg.data);setScore(msg.data.score);
        } else if (msg.type==="standings") {
          const mine=msg.data.sessions?.find((s:{user_id:number})=>s.user_id===myUserID);if(mine)setScore(mine.score);
        } else if (msg.type === "finished") {
          router.push(`/test/${code}/results`);
        } else if (msg.type === "cancelled") {
          router.push("/test");
        }
      } catch {}
    };

      ws.onopen=join;
      ws.onerror=()=>{};
      ws.onclose=()=>{
        if(cancelled)return;
        setConnected(false);
        reconnectTimer=setTimeout(()=>connect(),1500);
      };
      if(ws.readyState===WebSocket.OPEN)join();
    };
    connect((window as any).__ltWs);
    sessionStorage.removeItem(`lt_q_${code}`);
    return()=>{
      cancelled=true;if(reconnectTimer)clearTimeout(reconnectTimer);
      wsRef.current?.close();delete (window as any).__ltWs;
      if(timerRef.current)clearInterval(timerRef.current);
    };
  },[myUserID,code,displayName]);

  // Anti-cheat: flag (not auto-fail) when the student leaves the test tab/app.
  // Browsers don't let JS block tab switching, so detection + reporting to the
  // teacher is the only feasible enforcement — a hard auto-submit risks
  // punishing accidental swipes/notifications as hard as real cheating.
  useEffect(() => {
    const onVisibility = () => {
      if(document.visibilityState==="visible"&&wsRef.current?.readyState===WebSocket.OPEN){wsRef.current.send(JSON.stringify({type:"sync"}));return}
      if (document.visibilityState !== "hidden" || !current) return;
      setTabSwitches((prev) => {
        const next = prev + 1;
        wsRef.current?.send(JSON.stringify({ type: "tab_switch", data: { count: 1 } }));
        return next;
      });
      setShowTabWarning(true);
      if (tabWarningTimerRef.current) clearTimeout(tabWarningTimerRef.current);
      tabWarningTimerRef.current = setTimeout(() => setShowTabWarning(false), TAB_WARNING_MS);
    };
    const clockSync=setInterval(()=>{if(!document.hidden&&wsRef.current?.readyState===WebSocket.OPEN)wsRef.current.send(JSON.stringify({type:"sync"}))},5000);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(clockSync);
      if (tabWarningTimerRef.current) clearTimeout(tabWarningTimerRef.current);
    };
  }, [current]);

  const startTimer=(clock:LiveTestClock)=>{
    if(timerRef.current)clearInterval(timerRef.current);
    const remaining=createLiveTestCountdown(clock);
    const tick=()=>{const seconds=remaining();setTimeLeft(seconds);if(seconds===0&&timerRef.current)clearInterval(timerRef.current)};
    timerRef.current=setInterval(tick,200);tick();
  };

  const applyQuestion = (q: QMessage) => {
    currentRef.current=q;submittedRef.current=false;setSubmission("idle");setAnswerError("");setManualGrade(null);
    setCurrent(q);
    setAnswered(false);
    setSelected(null);
    setSelectedMulti([]);
    setTextAnswer("");
    setEssayAnswer("");
    setOrderPicked([]);
    setMatchPairs({});
    setMatchActiveLeft(null);
    setMediaUrl(null);
    setMediaError("");
    setQuestionEnded(null);
    setQuestionResults([]);
    startTimer(q);

  };

  const parseOptions = (s: string): string[] => {
    try {const value=JSON.parse(s);return Array.isArray(value)?value:[];} catch { return []; }
  };
  const parseMatchOptions = (s: string): { left: string[]; right: string[] } => {
    try { const o = JSON.parse(s); return { left: o.left || [], right: o.right || [] }; } catch { return { left: [], right: [] }; }
  };
  const parseCorrect = (s: string): string[] => {
    try { return JSON.parse(s); } catch { return [s]; }
  };

  const submitAnswer = (answer: string) => {
    if (submittedRef.current || answered || !current || timeLeft<=0) return;
    if(!wsRef.current || wsRef.current.readyState!==WebSocket.OPEN){setAnswerError("Нет связи. Подождите восстановления соединения.");return}
    submittedRef.current=true;setSubmission("sending");setAnswerError("");
    setAnswered(true);
    wsRef.current.send(JSON.stringify({ type: "answer", data: { question_id: current.question.id, answer } }));
  };

  const toggleMulti = (opt: string) =>
    setSelectedMulti((p) => p.includes(opt) ? p.filter((x) => x !== opt) : [...p, opt]);

  const pickOrderItem = (item: string) => {
    if (answered || timeLeft<=0 || orderPicked.includes(item)) return;
    setOrderPicked((p) => [...p, item]);
  };
  const resetOrder = () => { if (!answered) setOrderPicked([]); };

  const pickMatch = (leftIdx: number, rightVal: string) => {
    if (answered || timeLeft<=0) return;
    setMatchPairs((prev) => {
      const next = { ...prev };
      // free up this right value if it was assigned to a different left item
      for (const k of Object.keys(next)) {
        if (next[+k] === rightVal) delete next[+k];
      }
      next[leftIdx] = rightVal;
      return next;
    });
    setMatchActiveLeft(null);
  };

  const uploadMedia = async (file: File) => {
    setMediaUploading(true);
    setMediaError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`${GO_API_URL}/api/live-test/${code}/upload-answer-media`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ошибка загрузки");
      setMediaUrl(data.url);
    } catch (e: any) {
      setMediaError(e.message || "Ошибка загрузки");
    } finally {
      setMediaUploading(false);
    }
  };

  if (!current) {
    return (
      <div className="flex h-[100dvh] items-center justify-center overflow-hidden bg-gradient-to-br from-slate-gray via-white to-deep-slate">
        <div className="text-center text-midnight_text">
          <div className="mb-3 text-5xl">⏳</div>
          <p className="text-base font-semibold">Ожидание вопроса...</p>
        </div>
      </div>
    );
  }

  const qtype = current.question.type;
  const opts = parseOptions(current.question.options);
  const matchOpts = qtype === "matching" ? parseMatchOptions(current.question.options) : { left: [], right: [] };
  const orderOpts = qtype === "ordering" ? opts : [];
  const timerPercent = (timeLeft / current.question.time_limit) * 100;
  const correctList = questionEnded ? parseCorrect(questionEnded) : [];
  const showResult = questionEnded !== null || manualGrade!==null;
    const myResult = manualGrade || questionResults.find((r) => r.user_id === myUserID);

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-gradient-to-br from-slate-gray via-white to-deep-slate">

      {/* Tab-switch warning */}
      {showTabWarning && (
        <div className="absolute inset-x-0 top-0 z-50 bg-red-600 px-3 py-2 text-center text-xs font-bold text-white shadow-lg sm:text-sm">
          ⚠️ Вы покинули вкладку теста! Это фиксируется ({tabSwitches})
        </div>
      )}

      {!connected&&<p role="status" className="bg-amber-100 p-2 text-center text-sm text-amber-900">Восстанавливаем соединение…</p>}
      {/* Top bar */}
      <div className="shrink-0 px-3 pt-3 pb-2">
        <div className="mb-1 flex items-center justify-between text-xs text-grey">
          <span>{current.index + 1} / {current.total}</span>
          <span>{current.question.points} баллов</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full rounded-full transition-all duration-1000 ${timeLeft <= 5 ? "bg-red-500" : "bg-primary"}`}
            style={{ width: `${timerPercent}%` }}
          />
        </div>
        <div className="mt-1 flex justify-end text-xs text-grey">
          <span className="font-bold text-midnight_text">Счёт: {score}</span>
        </div>
      </div>

      {/* Question + side timer */}
      <div className="flex shrink-0 items-stretch gap-2 px-3 pb-2">
        <div className="min-w-0 max-h-[26dvh] flex-1 overflow-y-auto rounded-2xl bg-white p-4 text-center shadow-md border border-slate-100">
          {current.question.image_url && (
            <img
              src={current.question.image_url.startsWith("http") ? current.question.image_url : `${GO_API_URL}${current.question.image_url}`}
              alt=""
              className="mx-auto mb-3 max-h-[15dvh] rounded-xl object-contain"
            />
          )}
          <p className="text-xl font-black leading-snug text-midnight_text sm:text-2xl">
            {current.question.text}
          </p>
        </div>

        {/* Big side timer */}
        <div className="flex shrink-0 items-center">
          <div
            className="flex items-center justify-center rounded-full shadow-lg"
            style={{
              width: 76, height: 76,
              background: `conic-gradient(${timeLeft <= 5 ? "#ef4444" : "#17a589"} ${timerPercent}%, #e2e8f0 0)`,
            }}
          >
            <div className="flex h-[66px] w-[66px] items-center justify-center rounded-full bg-white">
              <span className={`text-3xl font-black tabular-nums ${timeLeft <= 5 ? "text-red-500 animate-pulse" : "text-midnight_text"}`}>
                {timeLeft}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Answer result overlay — only appears once the question is revealed
          (time's up or the teacher moved on), never right after answering */}
      {showResult && (
        <div className={`mx-3 mb-2 shrink-0 rounded-2xl p-3 text-center text-white ${
          myResult?.needs_review ? "bg-orange-500/90" : myResult?.is_correct ? "bg-primary/90" : "bg-red-500/90"
        }`}>
          {myResult?.needs_review ? (
            <div className="text-base font-bold">
              {myResult?.answered ? "⏳ Ожидаем проверку преподавателя" : "⏰ Время вышло — вы не ответили"}
            </div>
          ) : myResult?.answered ? (
            <>
              <div className="text-base font-bold">{myResult.is_correct ? `✅ Верно! +${myResult.points_awarded} баллов` : myResult.points_awarded > 0 ? `☑️ Частично верно! +${myResult.points_awarded} баллов` : "❌ Неверно"}</div>
              {!myResult.is_correct && correctList.length > 0 && (
                <div className="mt-1 text-sm opacity-90">Правильный ответ: <span className="font-bold">{correctList.join(", ")}</span></div>
              )}
            </>
          ) : (
            <>
              <div className="text-base font-bold">⏰ Время вышло — вы не ответили</div>
              {correctList.length > 0 && (
                <div className="mt-1 text-sm opacity-90">Правильный ответ: <span className="font-bold">{correctList.join(", ")}</span></div>
              )}
            </>
          )}
        </div>
      )}

      {answerError&&<p role="alert" className="mx-3 mb-2 rounded-xl bg-red-50 p-3 text-red-700">{answerError}</p>}
      {answered&&!showResult&&<p role="status" className="mx-3 mb-2 rounded-xl bg-white p-3 text-center font-semibold text-midnight_text">{submission==="sending"?"Отправляем ответ…":submission==="saved"?"✓ Ваш ответ принят. Ожидаем остальных участников.":"Ожидаем результат."}</p>}
      {/* Options — scrollable safety net, but sized to fit without needing it in the normal case */}
      <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">

          {qtype === "single" && (
            <div className="grid flex-1 auto-rows-fr grid-cols-2 gap-2 sm:gap-3">
              {opts.map((opt, i) => {
                const isCorrectOpt = showResult && correctList.includes(opt);
                const isSelected = selected === opt;
                return (
                  <button
                    key={i}
                    disabled={answered || !connected || timeLeft<=0}
                    aria-pressed={isSelected}
                    onClick={() => { if(submittedRef.current)return; setSelected(opt); submitAnswer(opt); }}
                    className="flex min-h-[64px] items-center justify-center rounded-2xl border-2 text-center font-semibold text-white transition-all active:scale-95"
                    style={{
                      background: isSelected ? "#2563eb" : isCorrectOpt ? "#22c55e" : OPTION_COLOR,
                      boxShadow: isSelected ? "0 0 0 4px #38bdf8" : "none",
                      borderColor: isCorrectOpt ? "#16a34a" : isSelected ? "#38bdf8" : OPTION_COLOR,
                    }}
                  >
                    <span className="mr-1.5 font-mono font-black text-sm opacity-70">{OPTION_LABELS[i]})</span>
                    <span className="text-lg leading-tight sm:text-xl">{opt}</span>
                    {isSelected && <span className="ml-2 text-sm font-bold">✓ Выбрано</span>}
                    {isCorrectOpt && <span className="ml-1.5">✅</span>}
                  </button>
                );
              })}
            </div>
          )}

          {qtype === "multiple" && (
            <div className="flex flex-1 flex-col">
              <div className="grid flex-1 auto-rows-fr grid-cols-2 gap-2 mb-3">
                {opts.map((opt, i) => {
                  const isCorrectOpt = showResult && correctList.includes(opt);
                  const isSelected = selectedMulti.includes(opt);
                  return (
                    <button
                      key={i}
                      disabled={answered || !connected || timeLeft<=0}
                      aria-pressed={isSelected}
                      onClick={() => toggleMulti(opt)}
                      className="flex min-h-[64px] items-center justify-center rounded-2xl border-2 text-center font-semibold text-white transition-all active:scale-95"
                      style={{
                        background: isSelected ? "#2563eb" : isCorrectOpt ? "#22c55e" : OPTION_COLOR,
                      boxShadow: isSelected ? "0 0 0 4px #38bdf8" : "none",
                        borderColor: isCorrectOpt ? "#16a34a" : isSelected ? "#38bdf8" : OPTION_COLOR,
                      }}
                    >
                      <span className="mr-1.5 font-black">{isSelected ? "✓" : OPTION_LABELS[i] + ")"}</span>
                      <span className="text-lg leading-tight sm:text-xl">{opt}</span>
                      {isSelected && <span className="ml-2 text-sm font-bold">✓ Выбрано</span>}
                    {isCorrectOpt && <span className="ml-1.5">✅</span>}
                    </button>
                  );
                })}
              </div>
              <button
                disabled={answered || !connected || timeLeft<=0 || selectedMulti.length === 0}
                onClick={() => submitAnswer(JSON.stringify(selectedMulti))}
                className="w-full shrink-0 rounded-2xl bg-primary py-3.5 font-bold text-white shadow-md disabled:opacity-50 active:scale-95"
              >
                Подтвердить
              </button>
            </div>
          )}

          {qtype === "true_false" && (
            <div className="grid flex-1 grid-cols-2 gap-3">
              {["Туура", "Жалган"].map((v, i) => {
                const isCorrectOpt = showResult && correctList.includes(v);
                const isSelected = selected === v;
                return (
                  <button
                    key={v}
                    disabled={answered || !connected || timeLeft<=0}
                    aria-pressed={isSelected}
                    onClick={() => { if(submittedRef.current)return; setSelected(v); submitAnswer(v); }}
                    className="flex min-h-[100px] flex-col items-center justify-center rounded-2xl border-2 font-extrabold text-white transition-all active:scale-95"
                    style={{
                      background: isSelected ? "#2563eb" : isCorrectOpt ? "#22c55e" : OPTION_COLOR,
                      boxShadow: isSelected ? "0 0 0 4px #38bdf8" : "none",
                      borderColor: isCorrectOpt ? "#16a34a" : isSelected ? "#38bdf8" : OPTION_COLOR,
                    }}
                  >
                    <span className="mb-1 text-4xl">{v === "Туура" ? "✅" : "❌"}</span>
                    {/* Значение (v), отправляемое на сервер, остаётся "Туура"/"Жалган" —
                        совместимость со старыми вопросами в базе; переводим только подпись */}
                    <span className="text-xl sm:text-2xl">{v === "Туура" ? "Верно" : "Неверно"}</span>
                    {isSelected&&<span className="mt-2 text-sm">✓ Выбрано</span>}
                  </button>
                );
              })}
            </div>
          )}

          {qtype === "fill_blank" && opts.length > 0 && (
            <div className="flex flex-1 flex-col items-center justify-center gap-3">
              <div className="flex flex-wrap justify-center gap-2.5">
                {opts.map((opt, i) => {
                  const isCorrectOpt = showResult && correctList.includes(opt);
                  const isSelected = selected === opt;
                  return (
                    <button
                      key={i}
                      disabled={answered || !connected || timeLeft<=0}
                      aria-pressed={isSelected}
                    onClick={() => { if(submittedRef.current)return; setSelected(opt); submitAnswer(opt); }}
                      className="rounded-2xl border-2 px-3 py-2 text-xl font-bold text-white transition-all active:scale-95 sm:text-2xl"
                      style={{
                        background: isSelected ? "#2563eb" : isCorrectOpt ? "#22c55e" : OPTION_COLOR,
                      boxShadow: isSelected ? "0 0 0 4px #38bdf8" : "none",
                        borderColor: isCorrectOpt ? "#16a34a" : isSelected ? "#38bdf8" : OPTION_COLOR,
                      }}
                    >
                      {opt}
                      {isSelected && <span className="ml-2 text-sm font-bold">✓ Выбрано</span>}
                    {isCorrectOpt && <span className="ml-2">✅</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(qtype === "text" || (qtype === "fill_blank" && opts.length === 0)) && (
            <div className="flex flex-1 flex-col justify-center gap-3">
              <input
                value={textAnswer}
                onChange={(e) => setTextAnswer(e.target.value)}
                disabled={answered || !connected || timeLeft<=0}
                placeholder={qtype === "fill_blank" ? "Впишите пропущенное слово..." : "Введите ваш ответ..."}
                className="w-full rounded-2xl bg-white px-4 py-4 text-center text-base text-midnight_text placeholder:text-grey/60 border border-slate-200 shadow-sm focus:border-primary focus:outline-none"
              />
              <button
                disabled={answered || !connected || timeLeft<=0 || !textAnswer.trim()}
                onClick={() => submitAnswer(textAnswer)}
                className="w-full rounded-2xl bg-primary py-3.5 font-bold text-white shadow-md disabled:opacity-50 active:scale-95"
              >
                Ответить
              </button>
            </div>
          )}

          {qtype === "essay" && (
            <div className="flex flex-1 flex-col gap-2">
              <textarea
                value={essayAnswer}
                onChange={(e) => setEssayAnswer(e.target.value)}
                disabled={answered || !connected || timeLeft<=0}
                placeholder="Развёрнутый ответ..."
                className="min-h-0 flex-1 resize-none rounded-2xl bg-white px-4 py-3 text-sm text-midnight_text placeholder:text-grey/60 border border-slate-200 shadow-sm focus:border-primary focus:outline-none"
              />
              <button
                disabled={answered || !connected || timeLeft<=0 || !essayAnswer.trim()}
                onClick={() => submitAnswer(essayAnswer)}
                className="w-full shrink-0 rounded-2xl bg-primary py-3.5 font-bold text-white shadow-md disabled:opacity-50 active:scale-95"
              >
                Отправить (проверит преподаватель)
              </button>
            </div>
          )}

          {qtype === "media" && (
            <div className="flex flex-1 flex-col items-center justify-center gap-3">
              {!mediaUrl ? (
                <>
                  <label className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-white py-8 text-grey">
                    <span className="text-3xl">📎</span>
                    <span className="text-sm">{mediaUploading ? "Загрузка..." : "Выбрать фото или аудио"}</span>
                    <input
                      type="file"
                      accept="image/*,audio/*"
                      disabled={answered || !connected || timeLeft<=0 || mediaUploading}
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && uploadMedia(e.target.files[0])}
                    />
                  </label>
                  {mediaError && <p className="text-sm text-red-500">{mediaError}</p>}
                </>
              ) : (
                <>
                  {/\.(jpg|jpeg|png|webp)$/i.test(mediaUrl) ? (
                    <img src={mediaUrl} alt="ответ" className="max-h-[30dvh] rounded-2xl object-contain shadow-md" />
                  ) : (
                    <audio src={mediaUrl} controls className="w-full" />
                  )}
                  <button
                    disabled={answered || !connected || timeLeft<=0}
                    onClick={() => submitAnswer(mediaUrl)}
                    className="w-full shrink-0 rounded-2xl bg-primary py-3.5 font-bold text-white shadow-md disabled:opacity-50 active:scale-95"
                  >
                    Отправить ответ
                  </button>
                  {!answered && (
                    <button onClick={() => setMediaUrl(null)} className="text-xs text-grey underline">Выбрать другой файл</button>
                  )}
                </>
              )}
            </div>
          )}

          {qtype === "ordering" && (
            <div className="flex flex-1 flex-col gap-2">
              <p className="shrink-0 text-center text-xs text-grey">Нажимайте по порядку</p>
              <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
                {orderPicked.map((item, i) => (
                  <div key={`picked-${item}`} className="flex items-center gap-2 rounded-xl bg-white px-2 py-1.5 shadow-sm border border-slate-100">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">{i + 1}</span>
                    <span className="text-lg font-semibold text-midnight_text">{item}</span>
                  </div>
                ))}
                {orderOpts.filter((o) => !orderPicked.includes(o)).map((item) => (
                  <button
                    key={item}
                    disabled={answered || !connected || timeLeft<=0}
                    onClick={() => pickOrderItem(item)}
                    className="rounded-xl border-2 border-[#0c2440] bg-[#0c2440] px-2 py-1.5 text-left text-lg font-semibold text-white shadow-sm active:scale-95"
                  >
                    {item}
                  </button>
                ))}
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  disabled={answered || !connected || timeLeft<=0 || orderPicked.length === 0}
                  onClick={resetOrder}
                  className="flex-1 rounded-2xl border border-slate-300 py-3 text-sm font-semibold text-grey disabled:opacity-40"
                >
                  Сбросить
                </button>
                <button
                  disabled={answered || !connected || timeLeft<=0 || orderPicked.length !== orderOpts.length}
                  onClick={() => submitAnswer(JSON.stringify(orderPicked))}
                  className="flex-[2] rounded-2xl bg-primary py-3 font-bold text-white shadow-md disabled:opacity-50 active:scale-95"
                >
                  Подтвердить
                </button>
              </div>
            </div>
          )}

          {qtype === "matching" && (
            <div className="flex min-h-0 flex-1 gap-2 overflow-y-auto">
              <div className="flex flex-1 flex-col gap-1.5">
                {matchOpts.left.map((l, i) => (
                  <button
                    key={l}
                    disabled={answered || !connected || timeLeft<=0}
                    onClick={() => setMatchActiveLeft(i)}
                    className={`rounded-xl border-2 px-2 py-1.5 text-left text-base font-semibold active:scale-95 sm:text-lg ${matchActiveLeft === i ? "border-sky-400 bg-[#0c2440] text-white ring-2 ring-sky-400" : "border-[#0c2440] bg-[#0c2440] text-white shadow-sm"}`}
                  >
                    {l}
                    {matchPairs[i] && <span className="ml-2 text-xs text-white/80">✓ → {matchPairs[i]}</span>}
                  </button>
                ))}
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                {matchOpts.right.map((r) => {
                  const usedBy = Object.entries(matchPairs).find(([, v]) => v === r)?.[0];
                  return (
                    <button
                      key={r}
                      disabled={answered || !connected || timeLeft<=0 || matchActiveLeft === null}
                      onClick={() => matchActiveLeft !== null && pickMatch(matchActiveLeft, r)}
                      className={`rounded-xl border-2 px-2 py-1.5 text-left text-base font-semibold active:scale-95 disabled:opacity-40 sm:text-lg ${usedBy !== undefined ? "border-sky-400 bg-[#0c2440] text-white ring-2 ring-sky-400" : "border-[#0c2440] bg-[#0c2440] text-white shadow-sm"}`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
              <div className="sr-only" />
            </div>
          )}
          {qtype === "matching" && (
            <button
              disabled={answered || !connected || timeLeft<=0 || Object.keys(matchPairs).length !== matchOpts.left.length}
              onClick={() => submitAnswer(JSON.stringify(matchOpts.left.map((_, i) => matchPairs[i])))}
              className="mt-2 w-full shrink-0 rounded-2xl bg-primary py-3.5 font-bold text-white shadow-md disabled:opacity-50 active:scale-95"
            >
              Подтвердить
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
