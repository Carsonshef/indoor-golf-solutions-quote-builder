"use client";

import { useEffect, useState } from "react";
import {
  MailboxConnection,
  disconnectMyEmail,
  getMyEmail,
  saveMyEmail,
  testMyEmail,
} from "../lib/cloud-projects";

export function GmailConnectionCard({
  onChange,
}: {
  onChange: (email: string) => void;
}) {
  const [connection, setConnection] = useState<MailboxConnection>();
  const [email, setEmail] = useState(""),
    [appPassword, setAppPassword] = useState(""),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false);
  function show(value: MailboxConnection) {
    setConnection(value);
    setEmail(value.email);
    setAppPassword("");
    onChange(value.email);
  }
  useEffect(() => {
    getMyEmail()
      .then(show)
      .catch((error) =>
        setNote(
          error instanceof Error
            ? error.message
            : "Could not load your Gmail connection.",
        ),
      );
  }, []);
  async function run(job: () => Promise<string>) {
    setBusy(true);
    setNote("");
    try {
      setNote(await job());
    } catch (error) {
      setNote(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section id="gmail" className="panel connectionCard">
      <p className="eyebrow">YOUR OUTGOING MAIL</p>
      <h2>Gmail</h2>
      <p className="muted">
        Connect your own Gmail or Google Workspace mailbox for proposals. It may
        be different from your Quote Builder sign-in. Google requires 2-Step
        Verification and a dedicated App Password:{" "}
        <a
          className="connectionLink"
          href="https://myaccount.google.com/apppasswords"
          target="_blank"
          rel="noreferrer"
        >
          create an App Password
        </a>
        .
      </p>
      <p className="muted">
        Connections use <b>smtp.gmail.com:465</b> with TLS. Your App Password is
        encrypted on the server, never returned here, and is only usable by your
        account.
      </p>
      {note && <div className="notice">{note}</div>}
      <div className={`connectionState ${connection?.connected ? "ok" : ""}`}>
        <i />
        {connection?.connected
          ? `Connected as ${connection.email}`
          : "Not connected"}
      </div>
      <label>
        Gmail or Google Workspace mailbox
        <input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="quotes@yourdomain.com"
        />
      </label>
      <label>
        Dedicated Google App Password
        <input
          type="password"
          autoComplete="new-password"
          value={appPassword}
          onChange={(event) => setAppPassword(event.target.value)}
          placeholder={
            connection?.connected
              ? "Type a new one to replace"
              : "16-character App Password"
          }
        />
      </label>
      <div className="headerActions">
        <button
          className="primary"
          disabled={busy || !email || !appPassword}
          onClick={() =>
            run(async () => {
              show(await saveMyEmail(email, appPassword));
              return "Gmail connection verified and saved.";
            })
          }
        >
          {connection?.connected ? "Replace Gmail connection" : "Connect Gmail"}
        </button>
        {connection?.connected && (
          <>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => run(async () => (await testMyEmail()).message)}
            >
              Send test to myself
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  show(await disconnectMyEmail());
                  return "Gmail connection disconnected.";
                })
              }
            >
              Disconnect
            </button>
          </>
        )}
      </div>
    </section>
  );
}
