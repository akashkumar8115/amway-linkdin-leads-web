"use client";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

type Workspace = { id: string; name: string; description: string; status: string };
type Account = { id: string; workspace_id: string; label: string; platform: string; profile_identifier: string; status: string };
type Campaign = { id: string; name: string; objective: string; status: string; daily_review_target: number };
type Rule = { id: string; campaign_id: string; field: string; operator: string; value: unknown; is_required: boolean; weight: number; is_enabled: boolean };
const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000";
const fieldOptions = [
  ["experience_months", "Experience (months)"], ["current_role", "Current role"],
  ["industry", "Industry"], ["skills", "Skills"], ["leadership_experience", "Leadership experience"],
  ["seniority", "Seniority"], ["location", "Location"], ["profile_keywords", "Profile keywords"],
  ["currently_employed", "Currently employed"], ["education", "Education"],
];
const operators = [
  ["greater_than_or_equal", "At least"], ["greater_than", "Greater than"],
  ["equals", "Equals"], ["contains", "Contains"], ["in", "Matches any of"],
  ["is_set", "Is available"], ["is_not_set", "Is missing"],
];

export default function Home() {
  const [apiState, setApiState] = useState<"checking" | "online" | "offline">("checking");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [workspaceDescription, setWorkspaceDescription] = useState("");
  const [accountLabel, setAccountLabel] = useState("");
  const [accountProfile, setAccountProfile] = useState("");
  const [campaignName, setCampaignName] = useState("");
  const [target, setTarget] = useState(12);
  const [ruleField, setRuleField] = useState("experience_months");
  const [ruleOperator, setRuleOperator] = useState("greater_than_or_equal");
  const [ruleValue, setRuleValue] = useState("12");
  const [ruleRequired, setRuleRequired] = useState(true);
  const [ruleWeight, setRuleWeight] = useState(5);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const request = useCallback(async (path: string, init?: RequestInit) => {
    const response = await fetch(`${API}${path}`, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(detail || `Request failed (${response.status})`);
    }
    if (response.status === 204) return null;
    return response.json();
  }, []);

  const loadBase = useCallback(async () => {
    try {
      const [health, ws] = await Promise.all([request("/health"), request("/api/v1/workspaces")]);
      if (!health) throw new Error("API unavailable");
      const list = ws as Workspace[];
      setWorkspaces(list);
      setWorkspaceId((current) => current && list.some((w) => w.id === current) ? current : (list[0]?.id ?? ""));
      setApiState("online");
      setNotice("");
    } catch {
      setApiState("offline");
      setNotice("Backend not reachable. Start FastAPI on 127.0.0.1:8000, then refresh.");
    }
  }, [request]);

  const loadWorkspaceData = useCallback(async () => {
    if (!workspaceId) { setAccounts([]); setCampaigns([]); setCampaignId(""); return; }
    try {
      const [a, c] = await Promise.all([
        request(`/api/v1/accounts?workspace_id=${encodeURIComponent(workspaceId)}`),
        request(`/api/v1/campaigns?workspace_id=${encodeURIComponent(workspaceId)}`),
      ]);
      setAccounts(a as Account[]);
      const list = c as Campaign[];
      setCampaigns(list);
      setCampaignId((current) => current && list.some((item) => item.id === current) ? current : (list[0]?.id ?? ""));
    } catch { setNotice("Could not load workspace accounts/campaigns."); }
  }, [request, workspaceId]);

  const loadRules = useCallback(async () => {
    if (!campaignId) { setRules([]); return; }
    try {
      setRules((await request(`/api/v1/campaigns/${campaignId}/qualification-rules`)) as Rule[]);
    } catch { setNotice("Could not load campaign qualification rules."); }
  }, [campaignId, request]);

  useEffect(() => { void loadBase(); }, [loadBase]);
  useEffect(() => { void loadWorkspaceData(); }, [loadWorkspaceData]);
  useEffect(() => { void loadRules(); }, [loadRules]);

  async function submitWorkspace(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true);
    try {
      await request("/api/v1/workspaces", { method: "POST", body: JSON.stringify({ name: workspaceName.trim(), description: workspaceDescription }) });
      setWorkspaceName(""); setWorkspaceDescription(""); await loadBase(); setNotice("Workspace created.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Workspace creation failed."); }
    finally { setBusy(false); }
  }

  async function submitAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!workspaceId) return; setBusy(true);
    try {
      await request("/api/v1/accounts", { method: "POST", body: JSON.stringify({ workspace_id: workspaceId, label: accountLabel.trim(), profile_identifier: accountProfile.trim(), platform: "linkedin", status: "not_connected" }) });
      setAccountLabel(""); setAccountProfile(""); await loadWorkspaceData(); setNotice("Account record added. Connect/session setup is a later phase.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Account creation failed."); }
    finally { setBusy(false); }
  }

  async function submitCampaign(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!workspaceId) return; setBusy(true);
    try {
      await request("/api/v1/campaigns", { method: "POST", body: JSON.stringify({ workspace_id: workspaceId, name: campaignName.trim(), objective: "professional_networking", daily_review_target: target, configuration: { external_actions: "manual_only" } }) });
      setCampaignName(""); await loadWorkspaceData(); setNotice("Campaign created as draft.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Campaign creation failed."); }
    finally { setBusy(false); }
  }

  async function submitRule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!campaignId) return; setBusy(true);
    let value: unknown = ruleValue;
    if (["experience_months"].includes(ruleField) || ["greater_than", "greater_than_or_equal"].includes(ruleOperator)) {
      const numeric = Number(ruleValue);
      if (!Number.isFinite(numeric)) { setNotice("Enter a valid number for this rule."); setBusy(false); return; }
      value = numeric;
    } else if (ruleOperator === "in") value = ruleValue.split(",").map((item) => item.trim()).filter(Boolean);
    try {
      await request("/api/v1/qualification-rules", { method: "POST", body: JSON.stringify({ campaign_id: campaignId, field: ruleField, operator: ruleOperator, value, is_required: ruleRequired, weight: ruleWeight, is_enabled: true }) });
      await loadRules(); setNotice("Qualification rule added.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Rule creation failed."); }
    finally { setBusy(false); }
  }

  async function toggleRule(rule: Rule) {
    try {
      await request(`/api/v1/qualification-rules/${rule.id}`, { method: "PATCH", body: JSON.stringify({ is_enabled: !rule.is_enabled }) });
      await loadRules();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Rule update failed."); }
  }

  async function deleteRule(rule: Rule) {
    if (!window.confirm("Delete this qualification rule?")) return;
    try { await request(`/api/v1/qualification-rules/${rule.id}`, { method: "DELETE" }); await loadRules(); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Rule deletion failed."); }
  }

  return <main className="min-h-screen bg-slate-950 text-slate-100"><div className="mx-auto flex max-w-7xl flex-col gap-7 px-5 py-8 sm:px-8">
    <header className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center">
      <div><p className="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-300">Personal workspace · Phase 2</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Network Control Center</h1><p className="mt-2 text-sm text-slate-400">Manage company workspaces, account records and flexible audience criteria.</p></div>
      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm"><span className={`h-2.5 w-2.5 rounded-full ${apiState === "online" ? "bg-emerald-400" : apiState === "offline" ? "bg-rose-400" : "bg-amber-300"}`} />API {apiState}<button onClick={() => void loadBase()} className="ml-2 text-cyan-300">Refresh</button></div>
    </header>
    {notice && <div role="status" className="rounded-xl border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">{notice}</div>}
    <section className="grid gap-4 sm:grid-cols-3">
      {[["Workspaces", workspaces.length], ["Account records", accounts.length], ["Campaign drafts", campaigns.length]].map(([label, count]) => <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-sm text-slate-400">{label}</p><p className="mt-2 text-3xl font-semibold">{count}</p></div>)}
    </section>
    <section className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><h2 className="text-lg font-semibold">Create workspace</h2><p className="mt-1 text-sm text-slate-400">Keep Amway, SKDS, INTOPIE and personal projects separate.</p>
        <form onSubmit={submitWorkspace} className="mt-4 grid gap-3"><input value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} required maxLength={100} placeholder="Workspace name" className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" /><textarea value={workspaceDescription} onChange={(e) => setWorkspaceDescription(e.target.value)} rows={2} maxLength={1000} placeholder="Description (optional)" className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" /><button disabled={busy || apiState !== "online"} className="rounded-xl bg-cyan-300 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-40">Create workspace</button></form>
      </div>
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><h2 className="text-lg font-semibold">Selected workspace</h2><select value={workspaceId} onChange={(e) => setWorkspaceId(e.target.value)} className="mt-4 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm"><option value="">Choose workspace</option>{workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
        <form onSubmit={submitAccount} className="mt-4 grid gap-3"><p className="text-sm font-medium text-slate-300">Add account record</p><input value={accountLabel} onChange={(e) => setAccountLabel(e.target.value)} required maxLength={100} placeholder="Account label e.g. Personal LinkedIn" className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" /><input value={accountProfile} onChange={(e) => setAccountProfile(e.target.value)} placeholder="Profile URL or account reference (optional)" className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" /><button disabled={busy || !workspaceId} className="rounded-xl border border-cyan-300/40 px-4 py-2.5 text-sm font-semibold text-cyan-200 disabled:opacity-40">Add account</button></form>
        <div className="mt-4 space-y-2">{accounts.map((a) => <div key={a.id} className="rounded-xl border border-white/10 bg-slate-900/70 px-3 py-3"><p className="text-sm font-medium">{a.label}</p><p className="mt-1 break-all text-xs text-slate-500">{a.profile_identifier || "No profile reference"} · {a.status}</p></div>)}{accounts.length === 0 && <p className="text-xs text-slate-500">No account records in this workspace.</p>}</div>
      </div>
    </section>
    <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="text-lg font-semibold">Campaign builder</h2><p className="mt-1 text-sm text-slate-400">Create a campaign, then add your own qualification rules.</p></div><select value={campaignId} onChange={(e) => setCampaignId(e.target.value)} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm"><option value="">Choose campaign</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      <form onSubmit={submitCampaign} className="mt-4 grid gap-3 sm:grid-cols-[1fr_140px_auto]"><input value={campaignName} onChange={(e) => setCampaignName(e.target.value)} required maxLength={120} placeholder="Campaign name" className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" /><input type="number" min={1} max={500} value={target} onChange={(e) => setTarget(Number(e.target.value))} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" /><button disabled={busy || !workspaceId} className="rounded-xl bg-cyan-300 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-40">Create draft</button></form>
      <div className="mt-6 border-t border-white/10 pt-5"><h3 className="font-semibold">Audience qualification rules</h3><p className="mt-1 text-xs text-slate-500">Examples: experience at least 12 months, current role contains Manager, industry equals IT. Rules are saved as configuration; automated profile scoring is a later phase.</p>
        <form onSubmit={submitRule} className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <select value={ruleField} onChange={(e) => setRuleField(e.target.value)} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm">{fieldOptions.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>
          <select value={ruleOperator} onChange={(e) => setRuleOperator(e.target.value)} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm">{operators.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>
          <input value={ruleValue} onChange={(e) => setRuleValue(e.target.value)} placeholder="Value e.g. 12 or Manager" disabled={["is_set", "is_not_set"].includes(ruleOperator)} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm disabled:opacity-40" />
          <label className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm"><input type="checkbox" checked={ruleRequired} onChange={(e) => setRuleRequired(e.target.checked)} /> Required rule</label>
          <button disabled={busy || !campaignId} className="rounded-xl border border-cyan-300/40 px-4 py-2.5 text-sm font-semibold text-cyan-200 disabled:opacity-40">Add rule</button>
        </form>
        <div className="mt-4 space-y-2">{rules.map((rule) => <div key={rule.id} className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/70 p-3 sm:flex-row sm:items-center"><div><p className="text-sm font-medium">{fieldOptions.find(([v]) => v === rule.field)?.[1] ?? rule.field} <span className="text-cyan-300">{rule.operator.replaceAll("_", " ")}</span> {Array.isArray(rule.value) ? rule.value.join(", ") : String(rule.value ?? "")}</p><p className="mt-1 text-xs text-slate-500">{rule.is_required ? "Required" : "Preferred"} · Weight {rule.weight}</p></div><div className="flex gap-2"><button onClick={() => void toggleRule(rule)} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs">{rule.is_enabled ? "Disable" : "Enable"}</button><button onClick={() => void deleteRule(rule)} className="rounded-lg border border-rose-400/20 px-3 py-1.5 text-xs text-rose-300">Delete</button></div></div>)}{campaignId && rules.length === 0 && <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-slate-500">No qualification rules yet.</p>}</div>
      </div>
    </section>
    <footer className="pb-6 text-xs leading-5 text-slate-500">Phase 2 adds account records and configurable criteria. It does not connect live LinkedIn sessions, retrieve private message history or send connection requests/messages. External actions remain under your direct control.</footer>
  </div></main>;
}
