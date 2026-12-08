export const metadata = { title: "Offline" };
export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="glass max-w-sm rounded-3xl p-8 text-center">
        <div className="bg-brand mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl text-2xl font-bold text-white shadow-lg">F</div>
        <h1 className="text-xl font-semibold tracking-tight">You are offline</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Founder OS keeps your business data on the server, not on this device, so it needs a connection. Nothing you saved before going offline is lost.
        </p>
        {/* A full page load is intended here: client navigation cannot work offline. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="bg-brand mt-5 inline-flex h-10 items-center rounded-xl px-5 text-sm font-medium text-white">
          Try again
        </a>
      </div>
    </main>
  );
}
