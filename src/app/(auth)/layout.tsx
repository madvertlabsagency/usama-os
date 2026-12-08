export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-brand opacity-[0.18] blur-[120px]" />
      <div className="relative w-full max-w-sm animate-in">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand sheen text-[15px] font-bold text-white shadow-[0_12px_40px_-12px_var(--primary)]">
            F
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            <span className="text-brand">Founder OS</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">One Founder. Multiple Ventures. One System.</p>
        </div>
        {children}
      </div>
    </main>
  );
}
