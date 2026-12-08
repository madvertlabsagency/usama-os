import "server-only";

/** Email is disabled until RESEND_API_KEY and NOTIFY_EMAIL_FROM are configured. */
export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.NOTIFY_EMAIL_FROM);
}

export async function sendEmail(args: { to: string; subject: string; text: string }): Promise<{ status: "sent" | "skipped" | "failed"; detail?: string }> {
  if (!emailConfigured()) return { status: "skipped", detail: "Email not configured" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.NOTIFY_EMAIL_FROM, to: [args.to], subject: args.subject, text: args.text }),
    });
    if (!res.ok) return { status: "failed", detail: `Resend ${res.status}` };
    return { status: "sent" };
  } catch (e) {
    return { status: "failed", detail: e instanceof Error ? e.message : "Unknown error" };
  }
}
