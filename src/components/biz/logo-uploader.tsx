"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ImageUp, Trash2 } from "lucide-react";
import { removeLogoAction, uploadLogoAction } from "@/app/actions/businesses";
import { report } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BusinessLogo, bizStyle, type BrandLike } from "./logo";

const MAX = 2 * 1024 * 1024;
const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

function DropZone({ label, onFile, pending, children }: { label: string; onFile: (f: File) => void; pending: boolean; children: React.ReactNode }) {
  const input = React.useRef<HTMLInputElement>(null);
  const [over, setOver] = React.useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) onFile(f);
      }}
      className={cn("flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border p-3 text-center transition-colors", over && "border-primary bg-accent")}
    >
      {children}
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        aria-label={label}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
      <Button size="sm" variant="outline" disabled={pending} onClick={() => input.current?.click()}>
        <ImageUp /> {pending ? "Uploading…" : label}
      </Button>
    </div>
  );
}

export function LogoUploader({ business }: { business: BrandLike & { id: string; wordmarkAssetId?: string | null } }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const upload = (slot: "logo" | "wordmark") => (file: File) => {
    if (!ACCEPT.split(",").includes(file.type)) return void report({ ok: false, error: "Use a PNG, JPG, WebP or GIF image." });
    if (file.size > MAX) return void report({ ok: false, error: "Images must be 2 MB or smaller." });
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      const res = await uploadLogoAction(business.id, slot, fd);
      if (report(res)) router.refresh();
    });
  };
  const remove = (slot: "logo" | "wordmark") =>
    start(async () => {
      const res = await removeLogoAction(business.id, slot);
      if (report(res)) router.refresh();
    });

  return (
    <div className="glass sheen overflow-hidden rounded-2xl" style={bizStyle(business)}>
      <div className="bg-biz-soft flex items-center gap-3 px-4 py-3">
        <BusinessLogo business={business} size="md" glow />
        <div className="min-w-0">
          <div className="truncate text-[14px] font-semibold">{business.name}</div>
          <div className="text-xs text-muted-foreground">{business.logoAssetId ? "Logo uploaded" : "Using a gradient monogram until you upload a logo"}</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 p-4">
        <DropZone label={business.logoAssetId ? "Replace icon" : "Upload icon"} onFile={upload("logo")} pending={pending}>
          <BusinessLogo business={business} size="xl" />
          <span className="text-[11px] text-muted-foreground">Square icon / app mark</span>
          {business.logoAssetId ? (
            <button type="button" className="inline-flex items-center gap-1 text-[11px] text-danger hover:underline" onClick={() => remove("logo")} disabled={pending}>
              <Trash2 className="h-3 w-3" /> Remove
            </button>
          ) : null}
        </DropZone>
        <DropZone label={business.wordmarkAssetId ? "Replace wordmark" : "Upload wordmark"} onFile={upload("wordmark")} pending={pending}>
          <div className="flex h-20 w-full items-center justify-center overflow-hidden rounded-xl bg-muted">
            {business.wordmarkAssetId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/media/${business.wordmarkAssetId}`} alt={`${business.name} wordmark`} className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="text-[11px] text-muted-foreground">No wordmark</span>
            )}
          </div>
          <span className="text-[11px] text-muted-foreground">Wide logo with name (optional)</span>
          {business.wordmarkAssetId ? (
            <button type="button" className="inline-flex items-center gap-1 text-[11px] text-danger hover:underline" onClick={() => remove("wordmark")} disabled={pending}>
              <Trash2 className="h-3 w-3" /> Remove
            </button>
          ) : null}
        </DropZone>
      </div>
    </div>
  );
}
