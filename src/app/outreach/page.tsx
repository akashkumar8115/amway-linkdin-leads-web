"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000";
const workflowMeta = [
  { key: "connection_requests", label: "Connection requests", description: "Prepare connection request notes for selected prospects." },
  { key: "existing_connections", label: "Existing connections", description: "Prepare message drafts for people already connected to you." },
  { key: "accepted_connection_openers", label: "Newly accepted connections", description: "Prepare an opening message after you manually record that a request was accepted." },
  { key: "replies_followups", label: "Replies & follow-ups", description: "Prepare a response or follow-up draft when you manually log a reply or follow-up need." },
] as const;
type WorkflowKey = typeof workflowMeta[number]["key"];
type Campaign = { id: string; name: string };
type Workspace = { id: string; name: string };
type Contact = { id: string; full_name: string; company: string; current_role: string; profile_url: string };
type Draft = { id: string; contact_id: string; workflow: WorkflowKey; body: string; status: string; created_at: string };
type Settings = { workflows: Record<WorkflowKey, boolean>; approval_mode: "every" };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  if (!response.ok) throw new Error(await response.text() || `Request failed: ${response.status}`);
  return response.json() as Promise<T>;
}

export default function OutreachPage() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [contactId, setContactId] = useState("");
  const [workflow, setWorkflow] = useState<WorkflowKey>("connection_requests");
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const loadCampaignData = useCallback(async () => {
    if (!campaignId) { setSettings(null); setDrafts([]); return; }
    try {
      const [config, queue] = await Promise.all([
        api<Settings>(`/api/v1/campaigns/${campaignId}/outreach-settings`),
        api<Draft[]>(`/api/v1/campaigns/${campaignId}/outreach-drafts`),
      ]);
      setSettings(config); setDrafts(queue);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not load campaign workflows."); }
  }, [campaignId]);

  useEffect(() => {
    void (async () => {
      try {
        const ws = await api<Workspace[]>("/api/v1/workspaces");
        setWorkspaces(ws);
        const selected = ws[0]?.id ?? "";
        setWorkspaceId(selected);
        if (selected) {
          const cs = await api<Campaign[]>(`/api/v1/campaigns?workspace_id=${encodeURIComponent(selected)}`);
          setCampaigns(cs); setCampaignId(cs[0]?.id ?? "");
        }
      } catch (error) { setNotice(error instanceof Error ? error.message : "Could not load workspaces."); }
    })();
  }, []);

  useEffect(() => {
    if (!workspaceId) { setCampaigns([]); setCampaignId(""); setContacts([]); return; }
    void (async () => {
      try {
        const [cs, people] = await Promise.all([
          api<Campaign[]>(`/api/v1/campaigns?workspace_id=${encodeURIComponent(workspaceId)}`),
          api<Contact[]>(`/api/v1/contacts?workspace_id=${encodeURIComponent(workspaceId)}`),
        ]);
        setCampaigns(cs); setContacts(people);
        setCampaignId((current) => cs.some((item) => item.id === current) ? current : (cs[0]?.id ?? ""));
      } catch (error) { setNotice(error instanceof Error ? error.message : "Could not load campaign data."); }
    })();
  }, [workspaceId]);

  useEffect(() => { void loadCampaignData(); }, [loadCampaignData]);

  async function saveSettings(next: Settings) {
    setBusy(true);
    try {
      const saved = await api<Settings>(`/api/v1/campaigns/${campaignId}/outreach-settings`, {
        method: "PUT", body: JSON.stringify({ workflows: next.workflows, approval_mode: "every" }),
      });
      setSettings(saved); setNotice("Campaign workflow settings saved.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save settings."); }
    finally { setBusy(false); }
  }

  async function createDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!campaignId || !contactId || !body.trim()) return;
    setBusy(true);
    try {
      await api(`/api/v1/campaigns/${campaignId}/outreach-drafts`, {
        method: "POST", body: JSON.stringify({ contact_id: contactId, workflow, body: body.trim() }),
      });
      setBody(""); await loadCampaignData(); setNotice("Draft saved in Pending approval. No LinkedIn action was taken.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not create draft."); }
    finally { setBusy(false); }
  }

  async function draftAction(id: string, action: "approve" | "record-manual-action" | "dismiss") {
    setBusy(true);
    try {
      await api(`/api/v1/outreach-drafts/${id}/${action}`, { method: "POST" });
      await loadCampaignData();
      setNotice(action === "approve" ? "Draft approved. Perform the action manually in LinkedIn." : action === "record-manual-action" ? "Manual completion recorded." : "Draft dismissed.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Draft update failed."); }
    finally { setBusy(false); }
  }

  const activeContacts = contacts.filter((person) => {
    const selected = campaigns.find((item) => item.id === campaignId);
    return Boolean(selected) && (person as Contact & { campaign_id?: string }).campaign_id === campaignId;
  });

  return <main className="min-h-screen bg-slate-950 px-5 py-8 text-slate-100 sm:px-8"><div className="mx-auto max-w-6xl space-y-7">
    <header className="space-y-2"><Link href="/" className="text-sm text-cyan-300">← Dashboard</Link><p className="pt-3 text-xs font-semibold uppercase tracking-[.2em] text-cyan-300">PHASE 5 · MANUAL OUTREACH</p><h1 className="text-3xl font-semibold">Campaign outreach workflows</h1><p className="text-sm text-slate-400">Each workflow is optional and independent. Every draft requires your approval.</p></header>
    {notice && <div role="status" className="rounded-xl border border-amber-300/20 bg-amber-300/10 p-3 text-sm text-amber-100">{notice}</div>}
    <section className="grid gap-3 rounded-2xl border border-white/10 bg-white/[.04] p-5 sm:grid-cols-2">
      <label className="grid gap-2 text-sm text-slate-300">Workspace<select value={workspaceId} onChange={(e) => setWorkspaceId(e.target.value)} className="rounded-xl border border-white/10 bg-slate-900 p-3">{workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
      <label className="grid gap-2 text-sm text-slate-300">Campaign<select value={campaignId} onChange={(e) => setCampaignId(e.target.value)} className="rounded-xl border border-white/10 bg-slate-900 p-3">{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-300/20 bg-cyan-300/5 p-3"><span className="text-sm">Approval mode</span><strong className="text-sm text-cyan-200">Every draft · required</strong></div>
    </section>
    {settings && campaignId ? <>
      <section className="grid gap-3 md:grid-cols-2">
        {workflowMeta.map((item) => <label key={item.key} className="flex cursor-pointer gap-3 rounded-2xl border border-white/10 bg-white/[.04] p-5">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-cyan-300" checked={settings.workflows[item.key]} disabled={busy} onChange={(e) => void saveSettings({ ...settings, workflows: { ...settings.workflows, [item.key]: e.target.checked } })} />
          <span><strong className="text-sm">{item.label}</strong><span className="mt-1 block text-sm leading-5 text-slate-400">{item.description}</span><span className="mt-2 inline-block text-xs text-slate-500">{settings.workflows[item.key] ? "Enabled for this campaign" : "Disabled for this campaign"}</span></span>
        </label>)}
      </section>
      <section className="rounded-2xl border border-white/10 bg-white/[.04] p-5">
        <h2 className="text-lg font-semibold">Create a message draft</h2><p className="mt-1 text-sm text-slate-400">Choose the relevant workflow and write or paste a draft. It will wait for your approval.</p>
        <form onSubmit={createDraft} className="mt-4 grid gap-3">
          <select value={workflow} onChange={(e) => setWorkflow(e.target.value as WorkflowKey)} className="rounded-xl border border-white/10 bg-slate-900 p-3">{workflowMeta.filter((item) => settings.workflows[item.key]).map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select>
          <select required value={contactId} onChange={(e) => setContactId(e.target.value)} className="rounded-xl border border-white/10 bg-slate-900 p-3"><option value="">Select contact</option>{contacts.filter((p) => (p as Contact & { campaign_id?: string }).campaign_id === campaignId).map((p) => <option key={p.id} value={p.id}>{p.full_name}{p.company ? ` · ${p.company}` : ""}</option>)}</select>
          <textarea required rows={4} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a personalised draft..." className="rounded-xl border border-white/10 bg-slate-900 p-3 text-sm" />
          <button disabled={busy || !contactId || !body.trim() || !settings.workflows[workflow]} className="w-fit rounded-xl bg-cyan-300 px-4 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40">Save for approval</button>
        </form>
      </section>
      <section className="space-y-3"><div><h2 className="text-lg font-semibold">Draft queue</h2><p className="text-sm text-slate-400">{drafts.length} saved drafts · filter by workflow in the campaign view later</p></div>
        {drafts.map((draft) => <article key={draft.id} className="rounded-2xl border border-white/10 bg-white/[.04] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{workflowMeta.find((item) => item.key === draft.workflow)?.label}</p><p className="text-xs text-slate-500">Contact: {contacts.find((p) => p.id === draft.contact_id)?.full_name ?? draft.contact_id}</p></div><span className="rounded-full border border-white/10 px-3 py-1 text-xs">{draft.status.replaceAll("_", " ")}</span></div>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">{draft.body}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {draft.status === "pending_approval" && <><button disabled={busy} onClick={() => void draftAction(draft.id, "approve")} className="rounded-lg bg-cyan-300 px-3 py-2 text-xs font-semibold text-slate-950">Approve draft</button><button disabled={busy} onClick={() => void draftAction(draft.id, "dismiss")} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Dismiss</button></>}
            {draft.status === "approved" && <button disabled={busy} onClick={() => void draftAction(draft.id, "record-manual-action")} className="rounded-lg border border-emerald-300/30 px-3 py-2 text-xs text-emerald-200">I completed this manually in LinkedIn</button>}
          </div>
          {draft.status === "approved" && <p className="mt-3 text-xs text-amber-200">Approved is not sent. Open LinkedIn and perform the action yourself.</p>}
        </article>)}
        {drafts.length === 0 && <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-500">No drafts for this campaign yet.</p>}
      </section>
    </> : <p className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-400">Create or select a campaign to configure its outreach workflows.</p>}
  </div></main>;
}
