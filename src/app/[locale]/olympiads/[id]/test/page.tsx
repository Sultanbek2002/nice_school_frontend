"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import Cookies from "js-cookie";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { GO_API_URL } from "@/utils/apiData";
import { loadFaceApi } from "@/utils/faceModels";

// ─── Types ───────────────────────────────────────────────
interface Olympiad {
    ID: number; title: string; subject: string; time_limit: number; status: string; start_time: string | null;
    require_face_verification: boolean;
}
interface Question {
    id: number; type: string; text: string; image_url: string;
    hint: string; options: string; points: number; order_num: number;
}
interface SubmitResult {
    score: number; max_score: number; percentage: number; result_id: number;
    has_open_questions?: boolean;
}

type Stage =
    | "photo"
    | "loading"       // fetching olympiad + app info
    | "permission"    // ask user to allow camera + mic before face stages
    | "face-setup"    // first-time / re-registration face scan (no stored descriptor)
    | "face-check"    // camera verification (up to 3 attempts)
    | "testing"       // timer + questions
    | "submitted"     // result screen (no open questions)
    | "pending-review" // submitted but has open questions — waiting for admin
    | "blocked"       // 3 attempts failed
    | "no-access"     // app not approved / olympiad not active
    | "already-done"; // already submitted

const MAX_ATTEMPTS = 3;

function getToken() { return Cookies.get("auth_token") || ""; }

// Временно: шлём диагностику записи видео-прокторинга на сервер, чтобы видеть её
// в логах бэкенда, не полагаясь на то, что кто-то успеет открыть консоль браузера
// в моменте. Убрать после того, как причина пустого video_url будет найдена.
function recDebug(tag: string, data?: Record<string, unknown>) {
    console.log(`[REC] ${tag}`, data ?? "");
    try {
        fetch(`${GO_API_URL}/api/debug-log`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
            body: JSON.stringify({ tag, data, ts: Date.now() }),
            keepalive: true,
        }).catch(() => {});
    } catch {}
}

function VideoUploadingOverlay() {
    const t = useTranslations("OlympiadTest");
    return (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-6 max-w-sm text-center shadow-2xl">
                <div className="text-4xl mb-3 animate-pulse">📹</div>
                <p className="font-black text-slate-800 mb-1">{t("videoSaving")}</p>
                <p className="text-sm text-slate-500">{t("dontClose")}</p>
            </div>
        </div>
    );
}

