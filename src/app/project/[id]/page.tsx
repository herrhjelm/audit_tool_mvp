"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Brand = {
  id: string;
  project_id: string;
  name: string;
  website_url: string | null;
  role: "client" | "competitor";
  tag: "direct" | "peer" | "attention" | "best_in_class";
};

type Source = {
  id: string;
  brand_id: string;
  type: "website" | "social" | "file";
  title: string | null;
  url: string | null;
  file_path: string | null;
  include_default: boolean;
};

type Facts = {
  brand_id: string;
  what_they_claim: string;
  proof_signals: string;
  primary_cta: string;
  design_signals: string;
};

type Run = {
  id: string;
  status: "queued"|"running"|"completed"|"failed";
  progress: string;
  error: string | null;
  created_at: string;
};

export default function ProjectPage({ params }: { params: { id: string } }) {
  const projectId = params.id;

  const [brands, setBrands] = useState<Brand[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [facts, setFacts] = useState<Record<string, Facts>>({});
  const [runs, setRuns] = useState<Run[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [output, setOutput] = useState<any>(null);

  const [newBrand, setNewBrand] = useState({ name: "", website_url: "", role: "competitor" as const, tag: "peer" as const });

  async function loadAll() {
    const { data: b } = await supabase.from("brands").select("*").eq("project_id", projectId).order("created_at");
    setBrands((b || []) as any);

    const brandIds = (b || []).map((x:any)=>x.id);
    if (brandIds.length) {
      const { data: s } = await supabase.from("sources").select("*").in("brand_id", brandIds).order("created_at");
      setSources((s || []) as any);

      const { data: f } = await supabase.from("brand_facts").select("*").in("brand_id", brandIds);
      const map: Record<string, Facts> = {};
      (f || []).forEach((row:any)=> { map[row.brand_id]=row; });
      setFacts(map);
    } else {
      setSources([]);
      setFacts({});
    }

    const { data: r } = await supabase.from("audit_runs").select("*").eq("project_id", projectId).order("created_at", { ascending: false });
    setRuns((r || []) as any);
  }

  useEffect(() => { loadAll(); }, [projectId]);

  const clientBrand = useMemo(() => brands.find(b => b.role === "client") || null, [brands]);

  async function addBrand() {
    if (!newBrand.name.trim()) return;
    const { data, error } = await supabase.from("brands").insert({
      project_id: projectId,
      name: newBrand.name.trim(),
      website_url: newBrand.website_url.trim() || null,
      role: newBrand.role,
      tag: newBrand.tag
    }).select("*").single();

    if (!error && data) {
      // upsert blank facts
      await supabase.from("brand_facts").upsert({ brand_id: (data as any).id });
      // add website source if provided
      if (newBrand.website_url.trim()) {
        await supabase.from("sources").insert({
          brand_id: (data as any).id,
          type: "website",
          title: "Website",
          url: newBrand.website_url.trim(),
          include_default: true
        });
      }
      setNewBrand({ name: "", website_url: "", role: "competitor", tag: "peer" });
      await loadAll();
    }
  }

  async function addSocialSource(brandId: string, url: string) {
    if (!url.trim()) return;
    await supabase.from("sources").insert({
      brand_id: brandId,
      type: "social",
      title: "Social link",
      url: url.trim(),
      include_default: true
    });
    await loadAll();
  }

  async function uploadFile(brandId: string, file: File) {
    const path = `${brandId}/${Date.now()}-${file.name}`;
    const { error: upErr } = await supabase.storage.from("uploads").upload(path, file, { upsert: false });
    if (upErr) { alert(upErr.message); return; }
    await supabase.from("sources").insert({
      brand_id: brandId,
      type: "file",
      title: file.name,
      file_path: path,
      include_default: true
    });
    await loadAll();
  }

  async function saveFacts(brandId: string, next: Facts) {
    await supabase.from("brand_facts").upsert({
      brand_id: brandId,
      what_they_claim: next.what_they_claim,
      proof_signals: next.proof_signals,
      primary_cta: next.primary_cta,
      design_signals: next.design_signals
    });
    await loadAll();
  }

  async function startRun() {
    if (!clientBrand) { alert("Set one brand as role=client first."); return; }
    const included = sources.filter(s => s.include_default).map(s => s.id);
    const res = await fetch("/api/runs/start", {
      method: "POST",
      headers: { "content-type":"application/json" },
      body: JSON.stringify({ projectId, includedSourceIds: included })
    });
    const json = await res.json();
    if (!res.ok) { alert(json.error || "Failed"); return; }
    setActiveRunId(json.runId);
    setOutput(null);
    await loadAll();
  }

  // Poll active run
  useEffect(() => {
    if (!activeRunId) return;
    const t = setInterval(async () => {
      const { data: r } = await supabase.from("audit_runs").select("*").eq("id", activeRunId).single();
      if (!r) return;
      setRuns(prev => {
        const others = prev.filter(x => x.id !== r.id);
        return [r as any, ...others];
      });
      if ((r as any).status === "completed") {
        const { data: out } = await supabase.from("audit_outputs").select("*").eq("run_id", activeRunId).single();
        setOutput((out as any)?.output || null);
        setActiveRunId(null);
      }
      if ((r as any).status === "failed") setActiveRunId(null);
    }, 2000);
    return () => clearInterval(t);
  }, [activeRunId]);

  async function loadOutput(runId: string) {
    const { data: out } = await supabase.from("audit_outputs").select("*").eq("run_id", runId).single();
    setOutput((out as any)?.output || null);
  }

  return (
    <div style={{display:"grid", gap:16}}>
      <div className="card">
        <h1>Project</h1>
        <small className="muted">Add 4–10 brands, mark one as CLIENT, add optional sources and facts, then run.</small>
      </div>

      <div className="card">
        <h2>Add brand</h2>
        <div className="row">
          <div style={{flex:2, minWidth:220}}>
            <label><small className="muted">Brand name</small></label>
            <input value={newBrand.name} onChange={e=>setNewBrand(v=>({...v, name:e.target.value}))} />
          </div>
          <div style={{flex:2, minWidth:220}}>
            <label><small className="muted">Website URL (optional)</small></label>
            <input value={newBrand.website_url} onChange={e=>setNewBrand(v=>({...v, website_url:e.target.value}))} placeholder="https://example.com" />
          </div>
          <div style={{flex:1, minWidth:160}}>
            <label><small className="muted">Role</small></label>
            <select value={newBrand.role} onChange={e=>setNewBrand(v=>({...v, role:e.target.value as any}))}>
              <option value="competitor">Competitor</option>
              <option value="client">Client</option>
            </select>
          </div>
          <div style={{flex:1, minWidth:160}}>
            <label><small className="muted">Peer tag</small></label>
            <select value={newBrand.tag} onChange={e=>setNewBrand(v=>({...v, tag:e.target.value as any}))}>
              <option value="direct">Direct</option>
              <option value="peer">Peer</option>
              <option value="attention">Attention</option>
              <option value="best_in_class">Best-in-class</option>
            </select>
          </div>
          <div style={{alignSelf:"end"}}>
            <button onClick={addBrand}>Add</button>
          </div>
        </div>
      </div>

      <div className="card">
        <div style={{display:"flex", justifyContent:"space-between", alignItems:"center"}}>
          <h2>Brands ({brands.length})</h2>
          <button onClick={startRun} disabled={!brands.length || !clientBrand}>
            {activeRunId ? "Running…" : "Run audit analysis"}
          </button>
        </div>
        {!clientBrand && <small className="muted">Tip: set one brand as role=Client when adding.</small>}

        <hr />

        {brands.length === 0 ? <small className="muted">Add brands to begin.</small> : (
          <div style={{display:"grid", gap:12}}>
            {brands.map(b => {
              const bSources = sources.filter(s => s.brand_id === b.id);
              const f = facts[b.id] || { brand_id: b.id, what_they_claim:"", proof_signals:"", primary_cta:"", design_signals:"" };
              return (
                <div key={b.id} className="card">
                  <div style={{display:"flex", justifyContent:"space-between", gap:12}}>
                    <div>
                      <strong>{b.name}</strong>{" "}
                      <span className="badge">{b.role}</span>{" "}
                      <span className="badge">{b.tag}</span>
                      {b.website_url ? <div><small className="muted">{b.website_url}</small></div> : null}
                    </div>
                  </div>

                  <div className="row" style={{marginTop:12}}>
                    <div style={{flex:1, minWidth:260}}>
                      <h3>Brand facts (editable)</h3>
                      <small className="muted">These override or clarify what the AI sees.</small>
                      <div style={{display:"grid", gap:8, marginTop:8}}>
                        <textarea rows={2} value={f.what_they_claim} onChange={e=>setFacts(m=>({...m, [b.id]: {...f, what_they_claim:e.target.value}}))} placeholder="What they claim (positioning, promises)" />
                        <textarea rows={2} value={f.proof_signals} onChange={e=>setFacts(m=>({...m, [b.id]: {...f, proof_signals:e.target.value}}))} placeholder="Proof signals (logos, metrics, case studies)" />
                        <textarea rows={1} value={f.primary_cta} onChange={e=>setFacts(m=>({...m, [b.id]: {...f, primary_cta:e.target.value}}))} placeholder="Primary CTA (e.g., Book a demo)" />
                        <textarea rows={2} value={f.design_signals} onChange={e=>setFacts(m=>({...m, [b.id]: {...f, design_signals:e.target.value}}))} placeholder="Design signals (tone, motifs, layout patterns)" />
                        <div style={{display:"flex", gap:8}}>
                          <button className="secondary" onClick={()=>saveFacts(b.id, f)}>Save facts</button>
                        </div>
                      </div>
                    </div>

                    <div style={{flex:1, minWidth:260}}>
                      <h3>Sources (optional)</h3>
                      <small className="muted">Toggle included sources by setting Include default in DB (MVP UI keeps it always included).</small>

                      <div style={{display:"grid", gap:8, marginTop:8}}>
                        <form onSubmit={(e)=>{e.preventDefault(); const fd=new FormData(e.currentTarget); const u=String(fd.get("social")||""); addSocialSource(b.id, u); e.currentTarget.reset();}}>
                          <div className="row" style={{alignItems:"end"}}>
                            <div style={{flex:1}}>
                              <label><small className="muted">Add social link</small></label>
                              <input name="social" placeholder="LinkedIn/Instagram/YouTube URL" />
                            </div>
                            <div>
                              <button type="submit" className="secondary">Add</button>
                            </div>
                          </div>
                        </form>

                        <div>
                          <label><small className="muted">Upload file (PDF)</small></label>
                          <input type="file" accept="application/pdf" onChange={e=>{
                            const file=e.target.files?.[0];
                            if (file) uploadFile(b.id, file);
                          }} />
                        </div>

                        <div style={{display:"grid", gap:6}}>
                          {bSources.length === 0 ? <small className="muted">No sources yet.</small> : bSources.map(s => (
                            <div key={s.id} className="card" style={{padding:10}}>
                              <div style={{display:"flex", justifyContent:"space-between", gap:8}}>
                                <div>
                                  <span className="badge">{s.type}</span>{" "}
                                  <strong>{s.title || "Source"}</strong>
                                  {s.url ? <div><small className="muted">{s.url}</small></div> : null}
                                  {s.file_path ? <div><small className="muted">file: {s.file_path}</small></div> : null}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card">
        <h2>Runs</h2>
        {runs.length === 0 ? <small className="muted">No runs yet.</small> : (
          <div style={{display:"grid", gap:8}}>
            {runs.map(r => (
              <div key={r.id} className="card" style={{padding:12}}>
                <div style={{display:"flex", justifyContent:"space-between", gap:12, alignItems:"center"}}>
                  <div>
                    <strong>{new Date(r.created_at).toLocaleString()}</strong>{" "}
                    <span className="badge">{r.status}</span>
                    <div><small className="muted">{r.progress}</small></div>
                    {r.error ? <div><small style={{color:"#b91c1c"}}>{r.error}</small></div> : null}
                  </div>
                  <div style={{display:"flex", gap:8}}>
                    <button className="secondary" onClick={()=>loadOutput(r.id)} disabled={r.status!=="completed"}>Load output</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h2>Output</h2>
        {!output ? <small className="muted">Run an audit to see output here.</small> : (
          <div style={{display:"grid", gap:12}}>
            <div className="card">
              <h3>Slide 1 — Category</h3>
              <pre>{JSON.stringify(output.category_slide, null, 2)}</pre>
            </div>
            <div className="card">
              <h3>Slide 2 — Client vs Category</h3>
              <pre>{JSON.stringify(output.client_vs_category_slide, null, 2)}</pre>
            </div>
            <div className="card">
              <h3>Slide 3 — Implications</h3>
              <pre>{JSON.stringify(output.implications_slide, null, 2)}</pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
