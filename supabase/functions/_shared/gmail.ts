import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export type TeamUser = { id: string; email?: string | null; role: "owner" | "operator" };
export type Mailbox = { email: string; encrypted_password: string; iv: string };

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromB64 = (value: string) => Uint8Array.from(atob(value), char => char.charCodeAt(0));

function mailboxKey() {
  const value = Deno.env.get("MAILBOX_ENCRYPTION_KEY") || "";
  let key: Uint8Array;
  try { key = fromB64(value); } catch { throw new Error("Mailbox encryption is not configured."); }
  if (key.length !== 32) throw new Error("Mailbox encryption is not configured.");
  return key;
}

export function validMailbox(value: string) { return emailPattern.test(value); }

export async function requireTeamUser(request: Request): Promise<TeamUser> {
  const api = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: request.headers.get("Authorization") || "" } } });
  const { data: identity, error: identityError } = await api.auth.getUser();
  if (identityError || !identity.user) throw new Error("Sign in is required.");
  const { data: profile } = await api.from("profiles").select("role,active").eq("id", identity.user.id).maybeSingle();
  if (!profile?.active || !["owner", "operator"].includes(profile.role)) throw new Error("Only an approved, active owner or operator can use email.");
  return { id: identity.user.id, email: identity.user.email, role: profile.role as "owner" | "operator" };
}

export async function encryptPassword(password: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey("raw", mailboxKey(), "AES-GCM", false, ["encrypt"]);
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(password));
  return { encrypted_password: b64(new Uint8Array(encrypted)), iv: b64(iv) };
}

export async function decryptPassword(mailbox: Mailbox) {
  const key = await crypto.subtle.importKey("raw", mailboxKey(), "AES-GCM", false, ["decrypt"]);
  try {
    const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(mailbox.iv) }, key, fromB64(mailbox.encrypted_password));
    return decoder.decode(decrypted);
  } catch { throw new Error("The saved Gmail connection cannot be decrypted. Reconnect it in My email."); }
}

type SmtpSession = { send: (line: string) => Promise<void>; expect: (...codes: number[]) => Promise<void>; close: () => void };

async function openSmtp(email: string, password: string): Promise<SmtpSession> {
  const connection = await Deno.connectTls({ hostname: "smtp.gmail.com", port: 465 });
  const reader = connection.readable.getReader();
  const writer = connection.writable.getWriter();
  let buffer = "";
  const read = async () => {
    const lines: string[] = [];
    for (;;) {
      const lineEnd = buffer.indexOf("\r\n");
      if (lineEnd < 0) {
        const { value, done } = await reader.read();
        if (done) throw new Error("Gmail closed the SMTP connection.");
        buffer += decoder.decode(value, { stream: true });
        continue;
      }
      const line = buffer.slice(0, lineEnd); buffer = buffer.slice(lineEnd + 2); lines.push(line);
      if (/^\d{3} /.test(line)) return { code: Number(line.slice(0, 3)), message: lines.join(" ") };
    }
  };
  const send = async (line: string) => { await writer.write(encoder.encode(`${line}\r\n`)); };
  const expect = async (...codes: number[]) => { const response = await read(); if (!codes.includes(response.code)) throw new Error("Gmail rejected the SMTP request."); };
  await expect(220);
  await send("EHLO indoor-golf-solutions"); await expect(250);
  await send("AUTH LOGIN"); await expect(334);
  await send(btoa(email)); await expect(334);
  await send(btoa(password)); await expect(235);
  return { send, expect, close: () => { try { reader.cancel(); writer.releaseLock(); connection.close(); } catch { /* nothing to clean up */ } } };
}

export async function verifyGmail(email: string, password: string) {
  const smtp = await openSmtp(email, password);
  try { await smtp.send("QUIT"); await smtp.expect(221); } finally { smtp.close(); }
}

const safeHeader = (value: string) => value.replace(/[\r\n]/g, " ").trim();
const subject = (value: string) => `=?UTF-8?B?${btoa(unescape(encodeURIComponent(safeHeader(value))))}?=`;

export async function sendGmailHtml(mailbox: Mailbox, to: string, title: string, html: string) {
  if (!validMailbox(to)) throw new Error("The project has no valid customer email address.");
  const password = await decryptPassword(mailbox);
  const smtp = await openSmtp(mailbox.email, password);
  try {
    await smtp.send(`MAIL FROM:<${mailbox.email}>`); await smtp.expect(250);
    await smtp.send(`RCPT TO:<${to}>`); await smtp.expect(250, 251);
    await smtp.send("DATA"); await smtp.expect(354);
    const message = [
      `From: ${mailbox.email}`,
      `To: ${to}`,
      `Reply-To: ${mailbox.email}`,
      `Subject: ${subject(title)}`,
      "MIME-Version: 1.0",
      "Content-Type: text/html; charset=utf-8",
      "",
      html,
    ].join("\r\n").replace(/(^|\n)\./g, "$1..");
    await smtp.send(`${message}\r\n.`); await smtp.expect(250);
    await smtp.send("QUIT"); await smtp.expect(221);
  } finally { smtp.close(); }
}
