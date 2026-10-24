import twilio from "twilio";

const RESEND_KEY = process.env.RESEND_API_KEY;
const RESEND_FROM = process.env.RESEND_FROM ?? "onboarding@resend.dev";

const twilioClient = process.env.TWILIO_SID && process.env.TWILIO_AUTH_TOKEN
  ? twilio(process.env.TWILIO_SID, process.env.TWILIO_AUTH_TOKEN)
  : null;

export async function sendEmail(to: string, code: string) {
  if (!RESEND_KEY) {
    console.log(`[DEV] RESEND_API_KEY missing. OTP for ${to}: ${code}`);
    return;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: RESEND_FROM,
        to,
        subject: "Your WaitWise Verification Code",
        html: `
          <div style="font-family: sans-serif; padding: 24px; text-align: center;">
            <h2 style="color: #2563EB;">WaitWise</h2>
            <p>Your verification code is:</p>
            <h1 style="font-size: 36px; letter-spacing: 5px; color: #111827;">${code}</h1>
            <p style="color: #6B7280; font-size: 13px;">This code expires in 5 minutes.</p>
          </div>
        `,
      }),
    });

    if (!res.ok) {
      const errorText = await res.text();
      console.log(`[EMAIL] Resend error for ${to}: ${errorText}`);
      return;
    }
    console.log(`[EMAIL] Successfully sent to ${to}`);
  } catch (err: any) {
    console.log(`[EMAIL] Failed for ${to}:`, err.message);
  }
}

export async function sendSms(to: string, code: string) {
  if (!twilioClient || !process.env.TWILIO_PHONE) {
    console.log(`[DEV] Twilio missing. OTP for ${to}: ${code}`);
    return;
  }

  try {
    await twilioClient.messages.create({
      body: `Your WaitWise verification code is: ${code}`,
      from: process.env.TWILIO_PHONE,
      to, // Must be verified in your Twilio dashboard!
    });
    console.log(`[SMS] Successfully sent to ${to}`);
  } catch (err: any) {
    console.log(`[SMS] Twilio error for ${to}:`, err.message);
  }
}
