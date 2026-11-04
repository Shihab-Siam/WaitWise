import twilio from "twilio";

const RESEND_KEY = process.env.RESEND_API_KEY;
const RESEND_FROM = process.env.RESEND_FROM ?? "onboarding@resend.dev";

const twilioClient = process.env.TWILIO_SID && process.env.TWILIO_AUTH_TOKEN
  ? twilio(process.env.TWILIO_SID, process.env.TWILIO_AUTH_TOKEN)
  : null;

export async function sendEmail(to: string, code: string): Promise<boolean> {
  if (!RESEND_KEY) {
    console.log(`[DEV] RESEND_API_KEY missing. OTP for ${to}: ${code}`);
    return false;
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
        html: `<h1>Your code is: ${code}</h1>`,
      }),
    });
    return res.ok;
  } catch (err) {
    return false;
  }
}

export async function sendSms(to: string, code: string): Promise<boolean> {
  if (!twilioClient || !process.env.TWILIO_PHONE) {
    console.log(`[DEV] Twilio missing. OTP for ${to}: ${code}`);
    return false;
  }

  try {
    await twilioClient.messages.create({
      body: `Your WaitWise code is: ${code}`,
      from: process.env.TWILIO_PHONE,
      to,
    });
    return true;
  } catch (err) {
    return false;
  }
}
