"use client";

import { createBlankCustomerProject, createRoomConcept, deleteCloudProject, recommendations, saveCloudProject, sendCloudProposal, submitQuestionnaire } from "./cloud-projects";
import { Project } from "./types";

let installed = false;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Bridges the former local API calls while this static site talks directly to Supabase. */
export function installStaticApiShim() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof Request ? input.url : input.toString();
    if (!url.startsWith("/api/")) return nativeFetch(input, init);
    try {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (url === "/api/projects" && init?.method === "POST") {
        const inviteToken = new URLSearchParams(window.location.search).get("invite");
        if (inviteToken) return json({ id: "questionnaire", revision: 0 });
        return json(await createBlankCustomerProject(body.customerName, body.email));
      }
      if (url === "/api/recommend" && init?.method === "POST") return json({ configurations: recommendations(body.intake || {}) });
      if (url === "/api/room-concept" && init?.method === "POST") { const result = await createRoomConcept(body.image, body.comment || ""); return json({ image: result.conceptUrl, sourceUrl: result.sourceUrl, sourcePath: result.sourcePath, conceptPath: result.conceptPath }); }
      const project = url.match(/^\/api\/projects\/([^/]+)$/);
      if (project && init?.method === "PUT") {
        const inviteToken = new URLSearchParams(window.location.search).get("invite");
        if (project[1] === "questionnaire" && inviteToken) return json(await submitQuestionnaire(inviteToken, body as Project));
        return json(await saveCloudProject(body as Project));
      }
      if (project && init?.method === "DELETE") { await deleteCloudProject(project[1]); return new Response(null, { status: 204 }); }
      const send = url.match(/^\/api\/projects\/([^/]+)\/send$/);
      if (send && init?.method === "POST") return json(await sendCloudProposal({ ...body.project, id: send[1] } as Project, body.configuration));
      return json({ error: "This endpoint is not available in the static site." }, 404);
    } catch (error) { return json({ error: error instanceof Error ? error.message : "Cloud request failed." }, 500); }
  };
}
