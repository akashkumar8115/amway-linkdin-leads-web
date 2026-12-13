"use client";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

type ApiHealth = { status: "ok"; service: string; version: string };
type Workspace = { id: string; name: string; description: string; status: string };
type Account = { id: string; workspace_id: string; label: string; platform: string; profile_identifier: string; status: string };
type Campaign = { id: string; name: string; objective: string; status: string; daily_review_target: number };
type Rule = { id: string; campaign_id: string; field: string; operator: string; value: unknown; is_required: boolean; weight: number; is_enabled: boolean };
type Contact = { id: string; full_name: string; profile_url: string; current_role: string; company: string; experience_months: number | null; qualification_status: string; qualification_score: number; stage: string; connection_status: string; accepted_at: string | null; follow_up_at: string | null; next_action: string; notes: string };
type WorkbookPreview = { total_rows: number; duplicate_rows: number; new_rows: number; preview: Array<Record<string, unknown>> };
type WorkbookImportResult = { imported: number; matched_existing: number; skipped: number };
function displayValue(value: unknown): string {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  return value == null ? "—" : JSON.stringify(value) ?? "—";
}
function formatRuleValue(value: unknown): string {
  return Array.isArray(value) ? value.map(displayValue).join(", ") : displayValue(value);
}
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
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactName, setContactName] = useState("");
  const [contactUrl, setContactUrl] = useState("");
  const [contactRole, setContactRole] = useState("");
  const [contactCompany, setContactCompany] = useState("");
  const [contactExperience, setContactExperience] = useState("");
  const [contactFollowUp, setContactFollowUp] = useState("");
  const [contactSearch, setContactSearch] = useState("");
  const [contactStage, setContactStage] = useState("new");
  const [workbookFile, setWorkbookFile] = useState<File | null>(null);
  const [workbookSheet, setWorkbookSheet] = useState("Network List self");
  const [workbookPreview, setWorkbookPreview] = useState<WorkbookPreview | null>(null);
  const [workbookBusy, setWorkbookBusy] = useState(false);

  const request = useCallback(async <T,>(path: string, init?: RequestInit): Promise<T | null> => {
    const response = await fetch(`${API}${path}`, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(detail || `Request failed (${response.status})`);
    }
    if (response.status === 204) return null;
    return (await response.json()) as T;
  }, []);

  const loadBase = useCallback(async () => {
    try {
      const [health, ws] = await Promise.all([request<ApiHealth>("/health"), request<Workspace[]>("/api/v1/workspaces")]);
      if (health?.status !== "ok") throw new Error("API unavailable");
      const list = ws ?? [];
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
        request<Account[]>(`/api/v1/accounts?workspace_id=${encodeURIComponent(workspaceId)}`),
        request<Campaign[]>(`/api/v1/campaigns?workspace_id=${encodeURIComponent(workspaceId)}`),
      ]);
      setAccounts(a ?? []);
      const list = c ?? [];
      setCampaigns(list);
      setCampaignId((current) => current && list.some((item) => item.id === current) ? current : (list[0]?.id ?? ""));
    } catch { setNotice("Could not load workspace accounts/campaigns."); }
  }, [request, workspaceId]);

  const loadContacts = useCallback(async () => {
    if (!workspaceId) { setContacts([]); return; }
    try {
      const params = new URLSearchParams({ workspace_id: workspaceId });
      if (campaignId) params.set("campaign_id", campaignId);
      if (contactSearch.trim()) params.set("search", contactSearch.trim());
      setContacts((await request<Contact[]>(`/api/v1/contacts?${params.toString()}`)) ?? []);
    } catch { setNotice("Could not load CRM contacts."); }
  }, [campaignId, contactSearch, request, workspaceId]);

  const loadRules = useCallback(async () => {
    if (!campaignId) { setRules([]); return; }
    try {
      setRules((await request<Rule[]>(`/api/v1/campaigns/${campaignId}/qualification-rules`)) ?? []);
    } catch { setNotice("Could not load campaign qualification rules."); }
  }, [campaignId, request]);

  useEffect(() => { void loadBase(); }, [loadBase]);
  useEffect(() => { void loadWorkspaceData(); }, [loadWorkspaceData]);
  useEffect(() => { void loadRules(); }, [loadRules]);
  useEffect(() => { void loadContacts(); }, [loadContacts]);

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

  async function workbookAction(action: "preview" | "import" | "export") {
    if (!workspaceId || !workbookFile || !workbookSheet.trim()) { setNotice("Select a workspace, .xlsx workbook and worksheet name first."); return; }
    setWorkbookBusy(true);
    try {
      const body = new FormData();
      body.append("workspace_id", workspaceId);
      body.append("sheet_name", workbookSheet.trim());
      body.append("file", workbookFile);
      if (campaignId) body.append("campaign_id", campaignId);
      const response = await fetch(`${API}/api/v1/workbooks/${action}`, { method: "POST", body, cache: "no-store" });
      if (!response.ok) throw new Error(await response.text() || `Workbook ${action} failed`);
      if (action === "export") {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a"); anchor.href = url; anchor.download = "network_contacts_export.xlsx"; anchor.click();
        URL.revokeObjectURL(url);
        setNotice("Workspace contacts exported into the selected sheet. Other workbook tabs were preserved.");
      } else {
        const result: unknown = await response.json();
        if (action === "preview") {
          const preview = result as WorkbookPreview;
          setWorkbookPreview(preview);
          setNotice(`Preview ready: ${preview.total_rows} rows, ${preview.duplicate_rows} existing profile matches.`);
        } else {
          const imported = result as WorkbookImportResult;
          setNotice(`Import complete: ${imported.imported} new, ${imported.matched_existing} matched existing, ${imported.skipped} skipped.`);
          setWorkbookPreview(null); await loadContacts();
        }
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : "Workbook operation failed."); }
    finally { setWorkbookBusy(false); }
  }

  async function submitContact(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!workspaceId) return; setBusy(true);
    try {
      const response = await request("/api/v1/contacts", { method: "POST", body: JSON.stringify({
        workspace_id: workspaceId, campaign_id: campaignId || null, full_name: contactName.trim(),
        profile_url: contactUrl.trim(), current_role: contactRole.trim(), company: contactCompany.trim(),
        experience_months: contactExperience ? Number(contactExperience) : null,
        follow_up_at: contactFollowUp || null, stage: contactStage, source: "manual"
      }) }) as (Contact & { duplicate?: boolean }) | null;
      setContactName(""); setContactUrl(""); setContactRole(""); setContactCompany(""); setContactExperience(""); setContactFollowUp("");
      await loadContacts();
      setNotice(response?.duplicate ? "Duplicate profile found in this workspace. Existing contact shown; no second record created." : "Contact saved to local CRM.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Contact save failed."); }
    finally { setBusy(false); }
  }

  async function updateContactStage(contact: Contact, stage: string) {
    try { await request(`/api/v1/contacts/${contact.id}`, { method: "PATCH", body: JSON.stringify({ stage }) }); await loadContacts(); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Contact update failed."); }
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
      await request("/api/v1/qualification-rules", { method: "POST", body: JSON.stringify({ campaign_id: campaignId, field: ruleField, operator: ruleOperator, value, is_required: ruleRequired, weight: 5, is_enabled: true }) });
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

  const stageOrder = ["new", "reviewing", "contacted", "conversation", "meeting", "launched"];
  const stageStats = stageOrder.map((stage) => ({ stage, count: contacts.filter((contact) => contact.stage === stage).length }));
  const maxStageCount = Math.max(1, ...stageStats.map((item) => item.count));
  const qualifiedCount = contacts.filter((contact) => contact.qualification_status === "qualified").length;
  const followUpCount = contacts.filter((contact) => Boolean(contact.follow_up_at)).length;

  return <main className="dashboard-shell min-h-screen bg-slate-950 text-slate-100"><div className="dashboard-content mx-auto flex max-w-7xl flex-col gap-7 px-5 py-8 sm:px-8">
    <header className="dashboard-header flex flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center">
      <div><p className="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-300">PERSONAL WORKSPACE · NETWORK OPERATIONS</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Network Control Center</h1><p className="mt-2 text-sm text-slate-400">A focused command center for your workspaces, outreach pipeline and relationship data.</p></div>
      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm"><span className={`h-2.5 w-2.5 rounded-full ${apiState === "online" ? "bg-emerald-400" : apiState === "offline" ? "bg-rose-400" : "bg-amber-300"}`} />API {apiState}<button onClick={() => void loadBase()} className="ml-2 text-cyan-300">Refresh</button></div>
    </header>
    <nav className="dashboard-nav" aria-label="Dashboard navigation">
      <a href="#overview">Overview</a><a href="#workspace">Workspaces</a><a href="#campaigns">Campaigns</a><a href="#contacts">Contact CRM</a><a href="#workbook">Workbook</a><a href="/outreach">Outreach</a><a href="/docs/crm">CRM Guide</a>
    </nav>
    {notice && <div role="status" className="rounded-xl border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">{notice}</div>}
    <section id="overview" className="grid gap-4 sm:grid-cols-3">
      {[["Workspaces", workspaces.length], ["Account records", accounts.length], ["Campaign drafts", campaigns.length], ["Contacts", contacts.length], ["Qualified", qualifiedCount], ["Follow-ups", followUpCount]].map(([label, count]) => <div key={label} className="metric-card rounded-2xl border border-white/10 bg-white/[0.04] p-5"><p className="text-sm text-slate-400">{label}</p><p className="metric-value mt-2">{count}</p><p className="mt-1 text-[11px] uppercase tracking-[.14em] text-slate-500">Current workspace</p></div>)}
    </section>
    <section className="grid gap-5 xl:grid-cols-[1.25fr_.75fr]">
      <div className="chart-panel">
        <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-indigo-300">Pipeline analytics</p><h2 className="mt-2 text-lg font-semibold">Contacts by stage</h2><p className="mt-1 text-xs text-slate-500">Live distribution from your selected workspace and campaign.</p></div><span className="rounded-full border border-indigo-300/20 bg-indigo-300/10 px-3 py-1 text-xs text-indigo-200">{contacts.length} total</span></div>
        <div className="chart-bars">{stageStats.map((item) => <div className="chart-bar-wrap" key={item.stage}><span className="text-xs font-semibold text-slate-300">{item.count}</span><div className="chart-bar" style={{height: (Math.max(5, item.count / maxStageCount * 100)) + "%"}}/><span className="chart-label">{item.stage}</span></div>)}</div>
      </div>
      <div className="chart-panel">
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-teal-300">Workspace health</p><h2 className="mt-2 text-lg font-semibold">Qualification snapshot</h2><p className="mt-1 text-xs text-slate-500">Based on contacts currently loaded in this view.</p>
        <div className="mt-6 flex items-end justify-between"><span className="text-sm text-slate-400">Qualified contacts</span><strong className="text-2xl">{qualifiedCount}<span className="ml-1 text-sm font-normal text-slate-500">/ {contacts.length}</span></strong></div>
        <div className="status-track mt-3"><div className="status-fill" style={{width: (contacts.length ? qualifiedCount / contacts.length * 100 : 0) + "%"}}/></div>
        <div className="mt-6 grid grid-cols-2 gap-3"><div className="rounded-xl border border-white/10 bg-white/[.025] p-3"><p className="text-xs text-slate-500">Follow-ups set</p><p className="mt-1 text-xl font-semibold">{followUpCount}</p></div><div className="rounded-xl border border-white/10 bg-white/[.025] p-3"><p className="text-xs text-slate-500">Active stages</p><p className="mt-1 text-xl font-semibold">{stageStats.filter((item) => item.count > 0).length}</p></div></div>
      </div>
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
    <section id="campaigns" className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="text-lg font-semibold">Campaign builder</h2><p className="mt-1 text-sm text-slate-400">Create a campaign, then add your own qualification rules.</p></div><select value={campaignId} onChange={(e) => setCampaignId(e.target.value)} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm"><option value="">Choose campaign</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      <form onSubmit={submitCampaign} className="mt-4 grid gap-3 sm:grid-cols-[1fr_140px_auto]"><input value={campaignName} onChange={(e) => setCampaignName(e.target.value)} required maxLength={120} placeholder="Campaign name" className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" /><input type="number" min={1} max={500} value={target} onChange={(e) => setTarget(Number(e.target.value))} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" /><button disabled={busy || !workspaceId} className="rounded-xl bg-cyan-300 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-40">Create draft</button></form>
      <div className="mt-6 border-t border-white/10 pt-5"><h3 className="font-semibold">Audience qualification rules</h3><p className="mt-1 text-xs text-slate-500">Examples: experience at least 12 months, current role contains Manager, industry equals IT. Rules are saved as configuration; automated profile scoring is a later phase.</p>
        <form onSubmit={submitRule} className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <select value={ruleField} onChange={(e) => setRuleField(e.target.value)} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm">{fieldOptions.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>
          <select value={ruleOperator} onChange={(e) => setRuleOperator(e.target.value)} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm">{operators.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>
          <input value={ruleValue} onChange={(e) => setRuleValue(e.target.value)} placeholder="Value e.g. 12 or Manager" disabled={["is_set", "is_not_set"].includes(ruleOperator)} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm disabled:opacity-40" />
          <label className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm"><input type="checkbox" checked={ruleRequired} onChange={(e) => setRuleRequired(e.target.checked)} /> Required rule</label>
          <button disabled={busy || !campaignId} className="rounded-xl border border-cyan-300/40 px-4 py-2.5 text-sm font-semibold text-cyan-200 disabled:opacity-40">Add rule</button>
        </form>
        <div className="mt-4 space-y-2">{rules.map((rule) => <div key={rule.id} className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/70 p-3 sm:flex-row sm:items-center"><div><p className="text-sm font-medium">{fieldOptions.find(([v]) => v === rule.field)?.[1] ?? rule.field} <span className="text-cyan-300">{rule.operator.replaceAll("_", " ")}</span> {formatRuleValue(rule.value)}</p><p className="mt-1 text-xs text-slate-500">{rule.is_required ? "Required" : "Preferred"} · Weight {rule.weight}</p></div><div className="flex gap-2"><button onClick={() => void toggleRule(rule)} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs">{rule.is_enabled ? "Disable" : "Enable"}</button><button onClick={() => void deleteRule(rule)} className="rounded-lg border border-rose-400/20 px-3 py-1.5 text-xs text-rose-300">Delete</button></div></div>)}{campaignId && rules.length === 0 && <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-slate-500">No qualification rules yet.</p>}</div>
      </div>
    </section>
    <section id="contacts" className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="text-lg font-semibold">Local contact CRM</h2><p className="mt-1 text-sm text-slate-400">Workspace-scoped contacts, duplicate URL detection and rule-based qualification.</p></div>
      <input value={contactSearch} onChange={(e) => setContactSearch(e.target.value)} placeholder="Search name, role, company..." className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" /></div>
      <form onSubmit={submitContact} className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <input value={contactName} onChange={(e) => setContactName(e.target.value)} required placeholder="Full name *" className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" />
        <input value={contactUrl} onChange={(e) => setContactUrl(e.target.value)} placeholder="LinkedIn profile URL" className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" />
        <input value={contactRole} onChange={(e) => setContactRole(e.target.value)} placeholder="Current role" className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" />
        <input value={contactCompany} onChange={(e) => setContactCompany(e.target.value)} placeholder="Company" className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" />
        <input type="number" min="0" max="1200" value={contactExperience} onChange={(e) => setContactExperience(e.target.value)} placeholder="Experience (months)" className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" />
        <input type="date" value={contactFollowUp} onChange={(e) => setContactFollowUp(e.target.value)} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm" />
        <select value={contactStage} onChange={(e) => setContactStage(e.target.value)} className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm"><option value="new">New</option><option value="reviewing">Reviewing</option><option value="contacted">Contacted</option><option value="conversation">Conversation</option><option value="meeting">Meeting</option><option value="launched">Launched</option><option value="dropped">Dropped</option></select>
        <button disabled={busy || !workspaceId} className="rounded-xl bg-cyan-300 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-40">Save contact</button>
      </form>
      <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3">Contact</th><th className="pb-3">Role / Company</th><th className="pb-3">Experience</th><th className="pb-3">Qualification</th><th className="pb-3">Stage</th><th className="pb-3">Follow-up</th></tr></thead><tbody>{contacts.map((contact) => <tr key={contact.id} className="border-t border-white/10"><td className="py-3"><p className="font-medium">{contact.full_name}</p>{contact.profile_url !== "" && <a href={contact.profile_url} target="_blank" rel="noreferrer" className="text-xs text-cyan-300">Open profile ↗</a>}</td><td className="py-3"><p>{contact.current_role ?? "—"}</p><p className="text-xs text-slate-500">{contact.company}</p></td><td className="py-3">{contact.experience_months == null ? "Unknown" : `${contact.experience_months} mo`}</td><td className="py-3"><span className={contact.qualification_status === "qualified" ? "text-emerald-300" : contact.qualification_status === "rejected" ? "text-rose-300" : "text-amber-300"}>{contact.qualification_status}</span><p className="text-xs text-slate-500">{contact.qualification_score}% score</p></td><td className="py-3"><select value={contact.stage} onChange={(e) => void updateContactStage(contact, e.target.value)} className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1"><option value="new">New</option><option value="reviewing">Reviewing</option><option value="contacted">Contacted</option><option value="conversation">Conversation</option><option value="meeting">Meeting</option><option value="launched">Launched</option><option value="dropped">Dropped</option></select></td><td className="py-3">{contact.follow_up_at || "—"}</td></tr>)}</tbody></table>{contacts.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No contacts yet. Add a contact above to start the local CRM.</p>}</div>
    </section>
    <section id="workbook" className="rounded-2xl border border-cyan-300/20 bg-cyan-300/[0.04] p-5">
      <h2 className="text-lg font-semibold">Excel workbook sync</h2>
      <p className="mt-1 text-sm text-slate-400">Import/export the selected workspace sheet. Upload your workbook from your computer; the server processes it locally.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-slate-400">Workbook (.xlsx)<input type="file" accept=".xlsx" onChange={(e) => { setWorkbookFile(e.target.files?.[0] ?? null); setWorkbookPreview(null); }} className="mt-2 block w-full rounded-xl border border-white/10 bg-slate-900 p-2 text-sm text-slate-200" /></label>
        <label className="text-xs text-slate-400">Worksheet name<input value={workbookSheet} onChange={(e) => setWorkbookSheet(e.target.value)} placeholder="Network List self" className="mt-2 block w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm text-slate-200" /></label>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button disabled={workbookBusy || !workbookFile || !workspaceId} onClick={() => void workbookAction("preview")} className="rounded-xl border border-white/15 px-4 py-2 text-sm disabled:opacity-40">{workbookBusy ? "Working..." : "Preview workbook"}</button>
        <button disabled={workbookBusy || !workbookFile || !workspaceId || !workbookPreview} onClick={() => void workbookAction("import")} className="rounded-xl bg-cyan-300 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-40">Import into CRM</button>
        <button disabled={workbookBusy || !workbookFile || !workspaceId} onClick={() => void workbookAction("export")} className="rounded-xl border border-cyan-300/30 px-4 py-2 text-sm text-cyan-200 disabled:opacity-40">Export workspace to workbook</button>
      </div>
      {workbookPreview && <div className="mt-4 rounded-xl border border-white/10 bg-slate-950/60 p-4"><p className="text-sm font-medium">Preview: {workbookPreview.total_rows} rows</p><p className="mt-1 text-xs text-slate-400">{workbookPreview.new_rows} new · {workbookPreview.duplicate_rows} matching existing LinkedIn profiles</p><div className="mt-3 overflow-x-auto"><table className="w-full text-left text-xs"><tbody>{workbookPreview.preview.slice(0,8).map((row,index)=><tr key={index} className="border-t border-white/10"><td className="py-2">{displayValue(row.full_name)}</td><td className="py-2">{displayValue(row.current_role)}</td><td className="py-2">{row.duplicate_in_crm ? "Existing match" : "New"}</td></tr>)}</tbody></table></div></div>}
      <p className="mt-3 text-xs leading-5 text-slate-500">Import only fills blank fields on matched records; it does not overwrite existing reviewed values. Export uses the uploaded workbook as a template and writes only the selected worksheet. Keep a backup before importing or exporting.</p>
    </section>
    <footer className="pb-6 text-xs leading-5 text-slate-500">Local-first network operations · Workspace data stays isolated · LinkedIn actions remain manual and user-controlled.</footer>
  </div></main>;
}
