"use client";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
type Workspace = { id: string; name: string; description: string; status: string };
type Campaign = { id: string; name: string; objective: string; status: string; daily_review_target: number };
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000";

export default function Home() {
  const [apiState, setApiState] = useState<"checking" | "online" | "offline">("checking");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedWorkspace, setSelectedWorkspace] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [workspaceDescription, setWorkspaceDescription] = useState("");
  const [campaignName, setCampaignName] = useState("");
  const [target, setTarget] = useState(12);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [healthResponse, workspaceResponse] = await Promise.all([
        fetch(`${API_BASE}/health`, { cache: "no-store" }),
        fetch(`${API_BASE}/api/v1/workspaces`, { cache: "no-store" }),
      ]);
      if (!healthResponse.ok || !workspaceResponse.ok) throw new Error("API unavailable");
      const data = (await workspaceResponse.json()) as Workspace[];
      setWorkspaces(data);
      setSelectedWorkspace((current) => current && data.some((item) => item.id === current) ? current : (data[0]?.id ?? ""));
      setApiState("online");
      setNotice("");
    } catch {
      setApiState("offline");
      setNotice("Backend not reachable. Start FastAPI on 127.0.0.1:8000 and refresh.");
    }
  }, []);

  const loadCampaigns = useCallback(async () => {
    if (!selectedWorkspace) { setCampaigns([]); return; }
    try {
      const response = await fetch(`${API_BASE}/api/v1/campaigns?workspace_id=${encodeURIComponent(selectedWorkspace)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Campaign load failed");
      setCampaigns((await response.json()) as Campaign[]);
    } catch { setNotice("Campaign list could not be loaded. Check the backend connection."); }
  }, [selectedWorkspace]);

  useEffect(() => { void loadData(); }, [loadData]);
  useEffect(() => { void loadCampaigns(); }, [loadCampaigns]);

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceName.trim()) return;
    setBusy(true);
    try {
      const response = await fetch(`${API_BASE}/api/v1/workspaces`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: workspaceName.trim(), description: workspaceDescription }),
      });
      if (!response.ok) throw new Error("Create failed");
      const created = (await response.json()) as Workspace;
      setWorkspaceName(""); setWorkspaceDescription("");
      await loadData(); setSelectedWorkspace(created.id); setNotice("Workspace created.");
    } catch { setNotice("Workspace could not be created. Check the API and try again."); }
    finally { setBusy(false); }
  }

  async function createCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedWorkspace || !campaignName.trim()) return;
    setBusy(true);
    try {
      const response = await fetch(`${API_BASE}/api/v1/campaigns`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspace_id: selectedWorkspace, name: campaignName.trim(), objective: "professional_networking", daily_review_target: target, configuration: { qualification_rules: [], external_actions: "manual_only" } }),
      });
      if (!response.ok) throw new Error("Create failed");
      setCampaignName(""); await loadCampaigns(); setNotice("Campaign saved as draft.");
    } catch { setNotice("Campaign could not be saved. Verify the selected workspace."); }
    finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-slate-950 text-slate-100">
    <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-8 sm:px-8">
      <header className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center">
        <div><p className="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-300">Personal workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Network Control Center</h1><p className="mt-2 max-w-2xl text-sm text-slate-400">Manage workspaces, campaigns, contacts and conversation workflows from one place.</p></div>
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm"><span className={`h-2.5 w-2.5 rounded-full ${apiState === "online" ? "bg-emerald-400" : apiState === "offline" ? "bg-rose-400" : "bg-amber-300"}`} />API {apiState}<button onClick={() => void loadData()} className="ml-2 text-cyan-300 hover:text-cyan-200">Refresh</button></div>
      </header>
      {notice && <div role="status" className="rounded-xl border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">{notice}</div>}
      <section className="grid gap-4 sm:grid-cols-3">
        {[["Workspaces", String(workspaces.length), "Separate projects and companies"], ["Campaigns", String(campaigns.length), "Draft campaigns in this workspace"], ["External actions", "Manual", "Review and perform actions yourself"]].map(([label, value, hint]) => <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-sm text-slate-400">{label}</p><p className="mt-3 text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-slate-500">{hint}</p></div>)}
      </section>
      <section className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><h2 className="text-lg font-semibold">Create workspace</h2><p className="mt-1 text-sm text-slate-400">Examples: Amway, SKDS, INTOPIE or Personal.</p>
          <form onSubmit={createWorkspace} className="mt-5 flex flex-col gap-3">
            <label className="text-sm text-slate-300">Workspace name<input value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} required maxLength={100} placeholder="e.g. SKDS Growth" className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 outline-none ring-cyan-400/40 placeholder:text-slate-600 focus:ring-2" /></label>
            <label className="text-sm text-slate-300">Description<textarea value={workspaceDescription} onChange={(e) => setWorkspaceDescription(e.target.value)} maxLength={1000} rows={3} placeholder="What is this workspace used for?" className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 outline-none ring-cyan-400/40 placeholder:text-slate-600 focus:ring-2" /></label>
            <button disabled={busy || apiState !== "online"} className="rounded-xl bg-cyan-300 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-40">Create workspace</button>
          </form>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="text-lg font-semibold">Campaigns</h2><p className="mt-1 text-sm text-slate-400">Create a draft; dynamic criteria arrive in the next phase.</p></div>
            <select value={selectedWorkspace} onChange={(e) => setSelectedWorkspace(e.target.value)} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-cyan-400/40"><option value="">Select workspace</option>{workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
          </div>
          <form onSubmit={createCampaign} className="mt-5 grid gap-3 sm:grid-cols-[1fr_130px_auto] sm:items-end">
            <label className="text-sm text-slate-300">Campaign name<input value={campaignName} onChange={(e) => setCampaignName(e.target.value)} required maxLength={120} placeholder="Technology professionals" className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 outline-none ring-cyan-400/40 placeholder:text-slate-600 focus:ring-2" /></label>
            <label className="text-sm text-slate-300">Review target<input type="number" min={1} max={500} value={target} onChange={(e) => setTarget(Number(e.target.value))} className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 outline-none focus:ring-2 focus:ring-cyan-400/40" /></label>
            <button disabled={busy || !selectedWorkspace || apiState !== "online"} className="rounded-xl border border-cyan-300/40 px-4 py-2.5 text-sm font-semibold text-cyan-200 hover:bg-cyan-300/10 disabled:cursor-not-allowed disabled:opacity-40">Save draft</button>
          </form>
          <div className="mt-6 space-y-2">{campaigns.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-slate-500">No campaigns in this workspace yet.</p> : campaigns.map((c) => <div key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/70 px-4 py-3"><div><p className="font-medium">{c.name}</p><p className="mt-1 text-xs text-slate-500">{c.objective.replaceAll("_", " ")} · target {c.daily_review_target}</p></div><span className="rounded-full bg-amber-300/10 px-3 py-1 text-xs text-amber-200">{c.status}</span></div>)}</div>
        </div>
      </section>
      <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><h2 className="font-semibold">Workflow status</h2><div className="mt-4 grid gap-3 sm:grid-cols-4">{["Discover & review", "Qualify contacts", "Prepare conversation drafts", "You approve and act"].map((step, i) => <div key={step} className="rounded-xl bg-slate-900/80 p-4"><p className="text-xs text-cyan-300">STEP 0{i + 1}</p><p className="mt-2 text-sm font-medium">{step}</p></div>)}</div><p className="mt-4 text-xs leading-5 text-slate-500">This initial dashboard manages local configuration only. LinkedIn actions remain user-controlled; no background sending or bot-detection evasion is provided.</p></section>
    </div>
  </main>;
}
