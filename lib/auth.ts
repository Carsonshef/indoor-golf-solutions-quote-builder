export type Credentials = { email: string; password: string };
type LocationLike = Pick<Location, "href" | "search" | "hash">;

// Read values from the form that was actually submitted. Browser password managers
// are not required to dispatch React change events when they fill a form.
export function credentialsFromForm(formData: FormData): Credentials {
  return {
    email: String(formData.get("email") || "").trim(),
    // Passwords are intentionally neither trimmed nor normalized.
    password: String(formData.get("password") || ""),
  };
}

export function isPasswordSetupLink(location: LocationLike): boolean {
  const query = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const type = query.get("type") || hash.get("type");
  return type === "recovery" || type === "invite";
}

export function recoveryRedirectUrl(location: LocationLike): string {
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  return url.toString();
}
