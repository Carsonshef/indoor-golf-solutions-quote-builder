"use client";

import { useEffect, useState } from "react";
import { AppSettings, getSettings, saveSettings, testSettings } from "../lib/cloud-projects";

export function Settings() {
  const [saved, setSaved] = useState<AppSettings>();
  const [openaiKey, setOpenaiKey] = useState(""), [model, setModel] = useState("");
  const [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  function show(settings: AppSettings) { setSaved(settings); setModel(settings.OPENAI_VISION_MODEL); setOpenaiKey(""); }
  useEffect(() => { getSettings().then(show).catch(error => setNote(error instanceof Error ? error.message : "Could not load settings. Is the settings function deployed?")); }, []);
  async function run(job: () => Promise<string>) { setBusy(true); setNote(""); try { setNote(await job()); } catch (error) { setNote(error instanceof Error ? error.message : "Something went wrong."); } finally { setBusy(false); } }
  const save = (clear: string[] = []) => run(async () => { show(await saveSettings({ OPENAI_API_KEY: openaiKey, OPENAI_VISION_MODEL: model }, clear)); return clear.length ? "Key removed." : "Saved."; });
  return <div>
    <p className="muted" style={{margin:"0 0 16px"}}>These app-wide AI settings are owner-only. Each approved teammate manages their own Gmail connection in <b>My email</b>; no shared mailbox or app password is stored here.</p>
    {note && <div className="notice">{note}</div>}
    <div className="connectionGrid"><section className="panel connectionCard"><div><p className="eyebrow">ROOM CONCEPT IMAGES · OPTIONAL</p><h2>OpenAI</h2></div><div className={`connectionState ${saved?.hasOpenAIKey ? "ok" : ""}`}><i />{saved?.hasOpenAIKey ? "Key saved" : "No key saved"}</div><p className="muted">Get a key at <a className="connectionLink" href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">platform.openai.com/api-keys</a> and set a spend limit there.</p><label>API key<input type="password" autoComplete="off" value={openaiKey} onChange={event => setOpenaiKey(event.target.value)} placeholder={saved?.hasOpenAIKey ? "Saved. Type to replace" : "sk-..."} /></label><label>Model name<input value={model} onChange={event => setModel(event.target.value)} placeholder="Model that supports image generation" /></label><div className="headerActions"><button className="secondary" disabled={busy} onClick={() => run(async () => (await testSettings("test-openai")).message)}>Test OpenAI</button>{saved?.hasOpenAIKey && <button className="secondary" disabled={busy} onClick={() => save(["OPENAI_API_KEY"])}>Remove key</button>}</div></section></div>
    <div className="panel intakeFooter settingsSaveBar"><div><h3>Save changes</h3><p>Save first, then test the AI connection. This does not email a customer.</p></div><button className="primary" disabled={busy} onClick={() => save()}>Save settings</button></div>
  </div>;
}
