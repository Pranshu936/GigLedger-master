import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function jsonResponse(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization) return jsonResponse({ error: "Sign in before deleting your account." }, 401);

  let payload: { confirm?: boolean };
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: "A confirmation payload is required." }, 400);
  }
  if (payload.confirm !== true) return jsonResponse({ error: "Account deletion was not confirmed." }, 400);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: "The account deletion function is not configured." }, 500);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return jsonResponse({ error: "Your session is invalid or expired." }, 401);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const bucket = admin.storage.from("gigledger-receipts");
  const paths: string[] = [];

  async function collectFiles(prefix: string) {
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await bucket.list(prefix, { limit: 100, offset });
      if (error) throw error;
      for (const entry of data) {
        const path = `${prefix}/${entry.name}`;
        if (entry.id) paths.push(path);
        else await collectFiles(path);
      }
      if (data.length < 100) break;
    }
  }

  try {
    await collectFiles(userData.user.id);
    for (let index = 0; index < paths.length; index += 100) {
      const { error } = await bucket.remove(paths.slice(index, index + 100));
      if (error) throw error;
    }
  } catch (error) {
    console.error("Could not remove account receipt files before deletion.", error);
    return jsonResponse({ error: "Could not safely remove stored receipt files. The account was not deleted." }, 500);
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userData.user.id);
  if (deleteError) {
    console.error("Could not delete the authenticated account.", deleteError);
    return jsonResponse({ error: "Could not delete the account. Contact the project administrator." }, 500);
  }

  return jsonResponse({ success: true }, 200);
});
