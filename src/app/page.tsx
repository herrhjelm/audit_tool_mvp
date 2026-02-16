"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Project = { id: string; name: string; created_at: string };

export default function HomePage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState("");

  async function load() {
    const { data, error } = await supabase.from("projects").select("*").order("created_at", { ascending: false });
    if (!error && data) setProjects(data);
  }

  useEffect(() => { load(); }, []);

  async function createProject() {
    if (!name.trim()) return;
    await supabase.from("projects").insert({ name: name.trim() });
    setName("");
    await load();
  }

  return (
    <div className="card">
      <h1>Projects</h1>
      <div className="row" style={{alignItems:"end"}}>
        <div style={{flex:1, minWidth:240}}>
          <label><small className="muted">Project name</small></label>
          <input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g., Client X – Category audit" />
        </div>
        <div>
          <button onClick={createProject}>Create</button>
        </div>
      </div>

      <hr />

      {projects.length === 0 ? (
        <small className="muted">No projects yet.</small>
      ) : (
        <div style={{display:"grid", gap:10}}>
          {projects.map(p => (
            <a key={p.id} className="card" href={`/project/${p.id}`}>
              <div style={{display:"flex", justifyContent:"space-between", gap:12}}>
                <div>
                  <strong>{p.name}</strong><br/>
                  <small className="muted">{new Date(p.created_at).toLocaleString()}</small>
                </div>
                <span className="badge">Open</span>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
