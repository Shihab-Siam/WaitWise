const BREVO_KEY = process.env.BREVO_API_KEY;
const SENDER_EMAIL = process.env.BREVO_SENDER_EMAIL ?? "shihabuddinsiam9@gmail.com"; // Must match the email you signed up to Brevo with!

export async function sendEmail(to: string, code: string) {
  if (!BREVO_KEY) {
    console.log(`[DEV] Missing BREVO_API_KEY. OTP for ${to}: ${code}`);
    return;
  }

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": BREVO_KEY,
        "Content-Type": "application/json",
      },
	// Inside the sendEmail function, after the fetch call:
	if (!res.ok) {
	    const errorText = await res.text();
	    // Add this log to see the real error from Brevo
	    console.error(`[BREVO ERROR] Status: ${res.status}, Message: ${errorText}`); 
	    // ... rest of your code
	}
      body: JSON.stringify({
        sender: { name: "WaitWise Clinic", email: SENDER_EMAIL },
        to: [{ email: to }],
        subject: "Your WaitWise Verification Code",
        htmlContent: `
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
      console.log(`[EMAIL] Brevo error for ${to}: ${errorText}`);
      console.log(`[DEV FALLBACK] OTP for ${to}: ${code}`);
      return;
    }

    console.log(`[EMAIL] Successfully sent OTP to ${to}`);
  } catch (err: any) {
    console.log(`[EMAIL] send failed for ${to}:`, err.message);
    console.log(`[DEV FALLBACK] OTP for ${to}: ${code}`);
  }
}

export async function sendSms(phone: string, code: string) {
  console.log(`[SMS] OTP for ${phone}: ${code}`);
}
