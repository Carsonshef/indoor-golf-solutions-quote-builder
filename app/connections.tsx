"use client";

const secrets = "https://supabase.com/dashboard/project/egrabjegwiwvolnfyhej/functions/secrets";

export function Connections() {
  return <div>
    <div className="panelTitle"><div><p className="eyebrow">OPERATOR SETUP</p><h2>Accounts and settings</h2><p className="muted">Customers never need an AI, Gmail, or Supabase account. The keys below are stored privately in Supabase, never in this website or in GitHub.</p></div></div>
    <div className="connectionGrid">
      <section className="panel connectionCard">
        <div><p className="eyebrow">ROOM CONCEPT IMAGES</p><h2>OpenAI</h2></div>
        <ol className="connectionSteps">
          <li><b>1</b><span>Create a project key at <a className="connectionLink" href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">OpenAI API keys</a> and set a spend limit.</span></li>
          <li><b>2</b><span>Open <a className="connectionLink" href={secrets} target="_blank" rel="noreferrer">Supabase Edge Function secrets</a> and add the secret <code>OPENAI_API_KEY</code>.</span></li>
          <li><b>3</b><span>Add <code>OPENAI_VISION_MODEL</code> with an image-capable model name from your OpenAI account.</span></li>
        </ol>
      </section>
      <section className="panel accent connectionCard">
        <div><p className="eyebrow">EMAIL</p><h2>Resend</h2></div>
        <ol className="connectionSteps">
          <li><b>1</b><span>Create a free account at <a className="connectionLink" href="https://resend.com" target="_blank" rel="noreferrer">resend.com</a> and verify your sending domain.</span></li>
          <li><b>2</b><span>Create an API key with <b>Sending access</b> only.</span></li>
          <li><b>3</b><span>In <a className="connectionLink" href={secrets} target="_blank" rel="noreferrer">Supabase secrets</a> add <code>RESEND_API_KEY</code>, <code>EMAIL_FROM</code> (for example <code>Indoor Golf Solutions &lt;quotes@yourdomain.com&gt;</code>) and <code>APP_URL</code> (this site&apos;s address).</span></li>
        </ol>
      </section>
    </div>
    <section className="panel connectionGuide"><p className="eyebrow">NOTE</p><h2>Nothing sends without your approval</h2><p>Proposals and questionnaires are emailed only after an operator confirms. These features stay inactive until the secrets above are set.</p></section>
  </div>;
}
