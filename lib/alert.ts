/**
 * Minimal email alert helper via Resend REST API.
 * Falls back to console.log if RESEND_API_KEY is not set.
 * Fire-and-forget — never throws.
 */

const RESEND_API_URL = "https://api.resend.com/emails";

export async function sendAlert(
  subject: string,
  body: string
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.ADMIN_EMAILS;
  const from = process.env.ALERT_FROM_EMAIL || "alerts@aso.kitchen";

  if (!apiKey || !to) {
    console.log(`[ALERT] ${subject}\n${body}`);
    return;
  }

  const recipients = to.split(",").map((e) => e.trim()).filter(Boolean);

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: recipients,
        subject,
        text: body,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error(`[ALERT] Resend API error ${res.status}: ${text}`);
    }
  } catch (err) {
    console.error("[ALERT] Failed to send email:", err);
  }
}
