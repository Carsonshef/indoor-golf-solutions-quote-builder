"use client";

import { useEffect, useState } from "react";
import {
  AppSettings,
  getSettings,
  saveSettings,
  testSettings,
} from "../lib/cloud-projects";
import { GmailConnectionCard } from "./my-email";

export function Connections({
  role,
  onMailboxChange,
}: {
  role: "owner" | "operator";
  onMailboxChange: (email: string) => void;
}) {
  const [saved, setSaved] = useState<AppSettings>();
  const [openaiKey, setOpenaiKey] = useState(""),
    [model, setModel] = useState("");
  const [note, setNote] = useState(""),
    [busy, setBusy] = useState(false);
  const owner = role === "owner";
  function show(settings: AppSettings) {
    setSaved(settings);
    setModel(settings.OPENAI_VISION_MODEL);
    setOpenaiKey("");
  }
  useEffect(() => {
    getSettings()
      .then(show)
      .catch((error) =>
        setNote(
          error instanceof Error
            ? error.message
            : "Could not load OpenAI availability.",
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
  const save = (clear: string[] = []) =>
    run(async () => {
      show(
        await saveSettings(
          { OPENAI_API_KEY: openaiKey, OPENAI_VISION_MODEL: model },
          clear,
        ),
      );
      return clear.length ? "OpenAI key removed." : "OpenAI settings saved.";
    });
  return (
    <div className="connectionsPage">
      <div className="pageIntro">
        <p className="eyebrow">WORKSPACE CONNECTIONS</p>
        <h2>Connections</h2>
        <p className="muted">
          Gmail belongs to each teammate. OpenAI is shared across this workspace
          and is managed by its owner.
        </p>
      </div>
      {note && <div className="notice">{note}</div>}
      <div className="connectionGrid">
        <GmailConnectionCard onChange={onMailboxChange} />
        <section className="panel connectionCard">
          <p className="eyebrow">ROOM CONCEPT IMAGES · OPTIONAL</p>
          <h2>OpenAI</h2>
          <div className={`connectionState ${saved?.hasOpenAIKey ? "ok" : ""}`}>
            <i />
            {saved?.hasOpenAIKey
              ? "Available to this workspace"
              : "Not connected"}
          </div>
          {owner ? (
            <>
              <p className="muted">
                The key is encrypted in Edge Function secrets and is never
                returned to the browser.
              </p>
              <label>
                API key
                <input
                  type="password"
                  autoComplete="off"
                  value={openaiKey}
                  onChange={(event) => setOpenaiKey(event.target.value)}
                  placeholder={
                    saved?.hasOpenAIKey ? "Saved. Type to replace" : "sk-..."
                  }
                />
              </label>
              <label>
                Model name
                <input
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  placeholder="Model that supports image generation"
                />
              </label>
              <div className="headerActions">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => save()}
                >
                  Save OpenAI
                </button>
                <button
                  className="secondary"
                  disabled={busy || !saved?.hasOpenAIKey}
                  onClick={() =>
                    run(async () => (await testSettings("test-openai")).message)
                  }
                >
                  Test connection
                </button>
                {saved?.hasOpenAIKey && (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => save(["OPENAI_API_KEY"])}
                  >
                    Remove key
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="muted">
                {saved?.hasOpenAIKey
                  ? "Room concept generation is ready for projects in this workspace."
                  : "An owner has not connected OpenAI yet."}
              </p>
              <p className="muted">
                Only an owner can view connection details, change the model, or
                test this shared connector.
              </p>
              {saved?.OPENAI_VISION_MODEL && (
                <p className="connectionDetail">
                  Model: {saved.OPENAI_VISION_MODEL}
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
