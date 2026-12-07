import twilio from "twilio";

export async function sendEmail(to: string, code: string): Promise<boolean> {
  // Read environment variables at call time so dotenv initialization order
  // cannot leave the provider configuration undefined.
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM || "onboarding@resend.dev";

  if (!apiKey) {
    console.error("[WaitWise] RESEND_API_KEY is not configured; email OTP was not sent.");
    return false;
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to,
        subject: "Your WaitWise Verification Code",
        html: `<div style="font-family:Arial,sans-serif"><h2>WaitWise verification</h2><p>Your six-digit code is:</p><div style="font-size:32px;font-weight:700;letter-spacing:8px">${code}</div><p>This code expires in five minutes. Do not share it with anyone.</p></div>`,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error(`[WaitWise] Resend rejected email (${response.status}): ${detail.slice(0, 500)}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[WaitWise] Resend email request failed:", error instanceof Error ? error.message : String(error));
    return false;
  }
}

export async function sendSms(to: string, code: string): Promise<boolean> {
  const sid = process.env.TWILIO_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_PHONE;

  if (!sid || !authToken || !from) {
    console.error("[WaitWise] Twilio is not configured; SMS OTP was not sent.");
    return false;
  }

  try {
    const client = twilio(sid, authToken);
    await client.messages.create({
      body: `Your WaitWise code is: ${code}`,
      from,
      to,
    });
    return true;
  } catch (error) {
    console.error("[WaitWise] Twilio SMS request failed:", error instanceof Error ? error.message : String(error));
    return false;
  }
}
