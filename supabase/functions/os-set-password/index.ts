import { createClient } from "https://esm.sh/@supabase/supabase-js@2.97.0";

/**
 * TechFlow OS sets a team member's password here (17/12/2026): "Forgot password" and "My password" in TechFlow OS.
 * The team's passwords live in this project, and they also open the wiki and TechFlow OS.
 * TechFlow OS has already proven who is asking (e-mailed link, or current password). Server to server only, no CORS:
 * the caller must hold the same shared secret as `os_member` (only its SHA-256 is stored, in private.os_link),
 * and only an active member can be changed.
 */
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { email, password, secret } = await req.json().catch(() => ({}));
    if (typeof email !== "string" || typeof password !== "string" || typeof secret !== "string" || !secret) {
      return json({ error: "Invalid request" }, 400);
    }
    if (password.length < 12 || password.length > 72) return json({ error: "Invalid password length" }, 400);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!);
    // Returns a row only when the secret is right; same answer for a wrong secret and an unknown member.
    const { data: member, error: memberError } = await anon.rpc("os_member", { p_email: email, p_secret: secret });
    if (memberError) throw memberError;
    if (!member?.[0]?.active) return json({ error: "Forbidden" }, 403);

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const wanted = email.trim().toLowerCase();
    const { data: profiles, error: profileError } = await admin.from("profiles").select("id, email").eq("is_active", true);
    if (profileError) throw profileError;
    const found = (profiles ?? []).filter((p) => (p.email ?? "").toLowerCase() === wanted);
    if (found.length !== 1) return json({ error: "Forbidden" }, 403);

    const { error } = await admin.auth.admin.updateUserById(found[0].id, { password, email_confirm: true });
    if (error) return json({ error: error.message }, 422);
    return json({ ok: true });
  } catch (e) {
    console.error("os-set-password", e instanceof Error ? e.message : e);
    return json({ error: "Server error" }, 500);
  }
});
