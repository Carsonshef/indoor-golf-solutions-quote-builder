import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { encryptPassword, requireTeamUser, sendGmailHtml, validMailbox, verifyGmail } from "../_shared/gmail.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const user = await requireTeamUser(request);
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await request.json();
    const { data: mailbox } = await service.from("user_mailboxes").select("email,encrypted_password,iv").eq("user_id", user.id).maybeSingle();
    if (body.action === "get") return json({ email: mailbox?.email || "", connected: Boolean(mailbox) });
    if (body.action === "disconnect") { await service.from("user_mailboxes").delete().eq("user_id", user.id); return json({ email: "", connected: false }); }
    if (body.action === "save") {
      const email = String(body.email || "").trim().toLowerCase(), password = String(body.appPassword || "").replace(/\s+/g, "");
      if (!validMailbox(email) || password.length < 12 || password.length > 128) return json({ error: "Enter a Gmail or Google Workspace mailbox and its dedicated App Password." }, 400);
      await verifyGmail(email, password);
      const encrypted = await encryptPassword(password);
      const { error } = await service.from("user_mailboxes").upsert({ user_id: user.id, email, ...encrypted, updated_at: new Date().toISOString() });
      if (error) throw error;
      return json({ email, connected: true });
    }
    if (body.action === "test") {
      if (!mailbox) return json({ error: "Connect your Gmail mailbox first." }, 400);
      await sendGmailHtml(mailbox, mailbox.email, "Indoor Golf Solutions Gmail test", "<p>Your Gmail connection is ready to send Indoor Golf Solutions proposals.</p>");
      return json({ ok: true, message: `Test email sent to ${mailbox.email}.` });
    }
    return json({ error: "Unknown email action." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update your Gmail connection.";
    const status = /Sign in|required|approved|active/.test(message) ? 403 : /Gmail rejected|mailbox|App Password/.test(message) ? 400 : 500;
    return json({ error: message }, status);
  }
});
