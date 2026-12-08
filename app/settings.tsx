"use client";

import { useEffect, useState } from "react";
import { AppSettings, getSettings, saveSettings, testSettings } from "../lib/cloud-projects";

const defaultAppUrl = () => (typeof window === "undefined" ? "" : window.location.origin + window.location.pathname.replace(/\/$/, ""));

export function Settings() {
  const [saved, setSaved] = useState<AppSettings>();
  const [openaiKey, setOpenaiKey] = useState(""), [model, setModel] = useState(""), [resendKey, setResendKey] = useState(""), [from, setFrom] = useState(""), [appUrl, setAppUrl] = useState(""), [intakeOperatorId,setIntakeOperatorId]=useState("");
  const [note, setNote] = useState(""), [busy, setBusy] = useState(false);

  function show(s: AppSettings) { setSaved(s); setModel(s.OPENAI_VISION_MODEL); setFrom(s.EMAIL_FROM); setAppUrl(s.APP_URL || defaultAppUrl()); setIntakeOperatorId(s.INTAKE_OPERATOR_ID||""); setOpenaiKey(""); setResendKey(""); }
  useEffect(() => { getSettings().then(show).catch(e => setNote(e instanceof Error ? e.message : "Could not load settings. Is the settings function deployed?")); }, []);

  async function run(job: () => Promise<string>) { setBusy(true); setNote(""); try { setNote(await job()); } catch (e) { setNote(e instanceof Error ? e.message : "Something went wrong."); } finally { setBusy(false); } }
  const save = (clear: string[] = []) => run(async () => { show(await saveSettings({ OPENAI_API_KEY: openaiKey, OPENAI_VISION_MODEL: model, RESEND_API_KEY: resendKey, EMAIL_FROM: from, APP_URL: appUrl, INTAKE_OPERATOR_ID:intakeOperatorId }, clear)); return clear.length ? "Key removed." : "Saved."; });
  const test = (action: "test-openai" | "test-email") => run(async () => (await testSettings(action)).message);

  return <div>
    <p className="muted" style={{margin:"0 0 16px"}}>Paste your own account keys here. They are stored privately on the server and are never shown again or sent to customers. Leave a key box empty to keep the saved key.</p>
    {note && <div className="notice">{note}</div>}
    <div className="connectionGrid">
      <section className="panel connectionCard"><div><p className="eyebrow">PUBLIC QUESTIONNAIRE</p><h2>Intake routing</h2></div><p className="muted">Paste the active operator or owner profile UUID who should receive public questionnaire projects. Leave this blank only when there is exactly one active owner.</p><label>Intake operator profile UUID<input value={intakeOperatorId} onChange={e=>setIntakeOperatorId(e.target.value)} placeholder="UUID from Supabase Authentication / profiles"/></label></section>
      <section className="panel connectionCard">
        <div><p className="eyebrow">ROOM CONCEPT IMAGES · OPTIONAL</p><h2>OpenAI</h2></div>
        <div className={`connectionState ${saved?.hasOpenAIKey ? "ok" : ""}`}><i />{saved?.hasOpenAIKey ? "Key saved" : "No key saved"}</div>
        <p className="muted">Get a key at <a className="connectionLink" href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">platform.openai.com/api-keys</a> and set a spend limit there.</p>
        <label>API key<input type="password" autoComplete="off" value={openaiKey} onChange={e => setOpenaiKey(e.target.value)} placeholder={saved?.hasOpenAIKey ? "Saved. Type to replace" : "sk-..."} /></label>
        <label>Model name<input value={model} onChange={e => setModel(e.target.value)} placeholder="Model that supports image generation" /></label>
        <div className="headerActions"><button className="secondary" disabled={busy} onClick={() => test("test-openai")}>Test OpenAI</button>{saved?.hasOpenAIKey && <button className="secondary" disabled={busy} onClick={() => save(["OPENAI_API_KEY"])}>Remove key</button>}</div>
      </section>
      <section className="panel accent connectionCard">
        <div><p className="eyebrow">SENDING PROPOSALS & QUESTIONNAIRES</p><h2>Email (Resend)</h2></div>
        <div className={`connectionState ${saved?.hasResendKey ? "ok" : ""}`}><i />{saved?.hasResendKey ? "Key saved" : "No key saved"}</div>
        <p className="muted">Create a free account at <a className="connectionLink" href="https://resend.com" target="_blank" rel="noreferrer">resend.com</a>, verify your domain, then create a key with Sending access only.</p>
        <label>API key<input type="password" autoComplete="off" value={resendKey} onChange={e => setResendKey(e.target.value)} placeholder={saved?.hasResendKey ? "Saved. Type to replace" : "re_..."} /></label>
        <label>Send emails from<input value={from} onChange={e => setFrom(e.target.value)} placeholder="Indoor Golf Solutions <quotes@yourdomain.com>" /></label>
        <label>This website&apos;s address<input value={appUrl} onChange={e => setAppUrl(e.target.value)} /></label>
        <div className="headerActions"><button className="secondary" disabled={busy} onClick={() => test("test-email")}>Email a test to me</button>{saved?.hasResendKey && <button className="secondary" disabled={busy} onClick={() => save(["RESEND_API_KEY"])}>Remove key</button>}</div>
      </section>
    </div>
    <div className="panel intakeFooter settingsSaveBar"><div><h3>Save changes</h3><p>Save first, then use the test buttons. Nothing is emailed to a customer by testing.</p></div><button className="primary" disabled={busy} onClick={() => save()}>Save settings</button></div>
  </div>;
}
