'use strict';

const net = require('node:net');
const tls = require('node:tls');

const MOCK_OUTBOX = [];
const SMTP_TIMEOUT_MS = 12000;

function getMockOutbox() {
  return [...MOCK_OUTBOX];
}

function clearMockOutbox() {
  MOCK_OUTBOX.length = 0;
}

function getActiveTransport() {
  if (String(process.env.OTP_TRANSPORT || '').trim().toLowerCase() === 'mock') {
    return 'mock';
  }
  if (String(process.env.RESEND_API_KEY || '').trim()) {
    return 'resend';
  }
  if (
    String(process.env.SMTP_HOST || '').trim() &&
    String(process.env.SMTP_USER || '').trim() &&
    String(process.env.SMTP_PASS || '').trim()
  ) {
    return 'smtp';
  }
  return 'none';
}

function isMailerConfigured() {
  return getActiveTransport() !== 'none';
}

function extractEmailAddress(fromHeader) {
  const str = String(fromHeader || '').trim();
  const match = str.match(/<([^>]+)>/);
  return (match ? match[1] : str).trim();
}

function buildOtpEmailContent({ to, fullName, otp, lang }) {
  const safeName = String(fullName || 'Patient').trim();
  const isHi = lang === 'hi';
  const subject = isHi
    ? `ArogyaMitra (आरोग्यमित्र) सत्यापन OTP: ${otp}`
    : `ArogyaMitra Verification OTP: ${otp}`;
  const text = isHi
    ? `नमस्ते ${safeName},\n\nआपका ArogyaMitra (आरोग्यमित्र) लॉगिन सत्यापन कोड (OTP) है: ${otp}\nयह कोड 10 मिनट के लिए मान्य है। इसे किसी के साथ साझा न करें।\n\n— टीम ArogyaMitra`
    : `Hello ${safeName},\n\nYour ArogyaMitra login verification OTP is: ${otp}\nThis code is valid for 10 minutes. Do not share it with anyone.\n\n— Team ArogyaMitra`;
  const html = `
    <div style="font-family:'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;background:#F4F7F5;color:#061C22;padding:28px;border-radius:16px;">
      <div style="max-width:460px;margin:0 auto;background:#FFFFFF;border:1px solid #C7D7D1;border-radius:14px;overflow:hidden;">
        <div style="background:#063943;padding:20px 24px;">
          <h2 style="margin:0;color:#FFFFFF;font-size:20px;letter-spacing:-0.02em;">ArogyaMitra <span style="color:#6EE7B7;font-weight:500;">(आरोग्यमित्र)</span></h2>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 12px;color:#213C43;font-size:15px;">Hello ${safeName.replace(/[<>&]/g, '')},</p>
          <p style="margin:0 0 18px;color:#415D63;font-size:14px;">Use the verification OTP below to complete your sign-in:</p>
          <div style="display:inline-block;padding:12px 24px;background:#E8EFEC;border:1.5px solid #063943;border-radius:10px;font-size:28px;font-weight:700;letter-spacing:6px;color:#063943;font-family:ui-monospace,monospace;">${otp}</div>
          <p style="margin:18px 0 0;font-size:12.5px;color:#415D63;">Valid for 10 minutes. Never share this code with anyone.</p>
        </div>
      </div>
    </div>
  `.trim();

  return { to, subject, text, html };
}

async function sendViaResend({ to, subject, text, html }) {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  const from = String(process.env.SMTP_FROM || 'ArogyaMitra <onboarding@resend.dev>').trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SMTP_TIMEOUT_MS);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text,
        html
      }),
      signal: controller.signal
    });
    const bodyText = await res.text();
    if (!res.ok) {
      const err = new Error(`Email API delivery failed (${res.status})`);
      err.statusCode = 502;
      err.details = bodyText;
      throw err;
    }
    let parsed = {};
    try {
      parsed = bodyText ? JSON.parse(bodyText) : {};
    } catch (_) {
      parsed = {};
    }
    return { transport: 'resend', messageId: parsed.id || null };
  } finally {
    clearTimeout(timer);
  }
}

function createSmtpLineReader(socket) {
  let buffer = '';
  let closed = false;
  const waiters = [];

  function flushLines() {
    while (waiters.length > 0) {
      const idx = buffer.indexOf('\n');
      if (idx === -1) break;
      const line = buffer.slice(0, idx).replace(/\r$/, '');
      buffer = buffer.slice(idx + 1);
      const { resolve } = waiters.shift();
      resolve(line);
    }
  }

  function onData(chunk) {
    buffer += chunk.toString('utf8');
    flushLines();
  }

  function onError(err) {
    closed = true;
    while (waiters.length > 0) {
      const { reject } = waiters.shift();
      reject(err);
    }
  }

  function onClose() {
    closed = true;
    while (waiters.length > 0) {
      const { reject } = waiters.shift();
      reject(new Error('SMTP connection closed unexpectedly'));
    }
  }

  socket.on('data', onData);
  socket.on('error', onError);
  socket.on('close', onClose);

  function nextLine() {
    const idx = buffer.indexOf('\n');
    if (idx !== -1) {
      const line = buffer.slice(0, idx).replace(/\r$/, '');
      buffer = buffer.slice(idx + 1);
      return Promise.resolve(line);
    }
    if (closed) {
      return Promise.reject(new Error('SMTP connection closed'));
    }
    return new Promise((resolve, reject) => {
      waiters.push({ resolve, reject });
    });
  }

  async function readResponse() {
    const lines = [];
    while (true) {
      const line = await nextLine();
      lines.push(line);
      if (line.length >= 4 && line[3] === ' ') {
        const code = Number(line.slice(0, 3));
        return { code, lines, message: lines.join('\n') };
      }
      if (line.length === 3 && /^\d{3}$/.test(line)) {
        return { code: Number(line), lines, message: line };
      }
    }
  }

  function detach() {
    socket.off('data', onData);
    socket.off('error', onError);
    socket.off('close', onClose);
  }

  return { readResponse, detach };
}

