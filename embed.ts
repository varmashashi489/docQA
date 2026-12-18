import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    // Act as the signed-in user, so row-level security applies
    const auth = req.headers.get("Authorization") ?? "";
    const db = createClient(Deno.env.get("SUPABASE_URL")!, req.headers.get("apikey")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: { user } } = await db.auth.getUser(auth.replace("Bearer ", ""));
    if (!user) return reply({ error: "Not signed in" }, 401);

    const { document_id, chunks } = await req.json();
    if (!document_id || !Array.isArray(chunks) || !chunks.length || chunks.length > 50) {
      return reply({ error: "Send between 1 and 50 chunks" }, 400);
    }

    const model = "models/gemini-embedding-2";
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/${model}:batchEmbedContents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": Deno.env.get("GEMINI_API_KEY")! },
      body: JSON.stringify({
        requests: chunks.map((c: { content: string }) => ({
          model,
          content: { parts: [{ text: `title: none | text: ${c.content}` }] },
          outputDimensionality: 768,
        })),
      }),
    });
    const data = await res.json();
    if (!res.ok) return reply({ error: data.error?.message ?? "Gemini request failed" }, 502);

    const rows = chunks.map((c: { page: number; content: string }, i: number) => ({
      document_id,
      page: c.page,
      content: c.content,
      embedding: JSON.stringify(data.embeddings[i].values),
    }));
    const { error } = await db.from("chunks").insert(rows);
    if (error) return reply({ error: error.message }, 400);
    return reply({ saved: rows.length });
  } catch (err) {
    return reply({ error: (err as Error).message }, 500);
  }
});
