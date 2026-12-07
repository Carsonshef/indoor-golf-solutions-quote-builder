"use client";

import { createBlankCustomerProject, createRoomConcept, submitQuestionnaire } from "./cloud-projects";
import { Project } from "./types";

let installed = false;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Lets the customer form keep its simple fetch("/api/...") calls while the static site talks directly to Supabase. */
export function installStaticApiShim() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof Request ? input.url : input.toString();
    if (!url.startsWith("/api/")) return nativeFetch(input, init);
    try {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const inviteToken = new URLSearchParams(window.location.search).get("invite");
      if (url === "/api/projects" && init?.method === "POST") return json(inviteToken ? { id: "questionnaire", revision: 0 } : await createBlankCustomerProject(body.customerName, body.email));
      if (url === "/api/room-concept" && init?.method === "POST") { const r = await createRoomConcept(body.image, body.comment || ""); return json({ image: r.conceptUrl, sourceUrl: r.sourceUrl, sourcePath: r.sourcePath, conceptPath: r.conceptPath }); }
      const project = url.match(/^\/api\/projects\/([^/]+)$/);
      if (project && init?.method === "PUT" && inviteToken) return json(await submitQuestionnaire(inviteToken, body as Project));
      return json({ error: "This endpoint is not available." }, 404);
    } catch (error) { return json({ error: error instanceof Error ? error.message : "Cloud request failed." }, 500); }
  };
}
