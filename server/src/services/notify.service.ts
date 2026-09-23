// Dev-mode delivery: logs OTPs to the console.
// Swap `sendEmail` for Resend/SendGrid and `sendSms` for Twilio later.

export async function sendEmail(to: string, code: string) {
  console.log(`\n📧 [DEV] Email OTP to ${to}: ${code}\n`);
}

export async function sendSms(to: string, code: string) {
  console.log(`\n📱 [DEV] SMS OTP to ${to}: ${code}\n`);
}