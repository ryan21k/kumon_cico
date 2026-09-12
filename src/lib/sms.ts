/**
 * SMS Notification Service
 * Supports Twilio in production and a mock/log mode in development.
 * Set SMS_PROVIDER=twilio and TWILIO_* env vars for production.
 */

export interface SMSResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

async function sendViaTwilio(to: string, body: string): Promise<SMSResult> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_FROM_NUMBER;

  if (!accountSid || !authToken || !fromNumber) {
    return { success: false, error: 'Twilio credentials not configured' };
  }

  const credentials = Buffer.from(`${accountSid}:${authToken}`).toString('base64');

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ To: to, From: fromNumber, Body: body }).toString(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    return { success: false, error: data.message ?? 'Twilio error' };
  }

  return { success: true, messageId: data.sid };
}

async function sendMock(to: string, body: string): Promise<SMSResult> {
  console.log(`[SMS MOCK] To: ${to} | Message: ${body}`);
  return { success: true, messageId: `mock_${Date.now()}` };
}

export async function sendSMS(to: string, body: string): Promise<SMSResult> {
  const provider = process.env.SMS_PROVIDER ?? 'mock';

  // Ensure automated message identification (FR-027)
  const automatedBody = body.includes('[Automated]') ? body : `${body} [Automated]`;

  try {
    if (provider === 'twilio') {
      return await sendViaTwilio(to, automatedBody);
    }
    return await sendMock(to, automatedBody);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown SMS error';
    return { success: false, error: message };
  }
}

export function buildCheckInMessage(studentName: string, centerName: string, time: string): string {
  return `Your student ${studentName} has checked in at ${centerName} at ${time}.`;
}

export function buildCheckOutMessage(studentName: string, centerName: string, time: string): string {
  return `Your student ${studentName} has checked out of ${centerName} at ${time}.`;
}

export function formatPhoneE164(phone: string): string {
  // Strip everything except digits and leading +
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  // Assume US if no country code
  return `+1${digits.replace(/\D/g, '')}`;
}
