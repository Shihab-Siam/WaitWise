import nodemailer from "nodemailer";

// Set up the transporter
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_PASS,
  },
});

export async function sendEmail(to: string, code: string) {
  // If credentials are missing, just log it so the server doesn't crash
  if (!process.env.GMAIL_USER || !process.env.GMAIL_PASS) {
    console.log(`[DEV] Missing Gmail credentials. OTP for ${to}: ${code}`);
    return;
  }

  try {
    await transporter.sendMail({
      from: `"WaitWise Clinic" <${process.env.GMAIL_USER}>`,
      to, // This can be ANY email address, not just yours!
      subject: "Your WaitWise Verification Code",
      html: `
        <div style="font-family: sans-serif; padding: 24px; text-align: center;">
          <h2 style="color: #2563EB;">WaitWise</h2>
          <p>Your verification code is:</p>
          <h1 style="font-size: 36px; letter-spacing: 5px; color: #111827;">${code}</h1>
          <p style="color: #6B7280; font-size: 13px;">This code expires in 5 minutes.</p>
        </div>
      `,
    });
    console.log(`[notify] email sent successfully to ${to}`);
  } catch (err) {
    console.log(`[notify] send failed for ${to}:`, (err as Error).message);
    console.log(`[DEV FALLBACK] OTP for ${to}: ${code}`);
  }
}

export async function sendSms(phone: string, code: string) {
  console.log(`[notify] SMS to ${phone}: ${code}`);
}
