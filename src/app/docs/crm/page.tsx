"use client";

import Link from "next/link";

const steps = [
  ["1. Workspace", "Keep your network, accounts, campaigns and contacts organised in one workspace."],
  ["2. Campaign", "Create a campaign for a specific networking objective and select its audience."],
  ["3. Qualify contacts", "Use qualification rules, review profile context and keep only relevant contacts in the campaign."],
  ["4. Choose outreach workflows", "Enable or disable connection requests, existing-connection drafts, accepted-connection openers, and reply/follow-up drafts independently."],
  ["5. Review every draft", "Every draft starts in Pending approval. Approve it only after reviewing the person and message."],
  ["6. Take action on LinkedIn", "Open LinkedIn yourself, perform the approved action manually, then record that you completed it."],
  ["7. Track follow-up", "Use the CRM stage, notes and follow-up date to keep the relationship history up to date."],
];

export default function CrmGuidePage() {
  return <main className="min-h-screen bg-slate-950 px-5 py-10 text-slate-100 sm:px-8">
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-3">
        <Link href="/" className="text-sm text-cyan-300">← Back to dashboard</Link>
        <p className="text-xs font-semibold uppercase tracking-[.2em] text-cyan-300">CRM GUIDE</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">How this CRM works</h1>
        <p className="max-w-2xl text-sm leading-6 text-slate-400">A local-first workflow for organising professional relationships. The CRM prepares and tracks work; you stay in control of every LinkedIn action.</p>
      </header>
      <ol className="space-y-3">
        {steps.map(([title, description], index) => <li key={title} className="rounded-2xl border border-white/10 bg-white/[.04] p-5">
          <p className="text-xs text-cyan-300">STEP {index + 1}</p><h2 className="mt-1 font-semibold">{title}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">{description}</p>
        </li>)}
      </ol>
      <section className="rounded-2xl border border-amber-300/20 bg-amber-300/5 p-5">
        <h2 className="font-semibold text-amber-100">Manual LinkedIn actions by design</h2>
        <p className="mt-2 text-sm leading-6 text-slate-300">The platform does not send connection requests or messages, read LinkedIn inboxes, or automate browser actions. It stores drafts and approval history only. After approval, you perform the action in LinkedIn yourself and record the result here.</p>
      </section>
      <Link href="/outreach" className="inline-flex rounded-xl bg-cyan-300 px-4 py-3 text-sm font-semibold text-slate-950">Open outreach workflows</Link>
    </div>
  </main>;
}