async function sendSmtpCommand(socket, reader, cmd, expectedCodes) {
  if (cmd !== null) {
    socket.write(`${cmd}\r\n`);
  }
  const resp = await reader.readResponse();
  if (expectedCodes && !expectedCodes.includes(resp.code)) {
    const err = new Error(`SMTP error ${resp.code}: ${resp.message}`);
    err.statusCode = 502;
    throw err;
  }
  return resp;
}

function dotStuff(text) {
  return String(text || '')
    .replace(/\r?\n/g, '\r\n')
    .replace(/^\./gm, '..');
}

async function sendViaSmtp({ to, subject, text, html }) {
  const host = String(process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secureEnv = String(process.env.SMTP_SECURE || '').trim().toLowerCase();
  const useImplicitTls = secureEnv ? secureEnv === 'true' || secureEnv === '1' : port === 465;
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  const fromHeader = String(process.env.SMTP_FROM || `ArogyaMitra <${user}>`).trim();
  const fromAddress = extractEmailAddress(fromHeader) || user;

  let socket = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('SMTP connection timed out'));
    }, SMTP_TIMEOUT_MS);

    const onConnect = () => {
      clearTimeout(timer);
      resolve(sock);
    };

    const sock = useImplicitTls
      ? tls.connect({ host, port, servername: host }, onConnect)
      : net.connect({ host, port }, onConnect);

    sock.setTimeout(SMTP_TIMEOUT_MS, () => {
      sock.destroy(new Error('SMTP socket timeout'));
    });
    sock.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  let reader = createSmtpLineReader(socket);
  try {
    await sendSmtpCommand(socket, reader, null, [220]);
    let ehlo = await sendSmtpCommand(socket, reader, 'EHLO arogyamitra.in', [250]);

    if (!useImplicitTls) {
      const supportsStartTls = ehlo.lines.some((l) => l.toUpperCase().includes('STARTTLS'));
      if (supportsStartTls) {
        await sendSmtpCommand(socket, reader, 'STARTTLS', [220]);
        reader.detach();
        socket = await new Promise((resolve, reject) => {
          const tlsSock = tls.connect({ socket, servername: host }, () => resolve(tlsSock));
          tlsSock.setTimeout(SMTP_TIMEOUT_MS, () => {
            tlsSock.destroy(new Error('SMTP STARTTLS socket timeout'));
          });
          tlsSock.once('error', reject);
        });
        reader = createSmtpLineReader(socket);
        ehlo = await sendSmtpCommand(socket, reader, 'EHLO arogyamitra.in', [250]);
      }
    }

    const authLine = ehlo.lines.find((l) => l.toUpperCase().includes('AUTH')) || '';
    if (authLine.toUpperCase().includes('PLAIN')) {
      const token = Buffer.from(`\u0000${user}\u0000${pass}`, 'utf8').toString('base64');
      await sendSmtpCommand(socket, reader, `AUTH PLAIN ${token}`, [235]);
    } else {
      await sendSmtpCommand(socket, reader, 'AUTH LOGIN', [334]);
      await sendSmtpCommand(socket, reader, Buffer.from(user, 'utf8').toString('base64'), [334]);
      await sendSmtpCommand(socket, reader, Buffer.from(pass, 'utf8').toString('base64'), [235]);
    }

    await sendSmtpCommand(socket, reader, `MAIL FROM:<${fromAddress}>`, [250]);
    await sendSmtpCommand(socket, reader, `RCPT TO:<${to}>`, [250, 251]);
    await sendSmtpCommand(socket, reader, 'DATA', [354]);

    const boundary = `am_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const safeSubject = `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`;
    const mimeBody = [
      `From: ${fromHeader}`,
      `To: <${to}>`,
      `Subject: ${safeSubject}`,
      `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      dotStuff(text),
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      dotStuff(html),
      '',
      `--${boundary}--`,
      '.'
    ].join('\r\n');

    socket.write(`${mimeBody}\r\n`);
    await sendSmtpCommand(socket, reader, null, [250]);
    try {
      await sendSmtpCommand(socket, reader, 'QUIT', [221]);
    } catch (_) {
      // ignore QUIT close errors after 250 OK
    }

    return { transport: 'smtp', messageId: null };
  } finally {
    reader.detach();
    socket.destroy();
  }
}

async function sendOtpEmail({ to, fullName, otp, lang = 'en' }) {
  const transport = getActiveTransport();
  if (transport === 'none') {
    const err = new Error(
      'Gmail OTP email transport is not configured. Set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS (or OTP_TRANSPORT=mock for tests).'
    );
    err.statusCode = 503;
    throw err;
  }

  const content = buildOtpEmailContent({ to, fullName, otp, lang });

  if (transport === 'mock') {
    const record = {
      to: content.to,
      subject: content.subject,
      text: content.text,
      otp: String(otp),
      sentAt: new Date().toISOString()
    };
    MOCK_OUTBOX.push(record);
    return { transport: 'mock', messageId: `mock-${MOCK_OUTBOX.length}` };
  }

  if (transport === 'resend') {
    return sendViaResend(content);
  }

  return sendViaSmtp(content);
}

module.exports = {
  getMockOutbox,
  clearMockOutbox,
  getActiveTransport,
  isMailerConfigured,
  sendOtpEmail
};
