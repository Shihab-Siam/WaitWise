import { Resend } from "resend";

const RESEND_KEY = process.env.RESEND_API_KEY;
const FROM = process.env.RESEND_FROM ?? "onboarding@resend.dev";

let resend: Resend | null = null;
if (RESEND_KEY) resend = new Resend(RESEND_KEY);

export async function sendEmail(to: string, code: string) {
  const subject = "Your WaitWise verification code";
  const html = `
    <div style="font-family: sans-serif; padding: 24px;">
      <h2 style="color: #2563EB;">WaitWise</h2>
      <p>Your verification code is:</p>
      <p style="font-size: 32px; font-weight: 700; letter-spacing: 4px; color: #111827;">
        ${code}
      </p>
      <p style="color: #6B7280; font-size: 13px;">
        It expires in 5 minutes. If you didn't request this, ignore this email.
      </p>
    </div>
  `;

  if (!resend) {
    console.log(`[notify] RESEND_API_KEY missing — OTP for ${to}: ${code}`);
    return;
  }

  try {
    const { data, error } = await resend.emails.send({
      from: FROM,
      to,
      subject,
      html,
    });

    if (error) {
      console.log(`[notify] Resend error for ${to}:`, error.message);
      console.log(`[notify] fallback OTP for ${to}: ${code}`);
      return;
    }

    console.log(`[notify] email sent to ${to}, id ${data?.id}`);
  } catch (err) {
    console.log(`[notify] send failed for ${to}:`, (err as Error).message);
    console.log(`[notify] fallback OTP for ${to}: ${code}`);
  }
}

export async function sendSms(phone: string, code: string) {
  // Not configured — print to console
  console.log(`[notify] SMS (not sent) to ${phone}: ${code}`);
}
