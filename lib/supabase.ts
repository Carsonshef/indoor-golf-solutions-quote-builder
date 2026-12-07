import { createClient, SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigured = Boolean(url && key);

let client: SupabaseClient | undefined;

export function supabase() {
  if (!url || !key) {
    throw new Error("This site is not connected yet. Add the two NEXT_PUBLIC_SUPABASE values in the GitHub Pages workflow secrets, then publish again.");
  }
  client ??= createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}

export async function ensureAnonymousSession() {
  const client = supabase();
  const { data: existing } = await client.auth.getSession();
  if (existing.session) return existing.session;
  const { data, error } = await client.auth.signInAnonymously();
  if (error || !data.session) throw error || new Error("Could not start a secure customer session.");
  return data.session;
}

export async function signedRoomImage(path?: string) {
  if (!path) return "";
  const { data, error } = await supabase().storage.from("room-images").createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}
