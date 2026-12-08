"use client";

export function Settings() {
  return (
    <section className="panel settingsEmpty">
      <p className="eyebrow">WORKSPACE SETTINGS</p>
      <h2>Workspace administration</h2>
      <p className="muted">
        Shared integrations now live in <b>Connections</b>. Gmail is managed by
        each teammate; OpenAI remains owner-managed for the whole workspace.
      </p>
      <p className="muted">
        User approval, roles, and invitations continue to use the existing
        account workflow.
      </p>
    </section>
  );
}