// ─── Component ────────────────────────────────────────────
export default function TestPage({ params }: { params: Promise<{ id: string; locale: string }> }) {
    const { id, locale } = React.use(params);
    const t = useTranslations("OlympiadTest");
    const [olympiad,   setOlympiad]  = useState<Olympiad | null>(null);
    const [questions,  setQuestions] = useState<Question[]>([]);
    const [stage,      setStage]     = useState<Stage>("loading");
    const [noAccessMsg, setNoAccessMsg] = useState("");

    // Face check
    const [mpReady,     setMpReady]    = useState(false);
    const [mpLoading,   setMpLoading]  = useState(false);
    const [camError,    setCamError]   = useState("");
    const [attempts,    setAttempts]   = useState(0);
    const [verifying,   setVerifying]  = useState(false);
    const [faceMsg,     setFaceMsg]    = useState("");
    const [faceMsgType, setFaceMsgType] = useState<"info"|"error"|"ok">("info");
    const [capturing,   setCapturing]  = useState(false);
    const [countdown,   setCountdown]  = useState(0);

    const videoRef         = useRef<HTMLVideoElement>(null);
    const mobileVideoRef   = useRef<HTMLVideoElement>(null); // mobile overlay — separate ref needed (same ref = last wins)
    const canvasRef        = useRef<HTMLCanvasElement>(null);
    const streamRef        = useRef<MediaStream | null>(null);
    const rafRef           = useRef<number>(0);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const nextStageRef     = useRef<"face-check" | "face-setup">("face-check");
    const recordedChunksRef = useRef<Blob[]>([]);
    const recordedMimeRef  = useRef<string>("video/webm");
    const landmarkRef = useRef<import("@mediapipe/tasks-vision").FaceLandmarker | null>(null);
    const stableRef  = useRef(0);
    const cdRunRef   = useRef(false);
    const attemptsRef = useRef(0);  // ref so captureAndVerify always sees current count
    const blockedRef  = useRef(false); // set true after max attempts to stop RAF immediately

    // Quiz
    const [answers,    setAnswers]    = useState<Record<number, string>>({});
    const [timeLeft,   setTimeLeft]   = useState(0);
    const [startedAt,  setStartedAt]  = useState(0);
    const [submitting, setSubmitting] = useState(false);
    const [videoUploading, setVideoUploading] = useState(false);
    const [result,     setResult]     = useState<SubmitResult | null>(null);
    const [currentIdx, setCurrentIdx] = useState(0);
    const [flagged,    setFlagged]    = useState<Set<number>>(new Set());

    const deadlineRef = useRef(0);
    const submitRef = useRef<(auto?: boolean) => void>(() => {});
    const readQuestions = async (response: Response): Promise<Question[]> => {
        if (!response.ok) throw new Error("Test unavailable");
        const deadline = Date.parse(response.headers.get("X-Test-Deadline") || "");
        const serverNow = Date.parse(response.headers.get("X-Server-Time") || "");
        if (!Number.isFinite(deadline) || !Number.isFinite(serverNow)) throw new Error("Missing test deadline");
        deadlineRef.current = Date.now() + Math.max(0, deadline - serverNow);
        setTimeLeft(Math.max(0, Math.ceil((deadline - serverNow) / 1000)));
        return response.json();
    };

    // ── 1. Load olympiad + check access ──────────────────
    useEffect(() => {
        const token = getToken();
        if (!token) { setNoAccessMsg(t("loginRequired")); setStage("no-access"); return; }

        const safeFetch = (url: string, opts?: RequestInit) =>
            fetch(url, opts)
                .then(r => r.ok ? r.json().catch(() => null) : null)
                .catch(() => null);

        Promise.all([
            safeFetch(`${GO_API_URL}/api/olympiads/${id}?lang=${locale}`),
            safeFetch(`${GO_API_URL}/api/olympiads/${id}/my-application`, {
                headers: { Authorization: `Bearer ${token}` },
            }),
            safeFetch(`${GO_API_URL}/api/olympiads/${id}/my-result`, {
                headers: { Authorization: `Bearer ${token}` },
            }),
        ]).then(([olym, app, existingResult]) => {
            if (!olym) { setNoAccessMsg(t("notFound")); setStage("no-access"); return; }
            setOlympiad(olym);
            setTimeLeft((olym.time_limit || 60) * 60);

            if (existingResult?.completed) {
                setResult(existingResult);
                setStage("already-done");
                return;
            }

            if (olym.status !== "active" || (olym.start_time && Date.now() < new Date(olym.start_time).getTime())) {
                setNoAccessMsg("Олимпиада ещё не началась или уже завершена");
                setStage("no-access");
                return;
            }
            if (olym.start_time) {
                const deadline = new Date(olym.start_time).getTime() + (olym.time_limit || 60) * 60000;
                if (Date.now() > deadline) {
                    setNoAccessMsg(t("timeExpired"));
                    setStage("no-access");
                    return;
                }
            }

            if (!app || app.status !== "approved") {
                setNoAccessMsg(
                    !app ? t("notRegistered") :
                    app.status === "pending" ? t("applicationPending") :
                    t("applicationRejected")
                );
                setStage("no-access");
                return;
            }
            // Если эта олимпиада не требует верификации лица — вообще не трогаем камеру
            // и сразу пускаем в тест (видео прокторинга тоже не записывается)
            if (!olym.require_face_verification || app.test_started_at) {
                fetch(`${GO_API_URL}/api/olympiads/${id}/test-questions`, {
                    headers: { Authorization: `Bearer ${token}` },
                }).then(readQuestions)
                  .then(qs => {
                      setQuestions(qs);
                      setStartedAt(Date.now());
                      setStage("testing");
                  })
                  .catch(() => {
                      setNoAccessMsg(t("errLoadQuestions"));
                      setStage("no-access");
                  });
                return;
            }

            setStage("photo");
        }).catch(() => {
            setNoAccessMsg(t("errLoadData"));
            setStage("no-access");
        });
    }, [id, locale]);

    // ── 2. MediaPipe for face detection during verification ──
    const loadMediaPipe = useCallback(async () => {
        if (landmarkRef.current || mpLoading) return;
        setMpLoading(true);
        try {
            const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
            const vision = await FilesetResolver.forVisionTasks(
                "/mediapipe/wasm"
            );
            landmarkRef.current = await FaceLandmarker.createFromOptions(vision, {
                baseOptions: {
                    modelAssetPath: "/mediapipe/face_landmarker.task",
                    delegate: "GPU",
                },
                runningMode: "VIDEO",
                numFaces: 1,
            });
            setMpReady(true);
        } catch { setCamError(t("errAiModel")); }
        finally { setMpLoading(false); }
    }, [mpLoading]);

    const startCamera = useCallback(async (withAudio = false) => {
        setCamError("");
        const attachToVideo = async (s: MediaStream) => {
            const attachOne = async (video: HTMLVideoElement | null) => {
                if (!video || video.srcObject === s) return;
                video.srcObject = s;
                await new Promise<void>(resolve => {
                    if (video.readyState >= 1) { resolve(); return; }
                    video.onloadedmetadata = () => resolve();
                });
                await video.play().catch(() => {});
            };
            // Attach to both desktop (videoRef) and mobile overlay (mobileVideoRef)
            await Promise.all([
                attachOne(videoRef.current),
                attachOne(mobileVideoRef.current),
            ]);
        };
        const attachStream = async (s: MediaStream) => {
            streamRef.current = s;
            await attachToVideo(s);
        };
        // Reuse existing stream from permission grant (avoids second getUserMedia call on iOS)
        if (streamRef.current) {
            await attachToVideo(streamRef.current);
            return;
        }
        try {
            const s = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: "user", width: { ideal: 640, max: 640 }, height: { ideal: 480, max: 480 } },
                audio: withAudio,
            });
            await attachStream(s);
        } catch (err) {
            if (withAudio) {
                recDebug("audio unavailable, falling back to video-only", { error: String(err) });
                try {
                    const s = await navigator.mediaDevices.getUserMedia({
                        video: { facingMode: "user", width: { ideal: 640, max: 640 }, height: { ideal: 480, max: 480 } },
                    });
                    await attachStream(s);
                } catch { setCamError(t("errNoCamera")); }
            } else {
                setCamError(t("errNoCamera"));
            }
        }
    }, []);

    const stopCamera = useCallback(() => {
        cancelAnimationFrame(rafRef.current);
        const mr = mediaRecorderRef.current;
        if (mr && mr.state !== "inactive") {
            mr.ondataavailable = null;
            mr.onstop = null;
            try { mr.stop(); } catch {}
        }
        mediaRecorderRef.current = null;
        recordedChunksRef.current = [];
        streamRef.current?.getTracks().forEach(t => t.stop());
        streamRef.current = null;
    }, []);

    // Called directly from button tap (user gesture) — iOS requires getUserMedia in user gesture
    const requestPermissions = useCallback(async () => {
        loadFaceApi().catch(() => {}); // старт в фоне, параллельно с запросом доступа к камере
        try {
            // Request camera + mic in one call — keeps stream alive, no second getUserMedia needed
            const s = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: "user", width: { ideal: 640, max: 640 }, height: { ideal: 480, max: 480 } },
                audio: true,
            });
            streamRef.current = s; // store — startCamera() will reuse it without calling getUserMedia again
            setStage(nextStageRef.current);
        } catch {
            // Fallback: camera only (mic might be blocked on some devices)
            try {
                const s = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: "user", width: { ideal: 640, max: 640 }, height: { ideal: 480, max: 480 } },
                });
                streamRef.current = s;
                setStage(nextStageRef.current);
            } catch {
                setCamError(t("errCameraNotGranted"));
                setStage(nextStageRef.current);
            }
        }
    }, []);

    // Stop camera only on component unmount (NOT on stage changes between camera stages)
    // Stopping on cleanup kills the stream before testing stage can reuse it
    useEffect(() => {
        return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Start camera when entering face-check / face-setup / testing stage
    useEffect(() => {
        if (stage === "photo") { startCamera(); } else if (stage === "face-check" || stage === "face-setup") {
            startCamera();
            loadMediaPipe();
        } else if (stage === "testing") {
            if (!olympiad?.require_face_verification) return;
            let cancelled = false;
            const beginRecording = () => {
                if (cancelled || !streamRef.current || mediaRecorderRef.current) {
                    recDebug("cannot start", { stream: !!streamRef.current, alreadyRecording: !!mediaRecorderRef.current });
                    return;
                }
                const chunks: Blob[] = [];
                recordedChunksRef.current = chunks;
                try {
                    // iOS Safari supports mp4, desktop Chrome supports webm
                    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
                        ? "video/webm;codecs=vp8,opus"
                        : MediaRecorder.isTypeSupported("video/webm")
                        ? "video/webm"
                        : MediaRecorder.isTypeSupported("video/mp4")
                        ? "video/mp4"
                        : "";
                    const actualMime = mimeType || "video/webm";
                    recordedMimeRef.current = actualMime;
                    recDebug("starting MediaRecorder", { mimeType: actualMime, tracks: streamRef.current.getTracks().map(t => t.kind) });
                    // Capped bitrate — without it some phones record at their native resolution
                    // regardless of the "ideal" camera constraint, producing 300-800MB files for
                    // a 20-minute test that then fail to upload over mobile data (413 / timeouts).
                    // 250kbps video is plenty for proctoring review, not meant to be HD footage.
                    const mr = new MediaRecorder(streamRef.current, {
                        ...(mimeType ? { mimeType } : {}),
                        videoBitsPerSecond: 250_000,
                        audioBitsPerSecond: 32_000,
                    });
                    mr.ondataavailable = e => {
                        if (e.data.size > 0) chunks.push(e.data);
                    };
                    // iOS Safari may not support timeslice — try with it, fall back to no-timeslice
                    try {
                        mr.start(10000);
                    } catch {
                        mr.start(); // no timeslice — all data delivered on stop
                    }
                    mediaRecorderRef.current = mr;
                    recDebug("recording started", { state: mr.state });
                } catch (e) { recDebug("MediaRecorder failed", { error: String(e) }); setCamError("Не удалось начать видеозапись. Проверьте разрешение камеры."); }
            };
            // Поток с камеры уже есть с этапа проверки лица — начинаем запись сразу,
            // синхронно, не дожидаясь асинхронного переподключения к <video>. Раньше
            // запись стартовала только внутри startCamera(false).then(...), и на коротких
            // тестах можно было успеть отправить ответы раньше, чем запись вообще начнётся —
            // видео получалось пустым.
            if (streamRef.current) {
                beginRecording();
                startCamera(false); // переподключаем поток к video-элементу теста, не блокируя запись
            } else {
                startCamera(false).then(beginRecording);
            }
            return () => { cancelled = true; };
        } else if (stage !== "permission") {
            // Final stages (submitted, blocked, no-access) — stop camera
            stopCamera();
        }
        // No cleanup return here — would kill stream when transitioning face-check → testing
    }, [stage, startCamera, stopCamera, loadMediaPipe, olympiad?.require_face_verification]);

    // RAF loop — face detection for auto-capture
    useEffect(() => {
        if ((stage !== "face-check" && stage !== "face-setup") || !mpReady || verifying || capturing || camError || blockedRef.current) return;
        let active = true;
        let lastTs = -1;

        const loop = (ts: number) => {
            if (!active) return;
            const video = videoRef.current;
            const lm = landmarkRef.current;
            if (video && lm && video.readyState >= 3 && !video.paused && ts !== lastTs) {
                lastTs = ts;
                try {
                    const res = lm.detectForVideo(video, ts);
                    if (res.faceLandmarks && res.faceLandmarks.length > 0) {
                        const pts = res.faceLandmarks[0];
                        const left = pts[33], right = pts[263], nose = pts[4];
                        const midX = (left.x + right.x) / 2;
                        const eyeW = Math.abs(right.x - left.x);
                        const yaw  = eyeW > 0.01 ? (nose.x - midX) / eyeW : 0;
                        const frontOk = yaw >= -0.12 && yaw <= 0.12;

                        if (frontOk && !cdRunRef.current) {
                            stableRef.current++;
                            if (stableRef.current >= 30) {
                                stableRef.current = 0;
                                cdRunRef.current = true;
                                setCapturing(true);
                                setCountdown(3);
                            }
                        } else if (!frontOk) {
                            stableRef.current = 0;
                        }
                    } else {
                        stableRef.current = 0;
                    }
                } catch { /* not ready */ }
            }
            rafRef.current = requestAnimationFrame(loop);
        };
        rafRef.current = requestAnimationFrame(loop);
        return () => { active = false; cancelAnimationFrame(rafRef.current); };
    }, [stage, mpReady, verifying, capturing, camError]);

    // Countdown → capture → verify
    useEffect(() => {
        if (countdown <= 0) return;
        if (countdown === 1) {
            const t = setTimeout(() => captureAndVerify(), 600);
            return () => clearTimeout(t);
        }
        const t = setTimeout(() => setCountdown(c => c - 1), 1000);
        return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [countdown]);

    const captureAndVerify = async () => {
        const video = videoRef.current;
        if (!video) return;
        const isSetup = stage === "face-setup";

        setCountdown(0);
        setCapturing(false);
        cdRunRef.current = false;
        stableRef.current = 0;
        setVerifying(true);
        setFaceMsg(isSetup ? t("savingFace") : t("checkingFace"));
        setFaceMsgType("info");

        try {
            // Extract descriptor directly from video (avoids JPEG compression artifacts)
            const faceapi = await loadFaceApi();
            // Detect from live video element — no JPEG compression, best quality
            const det = await faceapi.detectSingleFace(video, new faceapi.TinyFaceDetectorOptions()).withFaceLandmarks().withFaceDescriptor();

            if (!det) {
                if (isSetup) {
                    setFaceMsg(t("faceNotDetected"));
                    setFaceMsgType("error");
                    return;
                }
                attemptsRef.current += 1;
                const a = attemptsRef.current;
                setAttempts(a);
                setFaceMsg(t("faceNotDetectedAttempt", { attempt: a, max: MAX_ATTEMPTS }));
                setFaceMsgType("error");
                if (a >= MAX_ATTEMPTS) { blockedRef.current = true; setStage("blocked"); }
                return;
            }

            const descriptor = Array.from(det.descriptor);

            if (isSetup) {
                const res = await fetch(`${GO_API_URL}/api/olympiads/${id}/update-face`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
                    body: JSON.stringify({ descriptor }),
                });
                if (res.status === 403) {
                    const data = await res.json().catch(() => null);
                    setNoAccessMsg(data?.error || t("timeExpired"));
                    setStage("no-access");
                } else if (res.ok) {
                    setFaceMsg(t("faceSaved"));
                    setFaceMsgType("ok");
                    setTimeout(() => setStage("face-check"), 1000);
                } else {
                    setFaceMsg(t("errSaving"));
                    setFaceMsgType("error");
                }
                return;
            }

            // Compare with backend
            const res = await fetch(`${GO_API_URL}/api/olympiads/${id}/verify-face`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
                body: JSON.stringify({ descriptor }),
            });
            const data = await res.json();

            if (res.status === 403) {
                blockedRef.current = true;
                setNoAccessMsg(data.error || t("timeExpired"));
                setStage("no-access");
                return;
            }

            if (res.ok && data.match) {
                setFaceMsg(t("verified"));
                setFaceMsgType("ok");
                // Load questions then go to testing
                const qRes = await fetch(`${GO_API_URL}/api/olympiads/${id}/test-questions`, {
                    headers: { Authorization: `Bearer ${getToken()}` },
                });
                if (qRes.ok) {
                    const qs = await readQuestions(qRes);
                    setQuestions(qs);
                    setStartedAt(Date.now());
                    setTimeout(() => setStage("testing"), 1000);
                }
            } else {
                attemptsRef.current += 1;
                const a = attemptsRef.current;
                setAttempts(a);
                if (!res.ok) {
                    setFaceMsg(data.error || t("errVerifying"));
                } else {
                    const diff = data.score != null ? t("faceDiff", { score: data.score.toFixed(3) }) : "";
                    setFaceMsg(t("faceMismatch", { diff, attempt: a, max: MAX_ATTEMPTS }));
                }
                setFaceMsgType("error");
                if (a >= MAX_ATTEMPTS) {
                    blockedRef.current = true; // immediately stop RAF from triggering more attempts
                    fetch(`${GO_API_URL}/api/olympiads/${id}/report-face-fail`, {
                        method: "POST",
                        headers: { Authorization: `Bearer ${getToken()}` },
                    }).catch(() => {});
                    setTimeout(() => setStage("blocked"), 1200);
                }
            }
        } catch (e) {
            console.error(e);
            setFaceMsg(t("errVerifyGeneric"));
            setFaceMsgType("error");
            if (!isSetup) {
                attemptsRef.current += 1;
                setAttempts(attemptsRef.current);
            }
        } finally {
            setVerifying(false);
        }
    };

    // ── Timer ──────────────────────────────────────────────
    useEffect(() => {
        if (stage !== "testing") return;
        const tick = () => {
            const remaining = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
            setTimeLeft(remaining);
            if (remaining === 0) submitRef.current(true);
        };
        const iv = setInterval(tick, 1000);
        tick();
        return () => clearInterval(iv);
    }, [stage]);

    useEffect(() => {
        if (!videoUploading) return;
        const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
        window.addEventListener("beforeunload", handler);
        return () => window.removeEventListener("beforeunload", handler);
    }, [videoUploading]);

    const stopRecordingAndGetBlob = (): Promise<Blob | null> => new Promise(resolve => {
        const mr = mediaRecorderRef.current;
        const mime = recordedMimeRef.current || "video/webm";
        if (!mr || mr.state === "inactive") {
            const chunks = recordedChunksRef.current;
            resolve(chunks.length > 0 ? new Blob(chunks, { type: mime }) : null);
            return;
        }
        const allChunks = [...recordedChunksRef.current];
        mr.ondataavailable = e => { if (e.data.size > 0) allChunks.push(e.data); };
        mr.onstop = () => resolve(allChunks.length > 0 ? new Blob(allChunks, { type: mime }) : null);
        mr.stop();
        mediaRecorderRef.current = null;
    });

    const handleSubmit = async (auto = false) => {
        if (submitting) return;
        if (!auto && stage !== "testing") return;
        setSubmitting(true);
        const timeTaken = Math.round((Date.now() - startedAt) / 1000);
        const strAnswers: Record<string, string> = {};
        Object.entries(answers).forEach(([k, v]) => { strAnswers[k] = v; });

        const videoBlob = await stopRecordingAndGetBlob();

        try {
            const res = await fetch(`${GO_API_URL}/api/olympiads/${id}/submit-test`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
                body: JSON.stringify({ answers: strAnswers, time_taken: timeTaken }),
            });
            const data = await res.json();
            if (res.ok) {
                setResult(data);
                setStage(data.has_open_questions ? "pending-review" : "submitted");
                if (videoBlob && videoBlob.size > 0 && data.result_id) {
                    const ext = videoBlob.type.includes("mp4") ? "mp4" : "webm";
                    recDebug("uploading video blob", { bytes: videoBlob.size, type: videoBlob.type, ext, result_id: data.result_id });
                    // Use dedicated streaming API route to avoid Next.js proxy body size limit.
                    // Awaited (with a retry) + beforeunload warning so the tab isn't closed
                    // mid-upload — a fire-and-forget fetch was getting killed by mobile
                    // browsers when the user left the page right after submitting.
                    setVideoUploading(true);
                    const doUpload = () => fetch(`/api/upload-video/${data.result_id}`, {
                        method: "POST",
                        headers: {
                            Authorization: `Bearer ${getToken()}`,
                            "Content-Type": videoBlob.type || "video/mp4",
                            "X-Filename": `recording.${ext}`,
                        },
                        body: videoBlob,
                    });
                    try {
                        const uploadRes = await doUpload();
                        recDebug("upload status", { status: uploadRes.status });
                        if (!uploadRes.ok) {
                            const retryRes = await doUpload();
                            recDebug("upload retry status", { status: retryRes.status });
                        }
                    } catch (e) {
                        recDebug("upload error", { error: String(e) });
                        try {
                            const retryRes = await doUpload();
                            recDebug("upload retry status", { status: retryRes.status });
                        } catch (e2) {
                            recDebug("upload retry error", { error: String(e2) });
                        }
                    } finally {
                        setVideoUploading(false);
                    }
                } else {
                    recDebug("no video blob or result_id", {
                        hasBlob: !!videoBlob, blobSize: videoBlob?.size ?? 0, result_id: data.result_id,
                        hadRecorder: !!mediaRecorderRef.current, chunksRecorded: recordedChunksRef.current.length,
                    });
                }
            }
        } finally { setSubmitting(false); }
    };
    submitRef.current = handleSubmit;

    const fmtTime = (s: number) => {
        const m = Math.floor(s / 60), sec = s % 60;
        return `${m.toString().padStart(2,"0")}:${sec.toString().padStart(2,"0")}`;
    };

    const answeredCount = Object.keys(answers).length;
    const progressPct   = questions.length ? Math.round(answeredCount / questions.length * 100) : 0;

    // ── Renders ────────────────────────────────────────────
    if (stage === "loading") return (
        <div className="min-h-screen flex items-center justify-center" style={{ background:"linear-gradient(145deg,#f0f4ff,#faf5ff)" }}>
            <div className="text-center">
                <div className="animate-spin w-10 h-10 border-2 border-violet-400 border-t-transparent rounded-full mx-auto mb-3" />
                <p className="text-slate-500 font-bold">{t("loading")}</p>
            </div>
        </div>
    );

    if (stage === "no-access") return (
        <div className="min-h-screen flex items-center justify-center" style={{ background:"linear-gradient(145deg,#f0f4ff,#faf5ff)" }}>
            <div className="bg-white rounded-3xl p-10 shadow-xl text-center max-w-md w-full mx-4">
                <div className="text-6xl mb-4">🔒</div>
                <h2 className="text-2xl font-black text-slate-800 mb-3">{t("noAccess")}</h2>
                <p className="text-slate-500 font-medium mb-6">{noAccessMsg}</p>
                <Link href={`/olympiads/${id}`} className="inline-block px-6 py-3 rounded-2xl text-white font-bold" style={{ background:"linear-gradient(135deg,#7c3aed,#0ea5e9)" }}>
                    {t("backToOlympiad")}
                </Link>
            </div>
        </div>
    );

    if (stage === "already-done") return (
        <div className="min-h-screen flex items-center justify-center" style={{ background:"linear-gradient(145deg,#f0f4ff,#faf5ff)" }}>
            <div className="bg-white rounded-3xl p-10 shadow-xl text-center max-w-md w-full mx-4">
                <div className="text-6xl mb-4">✅</div>
                <h2 className="text-2xl font-black text-slate-800 mb-2">{t("alreadyDone")}</h2>
                <p className="text-slate-500 mb-6">{t("alreadyDoneText")}</p>
                <Link href={`/olympiads/${id}`} className="inline-block px-6 py-3 rounded-2xl text-white font-bold" style={{ background:"linear-gradient(135deg,#7c3aed,#0ea5e9)" }}>
                    {t("back")}
                </Link>
            </div>
        </div>
    );

    if (stage === "blocked") return (
        <div className="min-h-screen flex items-center justify-center" style={{ background:"linear-gradient(145deg,#fff0f0,#faf0ff)" }}>
            <div className="bg-white rounded-3xl p-10 shadow-xl text-center max-w-md w-full mx-4">
                <div className="text-6xl mb-4">🚫</div>
                <h2 className="text-2xl font-black text-red-700 mb-3">{t("blocked")}</h2>
                <p className="text-slate-500 font-medium mb-2">{t("blockedText", { max: MAX_ATTEMPTS })}</p>
                <p className="text-sm text-slate-400 mb-6">{t("contactAdmin")}</p>
                <Link href={`/olympiads/${id}`} className="inline-block px-6 py-3 rounded-2xl text-white font-bold bg-red-500 hover:bg-red-600 transition-colors">
                    {t("back")}
                </Link>
            </div>
        </div>
    );

    if (stage === "submitted" && result) return (
        <div className="min-h-screen flex items-center justify-center pb-10 pt-20" style={{ background:"linear-gradient(145deg,#f0f4ff,#faf5ff)" }}>
            {videoUploading && <VideoUploadingOverlay />}
            <div className="bg-white rounded-3xl shadow-xl max-w-md w-full mx-4 overflow-hidden">
                {/* Result header */}
                <div className="p-8 text-white text-center" style={{ background:"linear-gradient(135deg,#7c3aed,#0ea5e9)" }}>
                    <div className="text-5xl mb-3">
                        {result.percentage >= 80 ? "🏆" : result.percentage >= 60 ? "🎉" : result.percentage >= 40 ? "📚" : "💪"}
                    </div>
                    <h2 className="text-2xl font-black mb-1">{t("testFinished")}</h2>
                    <p className="text-white/80 text-sm">{olympiad?.title}</p>
                </div>
                <div className="p-8 space-y-5">
                    {/* Score ring */}
                    <div className="flex items-center justify-center">
                        <div className="relative w-32 h-32">
                            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                                <circle cx="60" cy="60" r="50" fill="none" stroke="#f1f5f9" strokeWidth="10" />
                                <circle cx="60" cy="60" r="50" fill="none"
                                    stroke={result.percentage >= 80 ? "#22c55e" : result.percentage >= 60 ? "#a855f7" : result.percentage >= 40 ? "#f59e0b" : "#ef4444"}
                                    strokeWidth="10"
                                    strokeDasharray={`${2 * Math.PI * 50}`}
                                    strokeDashoffset={`${2 * Math.PI * 50 * (1 - result.percentage / 100)}`}
                                    strokeLinecap="round"
                                />
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span className="text-2xl font-black text-slate-800">{Math.round(result.percentage)}%</span>
                                <span className="text-xs text-slate-400 font-bold">{t("scoreLabel")}</span>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        {[
                            { label: t("correctAnswers"),  value: `${result.score} / ${result.max_score}`, icon: "✓" },
                            { label: t("percent"),    value: `${Math.round(result.percentage)}%`,      icon: "%" },
                        ].map(({ label, value, icon }) => (
                            <div key={label} className="bg-slate-50 rounded-2xl p-4 text-center">
                                <div className="text-2xl font-black text-violet-600 mb-0.5">{icon}</div>
                                <div className="text-lg font-black text-slate-800">{value}</div>
                                <div className="text-xs text-slate-400 font-semibold">{label}</div>
                            </div>
                        ))}
                    </div>

                    <div className={`p-4 rounded-2xl text-center ${result.percentage >= 60 ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}`}>
                        <p className="font-black text-sm">
                            {result.percentage >= 80 ? t("result80") :
                             result.percentage >= 60 ? t("result60") :
                             result.percentage >= 40 ? t("result40") :
                             t("resultLow")}
                        </p>
                    </div>

                    <a href={videoUploading ? undefined : `/olympiads/${id}`}
                       onClick={e => { if (videoUploading) e.preventDefault(); }}
                       aria-disabled={videoUploading}
                       className={`block w-full py-4 rounded-2xl font-black text-white text-center ${videoUploading ? "opacity-50 cursor-not-allowed" : ""}`}
                       style={{ background:"linear-gradient(135deg,#7c3aed,#0ea5e9)" }}>
                        {videoUploading ? t("pleaseWait") : t("finish")}
                    </a>
                </div>
            </div>
        </div>
    );

    if (stage === "pending-review") return (
        <div className="min-h-screen flex items-center justify-center pb-10 pt-20" style={{ background:"linear-gradient(145deg,#f0f4ff,#faf5ff)" }}>
            {videoUploading && <VideoUploadingOverlay />}
            <div className="bg-white rounded-3xl shadow-xl max-w-md w-full mx-4 overflow-hidden">
                <div className="p-8 text-white text-center" style={{ background:"linear-gradient(135deg,#f59e0b,#f97316)" }}>
                    <div className="text-5xl mb-3">⏳</div>
                    <h2 className="text-2xl font-black mb-1">{t("testSent")}</h2>
                    <p className="text-white/80 text-sm">{olympiad?.title}</p>
                </div>
                <div className="p-8 space-y-5">
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-center space-y-2">
                        <p className="text-3xl">📝</p>
                        <p className="font-black text-amber-800 text-base">{t("awaitingGrading")}</p>
                        <p className="text-sm text-amber-600 leading-relaxed">
                            {t("awaitingGradingText")}
                        </p>
                    </div>
                    <div className="bg-slate-50 rounded-2xl p-4 text-center">
                        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1">{t("autoScore")}</p>
                        <p className="text-2xl font-black text-slate-700">{result?.score} <span className="text-base text-slate-400">/ {result?.max_score}</span></p>
                        <p className="text-xs text-slate-400 mt-1">{t("autoScoreNote")}</p>
                    </div>
                    <a href={videoUploading ? undefined : `/olympiads/${id}`}
                       onClick={e => { if (videoUploading) e.preventDefault(); }}
                       aria-disabled={videoUploading}
                       className={`block w-full py-4 rounded-2xl font-black text-white text-center ${videoUploading ? "opacity-50 cursor-not-allowed" : ""}`}
                       style={{ background:"linear-gradient(135deg,#7c3aed,#0ea5e9)" }}>
                        {videoUploading ? t("pleaseWait") : t("finish")}
                    </a>
                </div>
            </div>
        </div>
    );

    // ── Permission prompt ─────────────────────────────────
    if (stage === "photo") return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow">
            <h1 className="text-xl font-bold">Снимок перед началом олимпиады</h1>
            <p className="my-3 text-gray-600">Посмотрите в камеру. Снимок и видеозапись прохождения будут доступны администратору. Автоматического распознавания лица нет.</p>
            <video ref={videoRef} autoPlay playsInline muted className="w-full rounded-xl" />
            {(camError || faceMsg) && <p role="alert" className="my-3 text-red-600">{camError || faceMsg}</p>}
            <button disabled={verifying} className="mt-4 rounded-xl bg-blue-600 px-5 py-3 text-white disabled:opacity-50" onClick={async () => {
              if (verifying) return;
              const video = videoRef.current;
              if (!video?.videoWidth) { await startCamera(); return; }
              setVerifying(true); setFaceMsg("");
              try {
                const canvas = document.createElement("canvas");
                canvas.width = 640; canvas.height = Math.round(video.videoHeight / video.videoWidth * 640);
                canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
                const response = await fetch(`${GO_API_URL}/api/olympiads/${id}/start-photo`, {
                  method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
                  body: JSON.stringify({ photo: canvas.toDataURL("image/jpeg", 0.8) }),
                });
                if (!response.ok) { const data = await response.json(); throw new Error(data.error || "Не удалось сохранить снимок"); }
                const qs = await readQuestions(await fetch(`${GO_API_URL}/api/olympiads/${id}/test-questions`, { headers: { Authorization: `Bearer ${getToken()}` } }));
                setQuestions(qs); setStartedAt(Date.now()); setStage("testing");
              } catch (err) { setFaceMsg(err instanceof Error ? err.message : "Ошибка отправки снимка"); }
              finally { setVerifying(false); }
            }}>{verifying ? "Сохранение…" : "Сделать снимок и начать тест"}</button>
          </div>
        </div>
    );

    if (stage === "permission") return (
        <div className="min-h-screen flex items-center justify-center pb-10 pt-20 px-4" style={{ background:"linear-gradient(145deg,#f0f4ff,#faf5ff)" }}>
            <div className="bg-white rounded-3xl shadow-xl max-w-sm w-full overflow-hidden">
                <div className="p-6 text-white text-center" style={{ background:"linear-gradient(135deg,#7c3aed,#0ea5e9)" }}>
                    <div className="text-5xl mb-3">📷</div>
                    <h2 className="text-xl font-black mb-1">{t("permissionNeeded")}</h2>
                    <p className="text-white/80 text-sm">{olympiad?.title}</p>
                </div>
                <div className="p-6 space-y-4">
                    <p className="text-sm text-slate-600 text-center leading-relaxed">
                        {t.rich("permissionText", { b: (chunks) => <strong>{chunks}</strong> })}
                    </p>
                    <div className="space-y-2.5">
                        {[
                            { icon:"📷", title:t("permCameraTitle"), desc:t("permCameraDesc") },
                            { icon:"🎙️", title:t("permMicTitle"), desc:t("permMicDesc") },
                            { icon:"🛡️", title:t("permSecurityTitle"), desc:t("permSecurityDesc") },
                        ].map(({ icon, title, desc }) => (
                            <div key={title} className="flex items-start gap-3 bg-slate-50 rounded-2xl p-3.5">
                                <span className="text-2xl flex-shrink-0">{icon}</span>
                                <div>
                                    <p className="text-sm font-black text-slate-700">{title}</p>
                                    <p className="text-xs text-slate-400 mt-0.5 leading-snug">{desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3">
                        <p className="text-xs text-amber-700 font-semibold text-center">
                            {t.rich("browserWillAsk", { b: (chunks) => <strong>{chunks}</strong> })}
                        </p>
                    </div>
                    <button
                        onClick={requestPermissions}
                        className="w-full py-4 rounded-2xl font-black text-white text-base transition-transform active:scale-[0.98]"
                        style={{ background:"linear-gradient(135deg,#7c3aed,#0ea5e9)", boxShadow:"0 10px 30px rgba(124,58,237,0.3)" }}
                    >
                        {t("allowAndContinue")}
                    </button>
                    <Link href={`/olympiads/${id}`}
                        className="block text-center text-xs text-slate-400 hover:text-slate-600 font-semibold py-1">
                        {t("back")}
                    </Link>
                </div>
            </div>
        </div>
    );

    // ── Face setup stage (no stored descriptor yet) ───────
    if (stage === "face-setup") return (
        <div className="min-h-screen flex items-center justify-center pb-10 pt-20" style={{ background:"linear-gradient(145deg,#f0f4ff,#faf5ff)" }}>
            <div className="bg-white rounded-3xl shadow-xl max-w-sm w-full mx-4 overflow-hidden">
                <div className="p-5 border-b border-slate-100">
                    <h2 className="text-lg font-black text-slate-800 mb-1">{t("saveFace")}</h2>
                    <p className="text-xs text-slate-500">{olympiad?.title}</p>
                </div>

                <div className="p-5 space-y-4">
                    <div className="bg-violet-50 border border-violet-200 rounded-xl p-3">
                        <p className="text-xs font-bold text-violet-700">
                            {t("saveFaceInfo")}
                        </p>
                    </div>

                    {camError ? (
                        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center">
                            <p className="text-4xl mb-3">📷</p>
                            <p className="text-sm font-bold text-red-600 mb-4">{camError}</p>
                            <button onClick={() => { startCamera(); loadMediaPipe(); }}
                                className="px-5 py-2 bg-red-500 text-white rounded-xl font-bold text-sm">
                                {t("tryAgain")}
                            </button>
                        </div>
                    ) : (
                        <div className="relative rounded-2xl overflow-hidden bg-slate-900" style={{ aspectRatio:"4/3" }}>
                            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
                            <canvas ref={canvasRef} className="hidden" />

                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <div className="rounded-full transition-all duration-300"
                                    style={{
                                        width:"58%", height:"80%",
                                        border:`3px solid ${verifying ? "#a855f7" : capturing ? "#22c55e" : "#94a3b8"}`,
                                        boxShadow: capturing
                                            ? "0 0 0 2000px rgba(0,0,0,0.35), 0 0 24px 6px rgba(34,197,94,0.5)"
                                            : verifying
                                            ? "0 0 0 2000px rgba(0,0,0,0.5)"
                                            : "0 0 0 2000px rgba(0,0,0,0.45)",
                                    }} />
                            </div>

                            {countdown > 0 && (
                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                    <span className="font-black text-white drop-shadow-2xl" style={{ fontSize:"5rem", lineHeight:1 }}>{countdown}</span>
                                </div>
                            )}

                            {verifying && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 pointer-events-none">
                                    <div className="animate-spin w-10 h-10 border-2 border-violet-400 border-t-transparent rounded-full mb-3" />
                                    <p className="text-white text-sm font-bold">{t("saving")}</p>
                                </div>
                            )}

                            <div className="absolute top-3 left-0 right-0 flex justify-center pointer-events-none">
                                <div className="bg-black/50 backdrop-blur-sm text-white text-xs font-bold px-4 py-2 rounded-full">
                                    {verifying ? t("pleaseWait") : capturing ? t("holdFace") : t("lookAtCamera")}
                                </div>
                            </div>
                        </div>
                    )}

                    {mpLoading && (
                        <div className="bg-violet-50 border border-violet-200 rounded-xl p-3 flex items-center gap-3">
                            <div className="animate-spin w-4 h-4 border-2 border-violet-400 border-t-transparent rounded-full flex-shrink-0" />
                            <p className="text-xs font-bold text-violet-600">{t("loadingAiModel")}</p>
                        </div>
                    )}

                    {faceMsg && (
                        <div className={`rounded-xl p-3 text-sm font-bold ${
                            faceMsgType === "ok"    ? "bg-green-50 border border-green-200 text-green-700" :
                            faceMsgType === "error" ? "bg-red-50 border border-red-200 text-red-600" :
                                                      "bg-violet-50 border border-violet-200 text-violet-700"
                        }`}>
                            {faceMsgType === "ok" ? "✓ " : faceMsgType === "error" ? "✕ " : "ℹ "}{faceMsg}
                        </div>
                    )}

                    {!verifying && !capturing && mpReady && !camError && (
                        <button
                            onClick={() => { stableRef.current = 0; cdRunRef.current = true; setCapturing(true); setCountdown(3); }}
                            className="w-full py-3 rounded-2xl font-black text-white text-sm"
                            style={{ background:"linear-gradient(135deg,#7c3aed,#0ea5e9)" }}>
                            {t("captureManually")}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );

    // ── Face check stage ──────────────────────────────────
    if (stage === "face-check") return (
        <div className="min-h-screen flex items-center justify-center pb-10 pt-20" style={{ background:"linear-gradient(145deg,#f0f4ff,#faf5ff)" }}>
            <div className="bg-white rounded-3xl shadow-xl max-w-sm w-full mx-4 overflow-hidden">
                {/* Header */}
                <div className="p-5 border-b border-slate-100">
                    <div className="flex items-center justify-between mb-1">
                        <h2 className="text-lg font-black text-slate-800">{t("faceVerification")}</h2>
                        <span className="text-xs font-bold text-slate-400">{t("attemptsLeft", { count: MAX_ATTEMPTS - attempts })}</span>
                    </div>
                    <p className="text-xs text-slate-500">{olympiad?.title}</p>
                    {/* Attempt dots */}
                    <div className="flex gap-1.5 mt-3">
                        {Array.from({ length: MAX_ATTEMPTS }, (_, i) => (
                            <div key={i} className={`flex-1 h-1.5 rounded-full transition-all ${i < attempts ? "bg-red-400" : i === attempts ? "bg-violet-400 animate-pulse" : "bg-slate-200"}`} />
                        ))}
                    </div>
                </div>

                <div className="p-5 space-y-4">
                    {/* Camera */}
                    {camError ? (
                        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center">
                            <p className="text-4xl mb-3">📷</p>
                            <p className="text-sm font-bold text-red-600 mb-4">{camError}</p>
                            <button onClick={() => { startCamera(); loadMediaPipe(); }}
                                className="px-5 py-2 bg-red-500 text-white rounded-xl font-bold text-sm">
                                {t("tryAgain")}
                            </button>
                        </div>
                    ) : (
                        <div className="relative rounded-2xl overflow-hidden bg-slate-900" style={{ aspectRatio:"4/3" }}>
                            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
                            <canvas ref={canvasRef} className="hidden" />

                            {/* Oval */}
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <div className="rounded-full transition-all duration-300"
                                    style={{
                                        width:"58%", height:"80%",
                                        border:`3px solid ${verifying ? "#a855f7" : capturing ? "#22c55e" : "#94a3b8"}`,
                                        boxShadow: capturing
                                            ? "0 0 0 2000px rgba(0,0,0,0.35), 0 0 24px 6px rgba(34,197,94,0.5)"
                                            : verifying
                                            ? "0 0 0 2000px rgba(0,0,0,0.5)"
                                            : "0 0 0 2000px rgba(0,0,0,0.45)",
                                    }} />
                            </div>

                            {/* Countdown */}
                            {countdown > 0 && (
                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                    <span className="font-black text-white drop-shadow-2xl" style={{ fontSize:"5rem", lineHeight:1 }}>{countdown}</span>
                                </div>
                            )}

                            {/* Verifying spinner */}
                            {verifying && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 pointer-events-none">
                                    <div className="animate-spin w-10 h-10 border-2 border-violet-400 border-t-transparent rounded-full mb-3" />
                                    <p className="text-white text-sm font-bold">{t("checking")}</p>
                                </div>
                            )}

                            {/* Instruction */}
                            <div className="absolute top-3 left-0 right-0 flex justify-center pointer-events-none">
                                <div className="bg-black/50 backdrop-blur-sm text-white text-xs font-bold px-4 py-2 rounded-full">
                                    {verifying ? t("pleaseWait") : capturing ? t("holdFace") : t("lookAtCamera")}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Loading MediaPipe */}
                    {mpLoading && (
                        <div className="bg-violet-50 border border-violet-200 rounded-xl p-3 flex items-center gap-3">
                            <div className="animate-spin w-4 h-4 border-2 border-violet-400 border-t-transparent rounded-full flex-shrink-0" />
                            <p className="text-xs font-bold text-violet-600">{t("loadingAiModel")}</p>
                        </div>
                    )}

                    {/* Status message */}
                    {faceMsg && (
                        <div className={`rounded-xl p-3 text-sm font-bold ${
                            faceMsgType === "ok"    ? "bg-green-50 border border-green-200 text-green-700" :
                            faceMsgType === "error" ? "bg-red-50 border border-red-200 text-red-600" :
                                                      "bg-violet-50 border border-violet-200 text-violet-700"
                        }`}>
                            {faceMsgType === "ok" ? "✓ " : faceMsgType === "error" ? "✕ " : "ℹ "}{faceMsg}
                        </div>
                    )}

                    {/* Manual capture */}
                    {!verifying && !capturing && mpReady && !camError && (
                        <button
                            onClick={() => { stableRef.current = 0; cdRunRef.current = true; setCapturing(true); setCountdown(3); }}
                            className="w-full py-3 rounded-2xl font-black text-white text-sm"
                            style={{ background:"linear-gradient(135deg,#7c3aed,#0ea5e9)" }}>
                            {t("captureManually")}
                        </button>
                    )}

                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                        <p className="text-xs font-bold text-amber-700">
                            {t("samePersonWarning")}
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );

    // ── Testing stage ─────────────────────────────────────
    if (stage === "testing") {
        const q = questions[currentIdx];
        if (!q) return null;
        let opts: string[] = [];
        try { opts = JSON.parse(q.options || "[]"); } catch { opts = []; }
        const isFlagged   = flagged.has(q.id);
        const isAnswered  = answers[q.id] !== undefined;
        const urgent      = timeLeft < 300;
        const answeredCnt = Object.keys(answers).length;
        const LETTERS     = t("letters").split(",");

        const toggleFlag = () => setFlagged(f => {
            const n = new Set(f);
            n.has(q.id) ? n.delete(q.id) : n.add(q.id);
            return n;
        });

        const NavButton = ({ i }: { i: number }) => {
            const qn = questions[i];
            const ans = answers[qn.id] !== undefined;
            const cur = i === currentIdx;
            const flg = flagged.has(qn.id);
            return (
                <button
                    onClick={() => setCurrentIdx(i)}
                    className={`w-full aspect-square rounded-lg text-xs font-black transition-all ${
                        cur ? "bg-indigo-600 text-white shadow" :
                        flg ? "bg-amber-100 text-amber-700 border border-amber-300" :
                        ans ? "bg-indigo-100 text-indigo-700" :
                             "bg-gray-100 text-gray-500 hover:bg-gray-200"
                    }`}
                >{i + 1}</button>
            );
        };

        return (
            <div className="h-screen flex flex-col overflow-hidden bg-gray-50">

                {/* ── DESKTOP HEADER ── */}
                <header className="hidden lg:flex items-center gap-4 bg-white border-b border-gray-200 px-6 py-3 shadow-sm flex-shrink-0">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-black text-sm flex-shrink-0">
                            {olympiad?.title?.[0]?.toUpperCase()}
                        </div>
                        <div className="min-w-0">
                            <p className="font-black text-gray-800 text-sm truncate">{olympiad?.title}</p>
                            <p className="text-xs text-gray-400">{t("questionsCount", { count: questions.length })}</p>
                        </div>
                    </div>
                    <div className={`flex items-center gap-2 px-4 py-2 rounded-xl font-black text-sm flex-shrink-0 ${urgent ? "bg-red-100 text-red-600 animate-pulse" : "bg-gray-100 text-gray-700"}`}>
                        ⏱ {fmtTime(timeLeft)}
                    </div>
                </header>

                {/* ── MOBILE HEADER ── */}
                <header className="lg:hidden flex-shrink-0 bg-white border-b border-gray-200 shadow-sm">
                    <div className="flex items-center gap-3 px-4 py-3">
                        <div className="font-black text-gray-800 text-sm whitespace-nowrap">
                            {t("questionOf", { current: currentIdx + 1, total: questions.length })}
                        </div>
                        <p className="flex-1 text-xs text-gray-400 font-semibold truncate">{olympiad?.title}</p>
                        <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-xs flex-shrink-0 ${urgent ? "bg-red-100 text-red-600 animate-pulse" : "bg-gray-100 text-gray-700"}`}>
                            ⏱ {fmtTime(timeLeft)}
                        </div>
                    </div>
                    {/* Mobile horizontal navigator */}
                    <div className="flex items-center gap-1.5 px-4 pb-2.5 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
                        {questions.map((_, i) => {
                            const qn = questions[i];
                            const ans = answers[qn.id] !== undefined;
                            const cur = i === currentIdx;
                            const flg = flagged.has(qn.id);
                            return (
                                <button key={i} onClick={() => setCurrentIdx(i)}
                                    className={`w-8 h-8 rounded-lg text-xs font-black flex-shrink-0 transition-all ${
                                        cur ? "bg-indigo-600 text-white" :
                                        flg ? "bg-amber-100 text-amber-700 border border-amber-300" :
                                        ans ? "bg-indigo-100 text-indigo-700" :
                                             "bg-gray-100 text-gray-500"
                                    }`}
                                >{i + 1}</button>
                            );
                        })}
                    </div>
                </header>

                {/* ── MAIN ── */}
                <div className="flex flex-1 overflow-hidden">

                    {/* Question area */}
                    <div className="flex-1 overflow-y-auto">
                        <div className="max-w-2xl mx-auto px-4 lg:px-8 py-5 lg:py-8">

                            {/* Question card */}
                            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden relative">
                                {/* Mobile camera overlay */}
                                <div className="lg:hidden absolute top-3 right-3 z-10 w-20 h-14 rounded-xl overflow-hidden bg-black shadow-lg border-2 border-white">
                                    <video ref={mobileVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                                    <div className="absolute top-1 right-1 flex items-center gap-0.5 bg-black/70 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full">
                                        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                                        REC
                                    </div>
                                </div>

                                {/* Card header */}
                                <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm font-black text-gray-800">
                                            {t("question", { current: currentIdx + 1 })}
                                        </span>
                                        <span className="text-sm text-gray-400">/ {questions.length}</span>
                                        <span className="text-xs text-gray-400 ml-1">{t("pointsShort", { points: q.points })}</span>
                                    </div>
                                    <button onClick={toggleFlag}
                                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                            isFlagged ? "bg-amber-100 text-amber-600" : "bg-gray-100 text-gray-500 hover:bg-amber-50 hover:text-amber-500"
                                        }`}
                                    >
                                        🚩 {isFlagged ? t("flagged") : t("flag")}
                                    </button>
                                </div>

                                <div className="px-5 py-5">
                                    <p className="text-base font-semibold text-gray-800 leading-relaxed mb-4">{q.text}</p>

                                    {q.image_url && (
                                        <img src={q.image_url} alt="" className="w-full max-h-56 object-contain rounded-xl mb-4 bg-gray-50" />
                                    )}

                                    {/* Options */}
                                    {q.type === "multiple_choice" ? (
                                        <div className="space-y-2">
                                            {opts.map((opt, oi) => {
                                                const selected = answers[q.id] === opt;
                                                return (
                                                    <button key={oi}
                                                        onClick={() => setAnswers(a => ({ ...a, [q.id]: opt }))}
                                                        className={`w-full flex items-center gap-3 p-3.5 rounded-xl border-2 text-left transition-all ${
                                                            selected ? "border-indigo-500 bg-indigo-50" : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                                                        }`}
                                                    >
                                                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black flex-shrink-0 ${
                                                            selected ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-600"
                                                        }`}>
                                                            {LETTERS[oi] ?? String.fromCharCode(65 + oi)}
                                                        </div>
                                                        <span className={`text-sm font-semibold ${selected ? "text-indigo-800" : "text-gray-700"}`}>{opt}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <textarea
                                            rows={4}
                                            placeholder={t("answerPlaceholder")}
                                            value={answers[q.id] || ""}
                                            onChange={e => setAnswers(a => ({ ...a, [q.id]: e.target.value }))}
                                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-base text-gray-700 focus:outline-none focus:border-indigo-400 resize-none placeholder:text-gray-300 font-medium"
                                        />
                                    )}

                                    {q.hint && (
                                        <p className="text-xs text-gray-400 mt-3 flex items-center gap-1">💡 {q.hint}</p>
                                    )}
                                </div>
                            </div>

                            {/* Prev / Next */}
                            <div className="flex items-center justify-between mt-4 gap-3">
                                <button
                                    onClick={() => setCurrentIdx(i => Math.max(0, i - 1))}
                                    disabled={currentIdx === 0}
                                    className="flex items-center gap-2 px-5 py-3 bg-white border border-gray-200 rounded-xl text-sm font-bold text-gray-600 disabled:opacity-40 hover:bg-gray-50 transition-all"
                                >
                                    {t("back")}
                                </button>
                                <span className="text-xs text-gray-400 font-semibold hidden sm:block">
                                    {t("answeredOf", { answered: answeredCnt, total: questions.length })}
                                </span>
                                {currentIdx < questions.length - 1 ? (
                                    <button
                                        onClick={() => setCurrentIdx(i => i + 1)}
                                        className="flex items-center gap-2 px-5 py-3 bg-indigo-600 hover:bg-indigo-700 rounded-xl text-sm font-bold text-white transition-all"
                                    >
                                        {t("next")}
                                    </button>
                                ) : (
                                    <button
                                        onClick={() => handleSubmit(false)}
                                        disabled={submitting}
                                        className="px-5 py-3 bg-emerald-500 hover:bg-emerald-600 rounded-xl text-sm font-bold text-white disabled:opacity-50 transition-all"
                                    >
                                        {submitting ? t("sending") : t("submit")}
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* ── DESKTOP SIDEBAR ── */}
                    <aside className="hidden lg:flex flex-col w-72 border-l border-gray-200 bg-white flex-shrink-0 overflow-y-auto">
                        {/* Camera */}
                        <div className="p-4 border-b border-gray-100">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-black text-gray-500 uppercase tracking-wider">{t("camera")}</span>
                                <span className="flex items-center gap-1 text-xs font-bold text-red-500">
                                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" /> REC
                                </span>
                            </div>
                            <div className="relative bg-black rounded-xl overflow-hidden" style={{ aspectRatio: "4/3" }}>
                                <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                                <div className="absolute bottom-2 left-2 bg-black/60 text-white text-[10px] font-bold px-2 py-0.5 rounded-lg">
                                    {t("student")}
                                </div>
                                <div className="absolute top-2 right-2 flex items-center gap-1 bg-black/60 text-white text-[10px] font-bold px-2 py-0.5 rounded-lg">
                                    <span className="w-1.5 h-1.5 rounded-full bg-green-400" /> {t("online")}
                                </div>
                            </div>
                        </div>

                        {/* Navigator */}
                        <div className="p-4 flex-1">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-black text-gray-700 uppercase tracking-wider">{t("navigator")}</span>
                                <span className="text-xs text-gray-400">{answeredCnt} / {questions.length}</span>
                            </div>
                            <div className="grid grid-cols-5 gap-1.5">
                                {questions.map((_, i) => <NavButton key={i} i={i} />)}
                            </div>
                            <div className="flex flex-col gap-1.5 mt-4">
                                <div className="flex items-center gap-2">
                                    <div className="w-4 h-4 rounded bg-indigo-100 flex-shrink-0" />
                                    <span className="text-xs text-gray-500">{t("legendAnswered")}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-4 h-4 rounded bg-indigo-600 flex-shrink-0" />
                                    <span className="text-xs text-gray-500">{t("legendCurrent")}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-4 h-4 rounded bg-amber-100 border border-amber-300 flex-shrink-0" />
                                    <span className="text-xs text-gray-500">{t("legendFlagged")}</span>
                                </div>
                            </div>
                        </div>

                        {/* Submit */}
                        <div className="p-4 border-t border-gray-100">
                            <button
                                onClick={() => handleSubmit(false)}
                                disabled={submitting}
                                className="w-full py-3.5 bg-gray-800 hover:bg-gray-900 disabled:opacity-50 text-white font-black rounded-xl text-sm transition-all"
                            >
                                {submitting ? t("sending") : t("finishTest")}
                            </button>
                        </div>
                    </aside>
                </div>

                {/* ── MOBILE BOTTOM NAV ── */}
                <div className="lg:hidden flex-shrink-0 bg-white border-t border-gray-200 px-4 py-3 flex items-center gap-3">
                    <button
                        onClick={() => setCurrentIdx(i => Math.max(0, i - 1))}
                        disabled={currentIdx === 0}
                        className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center font-black text-gray-600 disabled:opacity-40"
                    >←</button>
                    <button
                        onClick={() => currentIdx < questions.length - 1
                            ? setCurrentIdx(i => i + 1)
                            : handleSubmit(false)
                        }
                        disabled={submitting}
                        className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black rounded-xl text-sm transition-all"
                    >
                        {currentIdx < questions.length - 1
                            ? t("next")
                            : submitting ? t("sending") : t("submit")
                        }
                    </button>
                </div>
            </div>
        );
    }

    return null;
}
