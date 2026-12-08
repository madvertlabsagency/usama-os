import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import Script from "next/script";
import { Toaster } from "sonner";
import { ServiceWorkerRegistrar } from "@/components/pwa/pwa";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Founder OS", template: "%s · Founder OS" },
  description: "One Founder. Multiple Ventures. One System.",
  applicationName: "Founder OS",
  appleWebApp: { capable: true, title: "Founder OS", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#05070d" },
    { media: "(prefers-color-scheme: light)", color: "#f3f5fa" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Theme is a display preference only (not data): light by default (founder's choice), stored locally.
const themeScript = `(function(){try{var t=localStorage.getItem('fos-theme')||'light';if(t==='system'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}var d=document.documentElement;d.classList.toggle('dark',t==='dark');d.style.colorScheme=t}catch(e){}})()`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <Script id="fos-theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
        {children}
        <ServiceWorkerRegistrar />
        <Toaster
          position="top-center"
          toastOptions={{
            classNames: {
              toast: "!bg-[var(--popover)] !text-[var(--foreground)] !border-[var(--border)] !rounded-xl !shadow-2xl",
              description: "!text-[var(--muted-foreground)]",
            },
          }}
        />
      </body>
    </html>
  );
}
