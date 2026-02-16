import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";
import { fetchReadableText } from "@/lib/webExtract";
import { openai } from "@/lib/openai";
import { buildAuditPrompt } from "@/lib/prompts";
import { AuditOutputSchema } from "@/lib/schemas";

export const runtime = "nodejs";

function jsonSchemaForAuditOutput() {
  // Minimal JSON Schema matching our Zod structure.
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      category_slide: {
        type: "object",
        additionalProperties: false,
        properties: {
          messaging_norms: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
          offer_norms: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
          expression_norms: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
          homogeneity_statements: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
        },
        required: ["messaging_norms", "offer_norms", "expression_norms", "homogeneity_statements"]
      },
      client_vs_category_slide: {
        type: "object",
        additionalProperties: false,
        properties: {
          match: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
          deviate: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
          unclear: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
        },
        required: ["match", "deviate", "unclear"]
      },
      implications_slide: {
        type: "object",
        additionalProperties: false,
        properties: {
          brand_development: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 5 },
          design_development: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 5 },
        },
        required: ["brand_development", "design_development"]
      }
    },
    required: ["category_slide", "client_vs_category_slide", "implications_slide"]
  };
}

export async function POST(req: Request) {
  const sb = supabaseServer();
  const { projectId, includedSourceIds } = await req.json();

  if (!projectId || !Array.isArray(includedSourceIds)) {
    return NextResponse.json({ error: "Missing projectId or includedSourceIds" }, { status: 400 });
  }

  // Create run
  const { data: run, error: runErr } = await sb
    .from("audit_runs")
    .insert({ project_id: projectId, status: "queued", progress: "queued", included_source_ids: includedSourceIds })
    .select("*")
    .single();

  if (runErr || !run) return NextResponse.json({ error: runErr?.message || "Failed to create run" }, { status: 500 });

  const runId = (run as any).id as string;

  try {
    await sb.from("audit_runs").update({ status: "running", progress: "loading project…" }).eq("id", runId);

    const { data: brands, error: bErr } = await sb.from("brands").select("*").eq("project_id", projectId);
    if (bErr || !brands?.length) throw new Error("No brands found");

    const client = brands.find((b: any) => b.role === "client");
    if (!client) throw new Error("No client brand set (role=client)");

    const brandIds = brands.map((b: any) => b.id);
    await sb.from("audit_runs").update({ progress: "loading sources…" }).eq("id", runId);

    const { data: sources, error: sErr } = await sb.from("sources").select("*").in("brand_id", brandIds);
    if (sErr) throw sErr;

    const { data: factsRows, error: fErr } = await sb.from("brand_facts").select("*").in("brand_id", brandIds);
    if (fErr) throw fErr;

    const factsMap = new Map<string, any>();
    (factsRows || []).forEach((r: any) => factsMap.set(r.brand_id, r));

    // Build per-brand context
    await sb.from("audit_runs").update({ progress: "fetching website text (optional)…" }).eq("id", runId);

    const includedSet = new Set<string>(includedSourceIds);

    const brandContexts = [];
    for (const b of brands as any[]) {
      const bSources = (sources || []).filter((s: any) => s.brand_id === b.id && includedSet.has(s.id));
      const websiteSources = bSources.filter((s: any) => s.type === "website" && s.url);
      const socialSources = bSources.filter((s: any) => s.type === "social" && s.url);

      // MVP: fetch only first website source
      let websiteText: string | undefined = undefined;
      if (websiteSources.length) {
        try {
          const { text } = await fetchReadableText(websiteSources[0].url);
          websiteText = text;
        } catch {
          websiteText = undefined;
        }
      }

      const fx = factsMap.get(b.id) || { what_they_claim:"", proof_signals:"", primary_cta:"", design_signals:"" };

      brandContexts.push({
        name: b.name,
        role: b.role,
        tag: b.tag,
        websiteText,
        socialLinks: socialSources.map((s:any)=>s.url),
        facts: {
          what_they_claim: fx.what_they_claim || "",
          proof_signals: fx.proof_signals || "",
          primary_cta: fx.primary_cta || "",
          design_signals: fx.design_signals || ""
        }
      });
    }

    await sb.from("audit_runs").update({ progress: "calling AI for audit analysis…" }).eq("id", runId);

    const prompt = buildAuditPrompt({ clientBrandName: client.name, brands: brandContexts as any });

    const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";

    const resp = await openai.responses.create({
      model,
      input: [
        { role: "developer", type: "message", content: "You produce strictly valid JSON matching the provided schema. No extra keys." },
        { role: "user", type: "message", content: prompt }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "audit_output",
          strict: true,
          schema: jsonSchemaForAuditOutput()
        },
        verbosity: "low"
      }
    });

    // The SDK returns output_text for text responses; for json_schema, it will still be in text.
    const outputText = (resp as any).output_text as string | undefined;
    if (!outputText) throw new Error("No output_text from model");

    let parsed: any;
    try {
      parsed = JSON.parse(outputText);
    } catch {
      throw new Error("Model output was not JSON");
    }

    const validated = AuditOutputSchema.parse(parsed);

    await sb.from("audit_outputs").upsert({ run_id: runId, output: validated });
    await sb.from("audit_runs").update({ status: "completed", progress: "completed", completed_at: new Date().toISOString() }).eq("id", runId);

    return NextResponse.json({ runId }, { status: 200 });
  } catch (e: any) {
    await sb.from("audit_runs").update({ status: "failed", progress: "failed", error: e?.message || String(e) }).eq("id", runId);
    return NextResponse.json({ error: e?.message || "Run failed", runId }, { status: 500 });
  }
}
