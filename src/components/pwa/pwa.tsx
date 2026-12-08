"use client";
import * as React from "react";
import { Download, Share, SquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let deferred: BIPEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BIPEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
}

/** Registers the service worker (production builds only, so development reloads stay simple). */
export function ServiceWorkerRegistrar() {
  React.useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}

function useInstallState() {
  const [, force] = React.useReducer((x: number) => x + 1, 0);
  const [env, setEnv] = React.useState({ standalone: true, ios: false });
  React.useEffect(() => {
    listeners.add(force);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setEnv({ standalone, ios });
    return () => {
      listeners.delete(force);
    };
  }, []);
  return { canPrompt: !!deferred, ...env };
}

/** "Install app" button: native prompt on Android/Chrome/Edge, step-by-step help on iPhone/iPad. */
export function InstallAppButton({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { canPrompt, standalone, ios } = useInstallState();
  const [help, setHelp] = React.useState(false);
  if (standalone || (!canPrompt && !ios)) return null;
  return (
    <>
      <Button
        variant={compact ? "ghost" : "outline"}
        size={compact ? "icon-sm" : "sm"}
        className={className}
        aria-label="Install Founder OS app"
        title="Install app"
        onClick={async () => {
          if (deferred) {
            await deferred.prompt();
            await deferred.userChoice.catch(() => null);
            deferred = null;
            listeners.forEach((l) => l());
          } else setHelp(true);
        }}
      >
        <Download />
        {compact ? null : "Install app"}
      </Button>
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent title="Install Founder OS on your iPhone" description="It opens full screen from your home screen, like a regular app.">
          <ol className="space-y-3 text-sm">
            <li className="flex items-center gap-2">
              <span className="bg-brand flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold text-white">1</span>
              Open this page in Safari and tap <Share className="inline h-4 w-4" /> Share.
            </li>
            <li className="flex items-center gap-2">
              <span className="bg-brand flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold text-white">2</span>
              Choose <SquarePlus className="inline h-4 w-4" /> Add to Home Screen.
            </li>
            <li className="flex items-center gap-2">
              <span className="bg-brand flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold text-white">3</span>
              Tap Add. Founder OS appears on your home screen.
            </li>
          </ol>
        </DialogContent>
      </Dialog>
    </>
  );
}
