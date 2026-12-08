"use client";

import * as React from "react";
import { Loader2, Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { polishVoiceAction } from "@/app/actions/ai";
import { cn } from "@/lib/utils";

/* Minimal typings for the Web Speech API (not in TypeScript's DOM lib everywhere). */
type SpeechResult = { isFinal: boolean; 0: { transcript: string } };
type SpeechEvent = { resultIndex: number; results: ArrayLike<SpeechResult> };
type Recognizer = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};

function getRecognizerCtor(): (new () => Recognizer) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const LANGS = [
  { code: "ur-PK", label: "اردو" },
  { code: "en-US", label: "EN" },
];
const OUTPUTS = [
  { value: "roman", label: "Roman Urdu" },
  { value: "urdu", label: "اردو" },
  { value: "english", label: "English" },
];

/**
 * Voice note: records until Stop is pressed (restarting the recognizer across pauses), then
 * cleans the transcript into bullet points with AI (when connected) and hands the text back.
 * Audio never leaves the browser's speech service; only the transcript reaches the server.
 */
export function VoiceInput({ onText, canPolish, className }: { onText: (text: string) => void; canPolish: boolean; className?: string }) {
  const [supported, setSupported] = React.useState(true);
  const [recording, setRecording] = React.useState(false);
  const [polishing, setPolishing] = React.useState(false);
  const [interim, setInterim] = React.useState("");
  const [lang, setLang] = React.useState("ur-PK");
  const [output, setOutput] = React.useState("roman");
  const recRef = React.useRef<Recognizer | null>(null);
  const activeRef = React.useRef(false);
  const finalRef = React.useRef<string[]>([]);
  const [lastFinal, setLastFinal] = React.useState("");
  const restartRef = React.useRef<() => void>(() => {});

  React.useEffect(() => {
    setSupported(Boolean(getRecognizerCtor()));
    const savedLang = localStorage.getItem("fos.voice.lang");
    const savedOut = localStorage.getItem("fos.voice.output");
    if (savedLang) setLang(savedLang);
    if (savedOut) setOutput(savedOut);
    return () => {
      activeRef.current = false;
      recRef.current?.stop();
    };
  }, []);

  const startSession = React.useCallback(() => {
    const Ctor = getRecognizerCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    // Android Chrome repeats results in continuous mode; short sessions restarted on end are reliable everywhere.
    const android = /Android/i.test(navigator.userAgent);
    rec.lang = lang;
    rec.continuous = !android;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const t = r[0].transcript.trim();
        if (!t) continue;
        if (r.isFinal) {
          finalRef.current.push(t);
          setLastFinal(t);
        }
        else live += `${t} `;
      }
      setInterim(live.trim());
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        activeRef.current = false;
        setRecording(false);
        toast.error("Microphone permission was denied. Allow the microphone for this site in your browser settings.");
      } else if (e.error === "language-not-supported") {
        activeRef.current = false;
        setRecording(false);
        toast.error("This browser cannot recognise that language. Try Chrome, or switch to English.");
      }
      // "no-speech" and "network" blips: onend restarts while recording.
    };
    rec.onend = () => {
      if (activeRef.current) {
        try {
          rec.start();
        } catch {
          restartRef.current();
        }
      }
    };
    recRef.current = rec;
    rec.start();
  }, [lang]);

  React.useEffect(() => {
    restartRef.current = startSession;
  }, [startSession]);

  const begin = () => {
    finalRef.current = [];
    setInterim("");
    setLastFinal("");
    activeRef.current = true;
    setRecording(true);
    try {
      startSession();
    } catch {
      activeRef.current = false;
      setRecording(false);
      toast.error("Could not start the microphone.");
    }
  };

  const finish = async () => {
    activeRef.current = false;
    recRef.current?.stop();
    setRecording(false);
    // Give the recognizer a moment to deliver its last final result.
    await new Promise((r) => setTimeout(r, 600));
    const raw = [...finalRef.current, interim].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
    setInterim("");
    if (!raw) {
      toast.message("Nothing was heard. Try again a little closer to the microphone.");
      return;
    }
    if (!canPolish) {
      onText(raw);
      return;
    }
    setPolishing(true);
    const res = await polishVoiceAction(raw, output);
    setPolishing(false);
    if (res.ok && res.data) onText(res.data.text);
    else {
      onText(raw);
      if (!res.ok) toast.message(res.error);
    }
  };

  if (!supported) {
    return (
      <button type="button" disabled title="Voice input needs Chrome (Android/desktop) or Safari" className={cn("inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground opacity-50", className)} aria-label="Voice input not supported in this browser">
        <Mic className="h-5 w-5" />
      </button>
    );
  }

  return (
    <div className={cn("flex items-center gap-1", className)}>
      {recording ? (
        <div className="flex min-w-0 items-center gap-2 rounded-xl bg-red-500/10 px-2 py-1.5 text-xs text-red-700 dark:text-red-300">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
          </span>
          <span className="max-w-[40vw] truncate sm:max-w-xs" dir="auto">
            {interim || lastFinal || "Listening… press Stop when done"}
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <select
            value={lang}
            onChange={(e) => {
              setLang(e.target.value);
              localStorage.setItem("fos.voice.lang", e.target.value);
            }}
            aria-label="Spoken language"
            className="h-8 rounded-lg border border-border/60 bg-transparent px-1 text-xs"
          >
            {LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
          {canPolish ? (
            <select
              value={output}
              onChange={(e) => {
                setOutput(e.target.value);
                localStorage.setItem("fos.voice.output", e.target.value);
              }}
              aria-label="Bullet points language"
              className="h-8 rounded-lg border border-border/60 bg-transparent px-1 text-xs"
            >
              {OUTPUTS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      )}
      <button
        type="button"
        onClick={recording ? finish : begin}
        disabled={polishing}
        aria-label={recording ? "Stop recording" : "Start voice note"}
        title={recording ? "Stop" : "Speak (Urdu or English)"}
        className={cn(
          "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors",
          recording ? "bg-red-500 text-white hover:bg-red-600" : "text-muted-foreground hover:bg-accent hover:text-foreground",
        )}
      >
        {polishing ? <Loader2 className="h-5 w-5 animate-spin" /> : recording ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-5 w-5" />}
      </button>
    </div>
  );
}
