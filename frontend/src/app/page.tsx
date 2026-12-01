"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Toaster, toast } from "sonner";
import ArchitectureDesigner, { type Architecture } from "./ArchitectureDesigner";

type Section = "Overview" | "Assessment" | "Architecture" | "Cost Analysis" | "Migration Plan" | "Reports" | "Settings";
type Project = { id: string; name: string; createdAt: string; updatedAt: string; data: Record<string, unknown> };
const sections: { name: Section; icon: string; subtitle: string }[] = [
  { name: "Overview", icon: "overview", subtitle: "A clear view of your migration route." },
  { name: "Assessment", icon: "assessment", subtitle: "Understand the system you run today." },
  { name: "Architecture", icon: "architecture", subtitle: "Shape a target that fits the way your application works." },
  { name: "Cost Analysis", icon: "cost", subtitle: "Compare published AWS rates against your assumptions." },
  { name: "Migration Plan", icon: "plan", subtitle: "Turn the target into a sequence your team can act on." },
  { name: "Reports", icon: "reports", subtitle: "Bring the assessment, design, and plan together." },
];
const storageKey = "cloudroute.projects.v1";
const selectedKey = "cloudroute.selected-project.v1";
const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const apiUrl = (path: string) => `${API_BASE_URL}${path}`;

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
    assessment: <><path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2"/><rect x="8" y="2" width="8" height="4" rx="2"/><path d="m8 13 2.2 2.2L16 10"/></>,
    architecture: <><rect x="9" y="3" width="6" height="5" rx="1.5"/><rect x="2" y="16" width="6" height="5" rx="1.5"/><rect x="16" y="16" width="6" height="5" rx="1.5"/><path d="M12 8v4M5 16v-4h14v4"/></>,
    cost: <><path d="M12 2v20M17 6.5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></>,
    plan: <><path d="M4 6h15M4 12h10M4 18h7"/><circle cx="20" cy="18" r="2"/></>,
    reports: <><path d="M7 3h8l5 5v13H7z"/><path d="M15 3v6h5M10 14h7M10 18h7"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.8 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.8-1l-1.7.6-1.4-2.4 1.4-1.1a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.8-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.8 1l1.7-.6 1.4 2.4-1.4 1.1a8 8 0 0 1-.1 2Z"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10"/></>,
    more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
    chevron: <path d="m7 10 5 5 5-5"/>,
    cloud: <><path d="M7 18h11a4 4 0 0 0 .6-8A6 6 0 0 0 7 8a5 5 0 0 0 0 10Z"/><path d="m9 14 2-2 2 2 3-3"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] ?? paths.overview}</svg>;
}

function makeProject(name: string): Project {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), name: name.trim(), createdAt: now, updatedAt: now,
    data: { assessment: {}, architecture: { nodes: [], edges: [] }, cost: { assumptions: {} }, migrationPlan: { tasks: [] }, reports: {} },
  };
}

function formatSaved(date: string) {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? "Recently" : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" }).format(parsed);
}

export default function Home() {
  const [projects, setProjects] = useState<Project[]>([]);
  const projectsRef = useRef<Project[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<Section>("Overview");
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [animateRoute, setAnimateRoute] = useState(true);
  const nameRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const current = projects.find((project) => project.id === selectedId) ?? null;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]") as Project[];
      const chosen = localStorage.getItem(selectedKey);
      const validProjects = Array.isArray(saved) ? saved.filter((item) => item && typeof item.id === "string" && typeof item.name === "string") : [];
      projectsRef.current = validProjects;
      setProjects(validProjects);
      setSelectedId(chosen);
    } catch {
      setStorageError("CloudRoute couldn’t read local project storage. Check your browser storage settings.");
    }
    setReady(true);
    const timer = window.setTimeout(() => setAnimateRoute(false), 1550);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (formOpen && dialog && !dialog.open) dialog.showModal();
    if (!formOpen && dialog?.open) dialog.close();
    if (formOpen) nameRef.current?.focus();
  }, [formOpen]);

  function persist(next: Project[]) {
    projectsRef.current = next;
    setProjects(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setStorageError("");
    } catch {
      setStorageError("Changes couldn’t be saved in this browser. Check available storage and try again.");
    }
  }

  function updateAssessment(projectId: string, assessment: Record<string, unknown>) {
    const next = projectsRef.current.map((project) => project.id === projectId
      ? { ...project, data: { ...project.data, assessment }, updatedAt: new Date().toISOString() }
      : project);
    persist(next);
  }

  function saveImportSummary(projectId: string, summary: Record<string, unknown>) {
    const next = projectsRef.current.map((project) => project.id === projectId
      ? { ...project, data: { ...project.data, imports: [summary, ...(Array.isArray(project.data.imports) ? project.data.imports : [])].slice(0, 10) }, updatedAt: new Date().toISOString() }
      : project);
    persist(next);
  }

  function updateArchitecture(projectId: string, architecture: Architecture) {
    const next = projectsRef.current.map((project) => project.id === projectId
      ? { ...project, data: { ...project.data, architecture }, updatedAt: new Date().toISOString() }
      : project);
    persist(next);
  }

  function updateCostAssumptions(projectId: string, assumptions: Record<string, unknown>) {
    const next = projectsRef.current.map((project) => project.id === projectId
      ? { ...project, data: { ...project.data, cost: { ...((project.data.cost as Record<string, unknown> | undefined) ?? {}), assumptions } }, updatedAt: new Date().toISOString() }
      : project);
    persist(next);
  }

  function updateMigrationPlan(projectId: string, migrationPlan: Record<string, unknown>) {
    const next = projectsRef.current.map((project) => project.id === projectId
      ? { ...project, data: { ...project.data, migrationPlan }, updatedAt: new Date().toISOString() }
      : project);
    persist(next);
  }

  function openProject(id: string) {
    setSelectedId(id);
    setActiveSection("Overview");
    try { localStorage.setItem(selectedKey, id); } catch { /* The project remains open for this visit. */ }
  }

  function showCreate() {
    setEditingId(null);
    setDraftName("");
    setFormOpen(true);
  }

  function showRename(project: Project) {
    setEditingId(project.id);
    setDraftName(project.name);
    setFormOpen(true);
  }

  function saveProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = draftName.trim();
    if (!name) return;
    if (editingId) {
      const next = projects.map((project) => project.id === editingId ? { ...project, name, updatedAt: new Date().toISOString() } : project);
      persist(next);
      toast.success("Project name updated");
    } else {
      const project = makeProject(name);
      persist([project, ...projects]);
      openProject(project.id);
      toast.success("Project created and saved on this device");
    }
    setFormOpen(false);
    setDraftName("");
  }

  function removeProject(project: Project) {
    persist(projects.filter((item) => item.id !== project.id));
    if (selectedId === project.id) {
      const nextId = projects.find((item) => item.id !== project.id)?.id ?? null;
      setSelectedId(nextId);
      try { nextId ? localStorage.setItem(selectedKey, nextId) : localStorage.removeItem(selectedKey); } catch { /* Storage status is shown above. */ }
    }
    toast("Project removed", { action: { label: "Undo", onClick: () => restoreProject(project) } });
  }

  function restoreProject(project: Project) {
    persist([project, ...projectsRef.current.filter((item) => item.id !== project.id)]);
    openProject(project.id);
    toast.success("Project restored");
  }

  return (
    <main className="shell">
      <a className="skip-link" href="#main-content">Skip to workspace</a>
      <aside className="rail">
        <button className="brand" type="button" aria-label="CloudRoute overview" onClick={() => setActiveSection("Overview")}>
          <span className="brand-mark"><span /></span><span className="brand-name">cloudroute<span className="brand-period">.</span></span>
        </button>
        <div className="rail-label">Workspace</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {sections.map((section) => <button key={section.name} type="button" className={`nav-item ${activeSection === section.name ? "is-active" : ""}`} aria-current={activeSection === section.name ? "page" : undefined} onClick={() => setActiveSection(section.name)}><Icon name={section.icon} /><span>{section.name}</span>{section.name === "Overview" && projects.length > 0 && <span className="nav-count">{projects.length}</span>}</button>)}
        </nav>
        <div className="rail-bottom">
          <div className="local-indicator"><span className="local-dot" /><span><b>Private workspace</b><small>Saved on this device</small></span></div>
          <button className="settings-link" type="button" onClick={() => setActiveSection("Settings")}><Icon name="settings" /><span>Settings</span></button>
          <div className="profile"><span className="profile-avatar">CR</span><span className="profile-copy"><b>CloudRoute</b><small>Personal workspace</small></span><Icon name="more" size={16} /></div>
        </div>
      </aside>

      <section className="content-area" id="main-content">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><b>{activeSection === "Settings" ? "Settings" : activeSection}</b></div>
          <div className="top-actions"><span className="local-pill"><span />Local only</span><button className="help-button" type="button" aria-label="About CloudRoute" title="CloudRoute keeps projects on this device">?</button></div>
        </header>

        {activeSection === "Settings" ? <SettingsView projects={projects.length} onBack={() => setActiveSection("Overview")} /> : activeSection === "Overview" ? (
          <div className="page-content overview-page">
            <div className="welcome-row"><div><p className="eyebrow"><span className="eyebrow-line" />Migration workspace</p><h1>{current ? <>Good to see you back<span className="title-period">.</span></> : <>Make the next move<br /><em>with a clear route.</em></>}</h1><p className="lead">{current ? `Pick up ${current.name} where you left off, or map out a new project.` : "Turn the infrastructure you have into a migration plan you can trust."}</p></div><div className="date-mark"><span>WORKSPACE</span><b>LOCAL FIRST</b></div></div>

            {!ready ? <div className="loading-surface" aria-label="Loading local projects"><span className="loader-orbit" /><span>Opening your workspace</span></div> : projects.length === 0 ? (
              <section className="first-project" aria-labelledby="start-title">
                <div className="first-copy"><span className="first-index">01 <i /> BEGIN HERE</span><h2 id="start-title">Every good migration<br />starts with a map.</h2><p>Create a local project to capture your current setup, explore an AWS target, and build a plan at your own pace.</p><button className="primary-cta" onClick={showCreate} type="button"><Icon name="plus" size={17} /> Create your first project</button><span className="privacy-note"><Icon name="settings" size={13} /> Stored in this browser. No account or AWS credentials required.</span></div>
                <RouteArtwork animate={animateRoute} />
                <div className="first-footer"><span><i className="footer-signal" /> YOUR DATA STAYS HERE</span><span>ASSESS　·　DESIGN　·　PLAN</span></div>
              </section>
            ) : (
              <>
                <section className="route-hero" aria-labelledby="route-title"><div className="route-hero-copy"><div className="route-kicker"><span className="signal-pulse" /> CURRENT PROJECT</div><h2 id="route-title">{current?.name ?? "Choose a route to continue"}</h2><p>{current ? "Your migration workspace is ready. Add what you know; refine the route as your picture gets clearer." : "Open a project to see its migration workspace."}</p><div className="hero-actions">{current && <button className="primary-cta" type="button" onClick={() => setActiveSection("Assessment")}><span>Continue assessment</span><Icon name="arrow" size={16} /></button>}<button className="quiet-cta" type="button" onClick={showCreate}><Icon name="plus" size={16} /> New project</button></div></div><div className="hero-art"><RouteArtwork compact animate={animateRoute} /></div><div className="route-hero-foot"><span><i className="footer-signal" /> ROUTE STATUS <b>Ready to map</b></span><span>Saved {current ? formatSaved(current.updatedAt) : "—"}</span></div></section>
                <div className="overview-lower"><section className="section-heading"><div><p className="eyebrow"><span className="eyebrow-line" />Your workspace</p><h2>Projects <span>{projects.length.toString().padStart(2, "0")}</span></h2></div><button className="text-action" type="button" onClick={showCreate}>Create project <Icon name="plus" size={15} /></button></section>
                  <div className="project-grid">{projects.slice(0, 3).map((project, index) => <ProjectTile key={project.id} project={project} active={project.id === selectedId} index={index} onOpen={() => openProject(project.id)} onRename={() => showRename(project)} onDelete={() => removeProject(project)} />)}</div>
                  <div className="roadmap-teaser"><div className="teaser-icon"><Icon name="cloud" size={20} /></div><div><b>Your route takes shape one step at a time.</b><span>Assessment first. Architecture and costs follow when there’s enough detail.</span></div><span className="teaser-stages">01 <i /> 02 <i /> 03</span></div>
                </div>
              </>
            )}
            {storageError && <div className="storage-alert" role="alert">{storageError}</div>}
          </div>
        ) : <SectionView section={activeSection} project={current} onCreate={showCreate} onAssessmentChange={updateAssessment} onImportSummary={saveImportSummary} onArchitectureChange={updateArchitecture} onCostAssumptionsChange={updateCostAssumptions} onMigrationPlanChange={updateMigrationPlan} />}
      </section>

      <Toaster theme="dark" position="bottom-right" closeButton richColors />
      <dialog ref={dialogRef} className="project-dialog" aria-labelledby="project-dialog-title" aria-describedby="project-dialog-description" onCancel={(event) => { event.preventDefault(); setFormOpen(false); }}>
        <form onSubmit={saveProject}>
          <div className="dialog-top"><span className="dialog-glyph"><Icon name="overview" size={18} /></span><button className="dialog-close" type="button" aria-label="Close" onClick={() => setFormOpen(false)}>×</button></div>
          <p className="eyebrow"><span className="eyebrow-line" />LOCAL PROJECT</p><h2 id="project-dialog-title">{editingId ? "Rename this project" : "Start a new route"}</h2><p id="project-dialog-description" className="dialog-copy">{editingId ? "Give this workspace a name you’ll recognize." : "A name is all you need to begin. You can add infrastructure details as you go."}</p>
          <label className="field-label" htmlFor="project-name">Project name</label><input ref={nameRef} id="project-name" className="text-field" value={draftName} onChange={(event) => setDraftName(event.target.value)} placeholder="e.g. Customer portal" maxLength={120} required autoComplete="off" />
          <div className="dialog-foot"><span><i className="local-dot" /> Saved to this device</span><button className="primary-cta" type="submit">{editingId ? "Save name" : "Create project"}<Icon name="arrow" size={15} /></button></div>
        </form>
      </dialog>
    </main>
  );
}

function ProjectTile({ project, active, index, onOpen, onRename, onDelete }: { project: Project; active: boolean; index: number; onOpen: () => void; onRename: () => void; onDelete: () => void }) {
  return <article className={`project-tile ${active ? "project-active" : ""}`}>
    <div className={`tile-mark mark-${index}`}><Icon name="cloud" size={19} /></div><span className="tile-status"><i />{active ? "OPEN" : "LOCAL"}</span>
    <button type="button" className="tile-open" onClick={onOpen} aria-label={`Open ${project.name}`}><h3>{project.name}</h3><span>Updated {formatSaved(project.updatedAt)} <Icon name="arrow" size={13} /></span></button>
    <details className="tile-menu"><summary aria-label={`Manage ${project.name}`}><Icon name="more" size={17} /></summary><div className="menu-pop"><button type="button" onClick={onRename}>Rename project</button><button type="button" onClick={onDelete}>Remove project</button></div></details>
  </article>;
}

function RouteArtwork({ compact = false, animate = false }: { compact?: boolean; animate?: boolean }) {
  return <div className={`route-artwork ${compact ? "art-compact" : ""}`} role="img" aria-label="Illustration of a route moving through assessment, architecture, and migration">
    <div className="contour contour-one"/><div className="contour contour-two"/><div className="contour contour-three"/>
    <svg className="route-svg" viewBox="0 0 560 270" fill="none" role="img" aria-hidden="true"><path className="route-shadow" d="M39 203C104 203 93 137 164 137s53 57 118 57 62-119 127-119 64 54 111 54"/><path className={`route-stroke ${animate ? "route-animating" : "route-drawn"}`} d="M39 203C104 203 93 137 164 137s53 57 118 57 62-119 127-119 64 54 111 54"/><circle className="route-origin" cx="39" cy="203" r="7"/><circle className="route-node" cx="164" cy="137" r="8"/><circle className="route-node" cx="282" cy="194" r="8"/><circle className="route-node" cx="409" cy="75" r="8"/><circle className="route-destination" cx="520" cy="129" r="9"/></svg>
    <div className="route-label label-origin"><i/>TODAY</div><div className="route-label label-one">ASSESSMENT</div><div className="route-label label-two">ARCHITECTURE</div><div className="route-label label-three">AWS TARGET</div><div className="route-coordinates">ROUTE / 001<br/>PATH NOT YET DEFINED</div>
    <div className="art-legend"><span><i className="legend-cyan"/> Current setup</span><span><i className="legend-amber"/> Target state</span></div>
  </div>;
}

function SectionView({ section, project, onCreate, onAssessmentChange, onImportSummary, onArchitectureChange, onCostAssumptionsChange, onMigrationPlanChange }: { section: Section; project: Project | null; onCreate: () => void; onAssessmentChange: (id: string, answers: Record<string, unknown>) => void; onImportSummary: (id: string, summary: Record<string, unknown>) => void; onArchitectureChange: (id: string, architecture: Architecture) => void; onCostAssumptionsChange: (id: string, assumptions: Record<string, unknown>) => void; onMigrationPlanChange: (id: string, plan: Record<string, unknown>) => void }) {
  const item = sections.find((entry) => entry.name === section)!;
  return <div className="page-content section-page"><p className="eyebrow"><span className="eyebrow-line" />CLOUDROUTE WORKSPACE</p><h1>{section}<span className="title-period">.</span></h1><p className="lead">{item.subtitle}</p>
    {!project ? <section className="section-empty"><div className="empty-graphic"><RouteArtwork compact /></div><div><span className="first-index">A PROJECT MAKES THIS SPACE YOURS</span><h2>Start with a project.</h2><p>Create a local workspace first. Your assessment, architecture, cost assumptions, and migration plan will stay together.</p><button className="primary-cta" type="button" onClick={onCreate}><Icon name="plus" size={16} /> Create a project</button></div></section> : section === "Assessment" ? <GuidedAssessment project={project} onChange={onAssessmentChange} onImportSummary={onImportSummary} /> : section === "Architecture" ? <ArchitectureDesigner key={project.id} projectId={project.id} projectName={project.name} value={project.data.architecture} onSave={onArchitectureChange} /> : section === "Cost Analysis" ? <CostAnalysis key={project.id} project={project} onAssumptionsChange={onCostAssumptionsChange} /> : section === "Migration Plan" ? <MigrationPlanner project={project} onChange={onMigrationPlanChange} /> : section === "Reports" ? <ProjectReport project={project} /> : <section className="phase-panel"><div className="phase-symbol"><Icon name={item.icon} size={23} /></div><div><span className="first-index">{project.name.toUpperCase()}　/　WORKSPACE</span><h2>Bring the full migration story together.</h2><p>This section will be built in a later phase.</p><span className="phase-note">Your saved project stays available here.</span></div></section>}
  </div>;
}

const assessmentFields = [
  ["application_name", "Application name", "text"], ["stack", "Application and stack", "text"],
  ["hosting", "Current hosting", "text"], ["compute", "Compute and runtime", "text"],
  ["database", "Database and engine", "text"], ["database_size_gb", "Database size (GB)", "number"],
  ["storage_gb", "Object or file storage (GB)", "number"], ["monthly_requests", "Monthly requests", "number"],
  ["availability_target", "Availability and performance needs", "text"],
  ["security_requirements", "Security requirements", "text"], ["compliance", "Compliance needs", "text"],
  ["current_monthly_cost_usd", "Current monthly cost (USD)", "number"],
] as const;
const assessmentTextLimits: Partial<Record<(typeof assessmentFields)[number][0], number>> = {
  application_name: 120, stack: 240, hosting: 160, compute: 160, database: 160,
  availability_target: 80, security_requirements: 2000, compliance: 500,
};

function assessmentPayload(answers: Record<string, string>) {
  return Object.fromEntries(assessmentFields.map(([key, , type]) => {
    const value = answers[key]?.trim() ?? "";
    return [key, value ? (type === "number" ? Number(value) : value) : type === "number" ? null : ""];
  }));
}

function GuidedAssessment({ project, onChange, onImportSummary }: { project: Project; onChange: (id: string, answers: Record<string, unknown>) => void; onImportSummary: (id: string, summary: Record<string, unknown>) => void }) {
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const saved = project.data.assessment;
    return saved && typeof saved === "object" ? Object.fromEntries(Object.entries(saved).map(([key, value]) => [key, String(value ?? "")])) : {};
  });
  const [importMessage, setImportMessage] = useState("");
  const [validationMessage, setValidationMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [validating, setValidating] = useState(false);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [recommendations, setRecommendations] = useState<{ title: string; option: string; reason: string; next_step: string }[]>([]);
  const [recommendationNote, setRecommendationNote] = useState("");
  const [recommendationError, setRecommendationError] = useState("");
  const imports = Array.isArray(project.data.imports) ? project.data.imports as Record<string, unknown>[] : [];
  const completed = assessmentFields.filter(([key]) => Boolean(answers[key]?.trim())).length;

  function update(key: string, value: string) {
    const next = { ...answers, [key]: value };
    setAnswers(next);
    setRecommendations([]);
    setRecommendationNote("");
    onChange(project.id, next);
  }

  async function validateAnswers() {
    if (!answers.application_name?.trim()) { setValidationMessage("Add an application name before validating."); return; }
    setValidating(true);
    setValidationMessage("");
    const payload = assessmentPayload(answers);
    try {
      const response = await fetch(apiUrl("/assessment/validate"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error("Some answers need a valid value. Check number fields and try again.");
      setValidationMessage(`Validated ${result.completed} of ${result.total} fields. Open fields: ${result.open_fields.join(", ") || "none"}.`);
    } catch (error) {
      setValidationMessage(error instanceof Error ? error.message : "Could not reach the local assessment service.");
    } finally { setValidating(false); }
  }

  async function getRecommendations() {
    setRecommendationError("");
    setRecommendations([]);
    setRecommendationNote("");
    setLoadingRecommendations(true);
    const payload = assessmentPayload(answers);
    try {
      const response = await fetch(apiUrl("/assessment/recommendations"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error("Some answers need a valid value. Check number fields and try again.");
      setRecommendations(result.recommendations ?? []);
      setRecommendationNote(result.note ?? "");
    } catch (error) {
      setRecommendationError(error instanceof Error ? error.message : "Could not reach the local assessment service.");
    } finally { setLoadingRecommendations(false); }
  }

  async function inspectFile(file?: File) {
    if (!file) return;
    if (file.size > 1_000_000) { setImportMessage("Choose a configuration file under 1 MB."); return; }
    setBusy(true);
    setImportMessage("");
    try {
      const response = await fetch(apiUrl("/imports/inspect"), { method: "POST", headers: { "X-Filename": file.name, "Content-Type": "application/octet-stream" }, body: file });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "The file could not be inspected.");
      const saved = { filename: file.name.slice(0, 200), importedAt: new Date().toISOString(), ...result };
      onImportSummary(project.id, saved);
      setImportMessage(`${file.name} was inspected. Its summary is saved with this project; the source file was not saved or executed.`);
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : "Could not reach the local import service.");
    } finally { setBusy(false); }
  }

  return <section className="settings-panel assessment-panel" aria-labelledby="assessment-title">
    <p className="eyebrow"><span className="eyebrow-line" />{completed} OF {assessmentFields.length} ANSWERS</p>
    <h2 id="assessment-title">Map the system you run today.</h2>
    <p className="dialog-copy">Add what you know. Answers save to this project in this browser and can be refined later.</p>
    <div className="assessment-grid">
      {assessmentFields.map(([key, label, type]) => <label key={key} className="field-label">{label}<input className="text-field" name={key} autoComplete="off" type={type} min={type === "number" ? 0 : undefined} step={type === "number" ? "any" : undefined} maxLength={type === "text" ? assessmentTextLimits[key] : undefined} value={answers[key] ?? ""} onChange={(event) => update(key, event.target.value)} /></label>)}
    </div>
    <div className="assessment-actions"><button className="primary-cta" type="button" disabled={validating} onClick={() => void validateAnswers()}>{validating ? "Checking answers…" : "Validate Assessment"}</button><button className="quiet-cta" type="button" disabled={loadingRecommendations} aria-busy={loadingRecommendations} onClick={() => void getRecommendations()}>{loadingRecommendations ? "Finding options…" : <>Explore Migration Options <Icon name="arrow" size={15} /></>}</button></div>
    {validationMessage && <p className="assessment-message" role="status" aria-live="polite">{validationMessage}</p>}
    {recommendationError && <p className="assessment-message" role="alert">{recommendationError}</p>}
    {recommendations.length > 0 && <section className="recommendations" aria-label="Migration options to investigate"><div className="recommendations-head"><span className="first-index">OPTIONS TO INVESTIGATE</span><span>Based on current answers</span></div>{recommendations.map((item) => <article className="recommendation-item" key={item.title}><div><span className="recommendation-title">{item.title}</span><b>{item.option}</b><p>{item.reason}</p><small>NEXT STEP · {item.next_step}</small></div></article>)}<p className="recommendation-note">{recommendationNote}</p></section>}
    <div className="import-block">
      <label className="field-label" htmlFor="config-import">Supplement with Docker Compose, Terraform, or Kubernetes YAML</label>
      <input id="config-import" type="file" accept=".yaml,.yml,.tf" disabled={busy} onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void inspectFile(file); }} />
      <p className="dialog-copy" role="status" aria-live="polite">Files are limited to 1 MB. CloudRoute parses configuration text without executing it. {busy ? "Inspecting…" : importMessage}</p>
      {imports.length > 0 && <ul className="import-list" aria-label="Saved import summaries">{imports.map((item, index) => <li key={`${String(item.filename)}-${String(item.importedAt)}-${index}`}><b>{String(item.filename ?? "Configuration")}</b><span>{String(item.format ?? "Configuration")} summary · {item.format === "terraform" ? `${String(item.resources ?? 0)} resources` : `${Array.isArray(item.services) ? item.services.length : 0} services · ${Array.isArray(item.kinds) ? item.kinds.length : 0} Kubernetes kinds`}</span></li>)}</ul>}
    </div>
  </section>;
}

type PricingAssumptions = { service: "lambda" | "fargate" | "s3" | "ec2" | "ebs" | "rds"; region: string; monthly_requests: number; memory_mb: number; average_duration_ms: number; vcpus: number; memory_gb: number; task_count: number; hours_per_month: number; storage_gb: number; instance_type: string; instance_count: number; db_instance_class: string };
type LambdaEstimate = {
  service: string; monthly_usd: string; monthly_inr: string; aws_price_source: string; aws_price_effective_date: string;
  annual_usd: string; annual_inr: string;
  aws_last_published: string; fx_source: string; fx_rate_date: string; usd_inr_rate: string;
  line_items: { name: string; unit: string; monthly_usd: string; monthly_inr: string; annual_usd: string; annual_inr: string }[]; assumptions: string[];
};

function CostAnalysis({ project, onAssumptionsChange }: { project: Project; onAssumptionsChange: (id: string, assumptions: Record<string, unknown>) => void }) {
  const storedCost = project.data.cost && typeof project.data.cost === "object" ? project.data.cost as Record<string, unknown> : {};
  const stored = storedCost.assumptions && typeof storedCost.assumptions === "object" ? storedCost.assumptions as Record<string, unknown> : {};
  const [assumptions, setAssumptions] = useState<PricingAssumptions>({
    service: stored.service === "fargate" || stored.service === "s3" || stored.service === "ec2" || stored.service === "ebs" || stored.service === "rds" ? stored.service : "lambda",
    region: typeof stored.region === "string" ? stored.region : "us-east-1",
    monthly_requests: typeof stored.monthly_requests === "number" ? stored.monthly_requests : 1_000_000,
    memory_mb: typeof stored.memory_mb === "number" ? stored.memory_mb : 512,
    average_duration_ms: typeof stored.average_duration_ms === "number" ? stored.average_duration_ms : 200,
    vcpus: typeof stored.vcpus === "number" ? stored.vcpus : 1,
    memory_gb: typeof stored.memory_gb === "number" ? stored.memory_gb : 2,
    task_count: typeof stored.task_count === "number" ? stored.task_count : 1,
    hours_per_month: typeof stored.hours_per_month === "number" ? stored.hours_per_month : 730,
    storage_gb: typeof stored.storage_gb === "number" ? stored.storage_gb : 100,
    instance_type: typeof stored.instance_type === "string" ? stored.instance_type : "t3.micro",
    instance_count: typeof stored.instance_count === "number" ? stored.instance_count : 1,
    db_instance_class: typeof stored.db_instance_class === "string" ? stored.db_instance_class : "db.m5.large",
  });
  const [estimate, setEstimate] = useState<LambdaEstimate | null>(null);
  const [comparisonEstimate, setComparisonEstimate] = useState<LambdaEstimate | null>(null);
  const [comparisonChoice, setComparisonChoice] = useState(assumptions.service === "rds" ? "db.t3.small" : assumptions.service === "ec2" ? "m6i.large" : assumptions.service === "fargate" ? "2|4" : "1024");
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [comparisonError, setComparisonError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function update<K extends keyof PricingAssumptions>(key: K, value: PricingAssumptions[K]) {
    const next = { ...assumptions, [key]: value };
    setAssumptions(next);
    onAssumptionsChange(project.id, next);
    setEstimate(null);
    setComparisonEstimate(null);
    setComparisonError("");
    if (key === "service") setComparisonChoice(value === "rds" ? "db.t3.small" : value === "ec2" ? "m6i.large" : value === "fargate" ? "2|4" : "1024");
  }

  async function calculate() {
    setLoading(true);
    setError("");
    setEstimate(null);
    setComparisonEstimate(null);
    try {
      const response = await fetch(apiUrl("/pricing/estimate"), {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(assumptions),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "The estimate could not be calculated.");
      setEstimate(result as LambdaEstimate);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not reach the local pricing service.");
    } finally { setLoading(false); }
  }

  async function compareConfiguration() {
    const alternate = { ...assumptions };
    if (assumptions.service === "lambda") alternate.memory_mb = Number(comparisonChoice);
    else if (assumptions.service === "fargate") {
      const [vcpus, memory_gb] = comparisonChoice.split("|").map(Number);
      alternate.vcpus = vcpus;
      alternate.memory_gb = memory_gb;
    } else if (assumptions.service === "ec2") alternate.instance_type = comparisonChoice;
    else if (assumptions.service === "rds") alternate.db_instance_class = comparisonChoice;
    setComparisonLoading(true);
    setComparisonError("");
    try {
      const response = await fetch(apiUrl("/pricing/estimate"), {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(alternate),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "The comparison could not be calculated.");
      setComparisonEstimate(result as LambdaEstimate);
    } catch (reason) {
      setComparisonError(reason instanceof Error ? reason.message : "Could not calculate the alternate configuration.");
      setComparisonEstimate(null);
    } finally { setComparisonLoading(false); }
  }

  const compareOptions = assumptions.service === "lambda" ? [["512", "512 MB memory"], ["1024", "1,024 MB memory"], ["2048", "2,048 MB memory"]]
    : assumptions.service === "fargate" ? [["0.5|1", "0.5 vCPU · 1 GB"], ["1|2", "1 vCPU · 2 GB"], ["2|4", "2 vCPU · 4 GB"]]
    : assumptions.service === "rds" ? [["db.t3.micro", "db.t3.micro"], ["db.t3.small", "db.t3.small"], ["db.m5.large", "db.m5.large"], ["db.m6i.large", "db.m6i.large"]]
    : assumptions.service === "ec2" ? [["t3.micro", "t3.micro"], ["t3.small", "t3.small"], ["m6i.large", "m6i.large"], ["m6i.xlarge", "m6i.xlarge"]]
    : [];

  return <section className="cost-workspace" aria-labelledby="cost-title">
    <div className="cost-intro"><div><p className="eyebrow"><span className="eyebrow-line" />PUBLISHED AWS ON-DEMAND RATES</p><h2 id="cost-title">Price one workload at a time.</h2><p>Choose a supported service and enter its monthly usage. Assumptions save with this project in this browser.</p></div><span className="cost-local"><i /> LOCAL PROJECT</span></div>
    <div className="cost-layout">
      <section className="cost-assumptions" aria-label="AWS usage assumptions">
        <span className="first-index">01 / USAGE PROFILE</span>
        <label className="field-label" htmlFor="pricing-service">AWS service</label>
        <select id="pricing-service" className="text-field" value={assumptions.service} onChange={(event) => update("service", event.target.value as PricingAssumptions["service"])}>
          <option value="lambda">AWS Lambda · x86</option><option value="fargate">Amazon ECS on AWS Fargate · Linux/x86</option><option value="s3">Amazon S3 Standard</option><option value="ec2">Amazon EC2 · Linux/x86 shared</option><option value="ebs">Amazon EBS · gp3</option><option value="rds">Amazon RDS for PostgreSQL · Single-AZ</option>
        </select>
        <label className="field-label" htmlFor="lambda-region">AWS Region</label>
        <select id="lambda-region" className="text-field" value={assumptions.region} onChange={(event) => update("region", event.target.value)}>
          <option value="us-east-1">US East (N. Virginia)</option><option value="us-west-2">US West (Oregon)</option><option value="eu-west-1">Europe (Ireland)</option><option value="eu-central-1">Europe (Frankfurt)</option><option value="ap-south-1">Asia Pacific (Mumbai)</option><option value="ap-southeast-1">Asia Pacific (Singapore)</option>
        </select>
        {assumptions.service === "lambda" ? <>
          <label className="field-label" htmlFor="lambda-requests">Invocations per month</label><input id="lambda-requests" className="text-field" type="number" min="0" max="100000000000" step="1" value={assumptions.monthly_requests} onChange={(event) => update("monthly_requests", Number(event.target.value))} />
          <label className="field-label" htmlFor="lambda-memory">Memory per invocation (MB)</label><input id="lambda-memory" className="text-field" type="number" min="128" max="10240" step="1" value={assumptions.memory_mb} onChange={(event) => update("memory_mb", Number(event.target.value))} />
          <label className="field-label" htmlFor="lambda-duration">Average duration (milliseconds)</label><input id="lambda-duration" className="text-field" type="number" min="1" max="900000" step="1" value={assumptions.average_duration_ms} onChange={(event) => update("average_duration_ms", Number(event.target.value))} />
        </> : assumptions.service === "fargate" ? <>
          <label className="field-label" htmlFor="fargate-vcpus">vCPU per task</label><input id="fargate-vcpus" className="text-field" type="number" min="0.25" max="16" step="0.25" value={assumptions.vcpus} onChange={(event) => update("vcpus", Number(event.target.value))} />
          <label className="field-label" htmlFor="fargate-memory">Memory per task (GB)</label><input id="fargate-memory" className="text-field" type="number" min="0.5" max="120" step="0.5" value={assumptions.memory_gb} onChange={(event) => update("memory_gb", Number(event.target.value))} />
          <label className="field-label" htmlFor="fargate-count">Average running tasks</label><input id="fargate-count" className="text-field" type="number" min="1" max="100000" step="1" value={assumptions.task_count} onChange={(event) => update("task_count", Number(event.target.value))} />
          <label className="field-label" htmlFor="fargate-hours">Hours per task per month</label><input id="fargate-hours" className="text-field" type="number" min="0" max="744" step="1" value={assumptions.hours_per_month} onChange={(event) => update("hours_per_month", Number(event.target.value))} />
        </> : assumptions.service === "rds" ? <>
          <label className="field-label" htmlFor="rds-class">DB instance class · PostgreSQL</label><select id="rds-class" className="text-field" value={assumptions.db_instance_class} onChange={(event) => update("db_instance_class", event.target.value)}><option value="db.t3.micro">db.t3.micro</option><option value="db.t3.small">db.t3.small</option><option value="db.m5.large">db.m5.large</option><option value="db.m6i.large">db.m6i.large</option></select>
          <label className="field-label" htmlFor="rds-count">Average running databases</label><input id="rds-count" className="text-field" type="number" min="1" max="100000" step="1" value={assumptions.instance_count} onChange={(event) => update("instance_count", Number(event.target.value))} />
          <label className="field-label" htmlFor="rds-hours">Hours per database per month</label><input id="rds-hours" className="text-field" type="number" min="0" max="744" step="1" value={assumptions.hours_per_month} onChange={(event) => update("hours_per_month", Number(event.target.value))} />
          <label className="field-label" htmlFor="rds-storage">Average PostgreSQL gp3 storage (GB-month)</label><input id="rds-storage" className="text-field" type="number" min="0" max="50000" step="1" value={assumptions.storage_gb} onChange={(event) => update("storage_gb", Number(event.target.value))} />
        </> : assumptions.service === "s3" || assumptions.service === "ebs" ? <>
          <label className="field-label" htmlFor="storage-size">Average {assumptions.service === "s3" ? "S3 Standard" : "EBS gp3 provisioned"} storage (GB-month)</label><input id="storage-size" className="text-field" type="number" min="0" max="50000" step="1" value={assumptions.storage_gb} onChange={(event) => update("storage_gb", Number(event.target.value))} />
        </> : <>
          <label className="field-label" htmlFor="ec2-type">EC2 instance type</label><select id="ec2-type" className="text-field" value={assumptions.instance_type} onChange={(event) => update("instance_type", event.target.value)}><option value="t3.micro">t3.micro</option><option value="t3.small">t3.small</option><option value="t3.medium">t3.medium</option><option value="m6i.large">m6i.large</option><option value="m6i.xlarge">m6i.xlarge</option></select>
          <label className="field-label" htmlFor="ec2-count">Average running instances</label><input id="ec2-count" className="text-field" type="number" min="1" max="100000" step="1" value={assumptions.instance_count} onChange={(event) => update("instance_count", Number(event.target.value))} />
          <label className="field-label" htmlFor="ec2-hours">Hours per instance per month</label><input id="ec2-hours" className="text-field" type="number" min="0" max="744" step="1" value={assumptions.hours_per_month} onChange={(event) => update("hours_per_month", Number(event.target.value))} />
        </>}
        <button className="primary-cta cost-calculate" type="button" disabled={loading} onClick={() => void calculate()}>{loading ? "Fetching published rates…" : `Calculate ${assumptions.service === "lambda" ? "Lambda" : assumptions.service === "fargate" ? "Fargate" : assumptions.service === "ec2" ? "EC2" : assumptions.service === "ebs" ? "EBS" : assumptions.service === "rds" ? "RDS" : "S3"} estimate`}<Icon name="arrow" size={15} /></button>
        {error && <p className="cost-error" role="alert">{error}</p>}
      </section>
      <div className="cost-result" aria-live="polite">
        {estimate ? <>
          <div className="cost-total"><span className="first-index">{estimate.service.toUpperCase()} · {assumptions.region.toUpperCase()}</span><strong>${estimate.monthly_usd}<small> USD / MONTH</small></strong><span>≈ ₹{estimate.monthly_inr} INR <i>converted</i></span></div>
          <div className="scenario-compare"><div><b>Annual run rate</b><span>12 × the entered monthly usage</span></div><div className="scenario-row"><span>USD / year</span><b>${estimate.annual_usd}</b></div><div className="scenario-row"><span>INR / year · converted</span><b>₹{estimate.annual_inr}</b></div></div>
          <div className="cost-lines"><div className="cost-lines-heading"><b>Line items</b><span>Region-specific · On-Demand</span></div><svg role="img" aria-label={`Monthly cost breakdown: ${estimate.line_items.map((line) => `${line.name} $${line.monthly_usd}`).join(", ")}`} viewBox={`0 0 100 ${estimate.line_items.length * 16}`} style={{ display: "block", width: "100%", height: `${estimate.line_items.length * 16}px`, margin: "10px 0" }}>{estimate.line_items.map((line, index) => { const maximum = Math.max(...estimate.line_items.map((item) => Number(item.monthly_usd)), 0.000001); const barWidth = Math.max(0, Number(line.monthly_usd) / maximum * 100); return <g key={line.name}><title>{line.name}: ${line.monthly_usd} per month</title><rect x="0" y={index * 16 + 2} width="100" height="8" rx="4" fill="#403238" /><rect x="0" y={index * 16 + 2} width={barWidth} height="8" rx="4" fill={index % 2 === 0 ? "#d99583" : "#e0bd72"} /></g>; })}</svg>{estimate.line_items.map((line) => <div className="cost-line" key={line.name}><span><b>{line.name}</b><small>{line.unit} · ${line.monthly_usd}/mo · ₹{line.monthly_inr}/mo · ${line.annual_usd}/yr · ₹{line.annual_inr}/yr</small></span><strong>${line.monthly_usd}</strong></div>)}</div>
          <div className="cost-sources"><span>AWS price effective {estimate.aws_price_effective_date}. Last successful refresh: {estimate.aws_last_published}.</span><a href={estimate.aws_price_source} target="_blank" rel="noreferrer">Open AWS Price List source ↗</a><span>USD → INR reference rate: {estimate.usd_inr_rate} on {estimate.fx_rate_date}.</span><a href={estimate.fx_source} target="_blank" rel="noreferrer">Open Frankfurter rate source ↗</a></div>
          <div className="scenario-compare"><div><b>Usage scenarios</b><span>Illustrative volume changes · not savings claims</span></div>{[{ label: "Lower usage", multiplier: 0.75 }, { label: "Baseline", multiplier: 1 }, { label: "Higher usage", multiplier: 1.25 }].map((scenario) => <div className="scenario-row" key={scenario.label}><span>{scenario.label}<small>{Math.round(scenario.multiplier * 100)}% of entered usage</small></span><b>${(Number(estimate.monthly_usd) * scenario.multiplier).toFixed(6)}</b></div>)}</div>
          {compareOptions.length > 0 && <div className="scenario-compare"><div><b>Configuration comparison</b><span>Same region and workload; compare one resource setting</span></div><label className="field-label" htmlFor="compare-choice">Alternative configuration</label><select id="compare-choice" className="text-field" value={comparisonChoice} onChange={(event) => { setComparisonChoice(event.target.value); setComparisonEstimate(null); }}>{compareOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select><button className="text-action" type="button" disabled={comparisonLoading} onClick={() => void compareConfiguration()}>{comparisonLoading ? "Comparing…" : "Compare configuration"}</button>{comparisonError && <p className="cost-error" role="alert">{comparisonError}</p>}{comparisonEstimate && <><div className="scenario-row"><span>Current · {estimate.service}<small>Monthly / annual USD · annual INR ₹{estimate.annual_inr}</small></span><b>${estimate.monthly_usd} / ${estimate.annual_usd}</b></div><div className="scenario-row"><span>Alternative · {comparisonEstimate.service}<small>Monthly / annual USD · annual INR ₹{comparisonEstimate.annual_inr}</small></span><b>${comparisonEstimate.monthly_usd} / ${comparisonEstimate.annual_usd}</b></div></>}</div>}
          <ul className="cost-disclosures">{estimate.assumptions.map((note) => <li key={note}>{note}</li>)}</ul>
        </> : <div className="cost-empty"><span>02 / RATE-BASED ESTIMATE</span><b>Published rates appear here.</b><p>Enter a representative month of usage to calculate a sourced estimate.</p></div>}
      </div>
    </div>
    <aside className="cost-coverage"><b>Coverage in this slice</b><span>Lambda, Linux/x86 Fargate, S3 Standard storage, Linux/x86 shared-tenancy EC2, EBS gp3 capacity, and RDS PostgreSQL Single-AZ compute and gp3 storage are supported. Other architecture components are excluded. Validate Fargate task sizing; S3 request and transfer charges, EC2 EBS and transfer charges, EBS extra IOPS, throughput, and snapshots, RDS backups, extra IOPS/throughput and transfer, tax, and other service charges are not included.</span></aside>
  </section>;
}

type PlanTask = { id: string; phase: string; title: string; detail: string; dependency: string; effort: string };
type PlanningSignal = { area: string; evidence: string[]; status: "Not recorded" | "Partial" | "Captured"; concern: string; next: string };
type ReportEstimate = { service: string; monthly_usd: string; monthly_inr: string; annual_usd: string; annual_inr: string; aws_price_source: string; aws_price_effective_date: string; aws_last_published: string; fx_source: string; fx_rate_date: string; usd_inr_rate: string; line_items: { name: string; unit: string; monthly_usd: string; monthly_inr: string; annual_usd: string; annual_inr: string }[]; assumptions: string[] };

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function hasAnswer(answers: Record<string, unknown>, key: string) {
  const value = answers[key];
  return value !== null && value !== undefined && String(value).trim() !== "";
}

function makePlanningData(project: Project) {
  const answers = asRecord(project.data.assessment);
  const architecture = asRecord(project.data.architecture);
  const target = asRecord(architecture.target);
  const targetNodes = Array.isArray(target.nodes) ? target.nodes.map(asRecord) : [];
  const targetEdges = Array.isArray(target.edges) ? target.edges.map(asRecord) : [];
  const cost = asRecord(project.data.cost);
  const costAssumptions = asRecord(cost.assumptions);
  const dbSize = Number(answers.database_size_gb);
  const storageSize = Number(answers.storage_gb);
  const databaseKnown = hasAnswer(answers, "database") || hasAnswer(answers, "database_size_gb");
  const hasTargetKind = (kind: string) => targetNodes.some((node) => asRecord(node.data).kind === kind);
  const statusFor = (fields: string[], extra = false): PlanningSignal["status"] => {
    const count = fields.filter((field) => hasAnswer(answers, field)).length + (extra ? 1 : 0);
    if (count === 0) return "Not recorded";
    return count >= fields.length ? "Captured" : "Partial";
  };
  const signals: PlanningSignal[] = [
    { area: "Compatibility", evidence: ["Stack", "Compute", "Database"].filter((_, index) => hasAnswer(answers, ["stack", "compute", "database"][index])), status: statusFor(["stack", "compute", "database"]), concern: "Runtime versions, dependencies, operating-system assumptions, and database features can affect the migration path.", next: "Inventory runtime versions, external dependencies, and database extensions; test them against the proposed target." },
    { area: "Security and compliance", evidence: ["Security requirements", "Compliance"].filter((_, index) => hasAnswer(answers, ["security_requirements", "compliance"][index])), status: statusFor(["security_requirements", "compliance"]), concern: "Access, encryption, retention, and compliance controls need an explicit target design.", next: "Map each stated requirement to an owner, AWS control, and evidence needed for review." },
    { area: "Availability and performance", evidence: hasAnswer(answers, "availability_target") ? ["Availability and performance needs"] : [], status: statusFor(["availability_target"]), concern: "Recovery objectives, peak traffic, and performance expectations shape redundancy and cutover choices.", next: "Record recovery time and recovery point objectives, traffic peaks, and acceptance thresholds." },
    { area: "Data movement", evidence: ["Database", "Database size", "Storage size"].filter((_, index) => hasAnswer(answers, ["database", "database_size_gb", "storage_gb"][index])), status: statusFor(["database", "database_size_gb", "storage_gb"]), concern: "Data volume, change rate, consistency needs, and downtime tolerance are not fully validated here.", next: "Measure data volume and change rate; rehearse a representative copy and verify consistency and restore steps." },
    { area: "Operations", evidence: [hasTargetKind("operations") ? "Target monitoring component" : "No target monitoring component", hasAnswer(answers, "availability_target") ? "Availability needs captured" : "Availability needs missing"], status: hasTargetKind("operations") && hasAnswer(answers, "availability_target") ? "Captured" : hasTargetKind("operations") || hasAnswer(answers, "availability_target") ? "Partial" : "Not recorded", concern: "Monitoring ownership, alert response, backups, and rollback need operating procedures.", next: "Name service owners and define dashboards, alerts, backup checks, and rollback responsibility." },
    { area: "Cost management", evidence: [hasAnswer(answers, "current_monthly_cost_usd") ? "Current cost recorded" : "Current cost missing", typeof costAssumptions.service === "string" ? "AWS usage assumptions saved" : "AWS usage assumptions missing"], status: hasAnswer(answers, "current_monthly_cost_usd") && typeof costAssumptions.service === "string" ? "Captured" : hasAnswer(answers, "current_monthly_cost_usd") || typeof costAssumptions.service === "string" ? "Partial" : "Not recorded", concern: "The comparison depends on complete usage and service coverage; unsupported service rates remain unavailable.", next: "Compare a representative workload using sourced rates and document transfer, support, backup, and tax exclusions." },
  ];
  const appName = String(answers.application_name ?? "the application").trim() || "the application";
  const dataEffort = !hasAnswer(answers, "database_size_gb") && !hasAnswer(answers, "storage_gb") ? "3–12 person-days" : Math.max(dbSize || 0, storageSize || 0) >= 500 ? "8–16 person-days" : "3–10 person-days";
  const computeCount = targetNodes.filter((node) => asRecord(node.data).kind === "compute").length;
  const tasks: PlanTask[] = [
    { id: "scope", phase: "01 · Discover", title: "Confirm workload scope and owners", detail: `Confirm the boundaries, dependencies, and operational owners for ${appName}.`, dependency: "Start here", effort: "2–4 person-days" },
    { id: "target", phase: "02 · Design", title: "Validate target architecture and service fit", detail: targetNodes.length ? `Review ${targetNodes.length} target component${targetNodes.length === 1 ? "" : "s"} and ${targetEdges.length} labeled connection${targetEdges.length === 1 ? "" : "s"}; confirm security, network, and runtime choices.` : "Draft a target architecture, then validate runtime, network, identity, data, and operations choices.", dependency: "After workload scope", effort: targetNodes.length > 5 ? "4–9 person-days" : "3–6 person-days" },
    { id: "foundation", phase: "03 · Prepare", title: "Build and verify the AWS foundation", detail: "Set up least-privilege access, environments, network boundaries, encryption, monitoring, and recovery procedures.", dependency: "After target design review", effort: "4–9 person-days" },
    { id: "data", phase: "04 · Migrate", title: "Rehearse data movement and recovery", detail: databaseKnown ? "Choose a migration method, measure change rate, rehearse a representative copy, and verify consistency and restore procedures." : "Confirm whether persistent data exists, then define a migration and restore rehearsal before application cutover.", dependency: "After target data design", effort: dataEffort },
    { id: "application", phase: "05 · Validate", title: "Deploy the application and test integrations", detail: computeCount > 1 ? `Validate ${computeCount} target compute components, dependencies, security controls, performance, and operational alerts.` : "Deploy to a non-production environment and validate dependencies, security controls, performance, and operational alerts.", dependency: "After foundation; rehearse data path", effort: computeCount > 2 ? "5–12 person-days" : "4–10 person-days" },
    { id: "cutover", phase: "06 · Transition", title: "Run a cutover rehearsal and confirm rollback", detail: "Set entry and exit criteria, communications, change freeze, traffic switch, data verification, and a tested rollback decision.", dependency: "After acceptance tests pass", effort: "2–5 person-days" },
  ];
  const recommendations = [
    ...(signals.some((item) => item.status !== "Captured") ? ["Close the open assessment details before committing to dates or staffing."] : []),
    ...(targetNodes.length === 0 ? ["Add a target architecture and review each AWS service choice with its documented fit assumptions."] : []),
    ...(!hasTargetKind("security") ? ["Add an identity and access control design, then review encryption and compliance requirements."] : []),
    ...(!hasTargetKind("operations") ? ["Add monitoring and recovery ownership to the target design before a migration rehearsal."] : []),
    ...((databaseKnown || storageSize > 0) ? ["Rehearse data movement with representative volume and verify a restore before cutover."] : []),
    ...(typeof costAssumptions.service !== "string" ? ["Save a representative workload in Cost Analysis and review omitted charges before budgeting."] : []),
  ].slice(0, 6);
  return { answers, architecture, targetNodes, targetEdges, costAssumptions, signals, tasks, recommendations };
}

function MigrationPlanner({ project, onChange }: { project: Project; onChange: (id: string, plan: Record<string, unknown>) => void }) {
  const stored = asRecord(project.data.migrationPlan);
  const statuses = asRecord(stored.statuses);
  const planning = makePlanningData(project);
  function setStatus(id: string, value: string) {
    onChange(project.id, { ...stored, statuses: { ...statuses, [id]: value } });
  }
  return <section className="settings-panel assessment-panel" aria-labelledby="plan-title" style={{ marginTop: 28 }}>
    <p className="eyebrow"><span className="eyebrow-line" />SEQUENCE · DEPENDENCIES · PLANNING BANDS</p>
    <h2 id="plan-title">A route you can review and revise.</h2>
    <p className="dialog-copy">This first pass uses your saved assessment and target diagram. Effort is a preliminary person-day range, not a commitment or delivery forecast.</p>
    <div className="recommendations" aria-labelledby="readiness-title"><div className="recommendations-head"><b id="readiness-title">Readiness signals</b><span>Evidence coverage · no overall score</span></div>
      <div className="assessment-grid" style={{ marginTop: 14 }}>{planning.signals.map((signal) => <article className="scenario-compare" key={signal.area} style={{ marginTop: 0 }}><div><b>{signal.area}</b><span>{signal.status} · {signal.evidence.length ? signal.evidence.join(" · ") : "No supporting detail recorded"}</span></div><p className="recommendation-note">{signal.concern}</p><small className="recommendation-note">NEXT CHECK · {signal.next}</small></article>)}</div>
    </div>
    <div className="recommendations"><div className="recommendations-head"><b>Recommended next actions</b><span>Based on saved evidence</span></div>{planning.recommendations.length ? planning.recommendations.map((item, index) => <div className="recommendation-item" key={item}><span className="recommendation-title">ACTION {String(index + 1).padStart(2, "0")}</span><b>{item}</b></div>) : <p className="recommendation-note">No open planning prompts from the current inputs. Validate the assumptions with the delivery team before scheduling.</p>}</div>
    <div className="recommendations"><div className="recommendations-head"><b>Migration sequence</b><span>Progress saves with this project</span></div>{planning.tasks.map((task) => <article className="recommendation-item" key={task.id}><div className="scenario-row" style={{ borderTop: 0, paddingTop: 0 }}><div><span className="recommendation-title">{task.phase}</span><b>{task.title}</b></div><label className="field-label">Status<select className="text-field" aria-label={`Status for ${task.title}`} value={typeof statuses[task.id] === "string" ? statuses[task.id] as string : "Not started"} onChange={(event) => setStatus(task.id, event.target.value)} style={{ minWidth: 132, marginTop: 6 }}><option>Not started</option><option>In progress</option><option>Done</option></select></label></div><p>{task.detail}</p><small>DEPENDS ON · {task.dependency}　·　EFFORT · {task.effort}</small></article>)}</div>
    <p className="recommendation-note">Planning basis: six dependency-ordered workstreams for one application; ranges use saved component counts and data-volume answers where available. These are early planning bands, not benchmarked delivery forecasts. Validate them with the people who will perform the work. They exclude procurement, external approvals, and unplanned remediation.</p>
  </section>;
}

function reportText(project: Project, planning: ReturnType<typeof makePlanningData>, estimate: ReportEstimate | null, estimateNote: string) {
  const rows = (items: [string, unknown][]) => items.map(([label, value]) => `| ${label} | ${value === null || value === undefined || value === "" ? "Not recorded" : String(value).replace(/[\r\n|]/g, " ")} |`).join("\n");
  const graphRows = (nodes: Record<string, unknown>[], edges: Record<string, unknown>[]) => {
    const nodeNames = new Map(nodes.map((node) => [String(node.id), String(asRecord(node.data).label ?? "Component")]));
    const nodeText = nodes.length ? nodes.map((node) => { const data = asRecord(node.data); return `- ${String(data.label ?? "Component")} (${String(data.role ?? data.kind ?? "Uncategorized")})${data.rationale ? ` — ${String(data.rationale).replace(/[\r\n]/g, " ")}` : ""}`; }).join("\n") : "No components recorded.";
    const edgeText = edges.length ? edges.map((edge) => `- ${nodeNames.get(String(edge.source)) ?? "Component"} → ${nodeNames.get(String(edge.target)) ?? "Component"}${edge.label ? ` · ${String(edge.label).replace(/[\r\n]/g, " ")}` : ""}`).join("\n") : "No labeled connections recorded.";
    return `${nodeText}\n\nConnections:\n${edgeText}`;
  };
  const assessment = Object.entries(planning.answers);
  const importItems = Array.isArray(project.data.imports) ? project.data.imports.map(asRecord) : [];
  const current = asRecord(planning.architecture.existing);
  const currentNodes = Array.isArray(current.nodes) ? current.nodes.map(asRecord) : [];
  const storedPlan = asRecord(project.data.migrationPlan);
  const statuses = asRecord(storedPlan.statuses);
  const currentGraph = graphRows(currentNodes, Array.isArray(current.edges) ? current.edges.map(asRecord) : []);
  const targetGraph = graphRows(planning.targetNodes, planning.targetEdges);
  const costs = estimate ? `Estimate: ${estimate.service}\n\nMonthly: $${estimate.monthly_usd} USD / ₹${estimate.monthly_inr} INR\nAnnual run rate: $${estimate.annual_usd} USD / ₹${estimate.annual_inr} INR\n\n| Line item | Monthly USD | Monthly INR | Annual USD | Annual INR |\n|---|---:|---:|---:|---:|\n${estimate.line_items.map((line) => `| ${line.name} (${line.unit}) | ${line.monthly_usd} | ${line.monthly_inr} | ${line.annual_usd} | ${line.annual_inr} |`).join("\n")}\n\nAWS price source: ${estimate.aws_price_source}\nEffective date: ${estimate.aws_price_effective_date} · Last published: ${estimate.aws_last_published}\nUSD/INR reference: ${estimate.usd_inr_rate} on ${estimate.fx_rate_date} · ${estimate.fx_source}\n\nAssumptions and exclusions:\n${estimate.assumptions.map((item) => `- ${item}`).join("\n")}` : `No sourced price estimate was included. ${estimateNote}\n\nSaved assumptions: ${JSON.stringify(planning.costAssumptions) || "None"}`;
  return `# CloudRoute migration report: ${project.name}\n\nGenerated ${new Date().toISOString()} · Project data is stored locally in this browser.\n\n> Planning aid based on saved inputs. Recommendations, readiness signals, and effort ranges require validation by the delivery team. No readiness score or guaranteed outcome is provided.\n\n## Assessment\n\n| Area | Saved detail |\n|---|---|\n${rows(assessment)}\n\nConfiguration import summaries: ${importItems.length ? importItems.map((item) => `${String(item.filename ?? "Configuration")} (${String(item.format ?? "unknown")})`).join(", ") : "None"}. Imported source files are not included.\n\n## Current architecture\n\n${currentGraph}\n\n## Target architecture\n\n${targetGraph}\n\n## Cost estimate\n\n${costs}\n\n## Migration roadmap and effort ranges\n\n| Phase | Work item | Planning detail | Dependency | Planning range | Status |\n|---|---|---|---|---|---|\n${planning.tasks.map((task) => `| ${task.phase} | ${task.title} | ${task.detail.replace(/[\\r\\n|]/g, " ")} | ${task.dependency} | ${task.effort} | ${String(statuses[task.id] ?? "Not started")} |`).join("\n")}\n\nRanges are preliminary person-day planning bands based on current saved inputs. They exclude procurement, external approvals, and unplanned remediation. Confirm with the delivery team before scheduling.\n\n## Readiness and risk signals\n\n${planning.signals.map((signal) => `### ${signal.area} — ${signal.status}\n\nEvidence: ${signal.evidence.join(", ") || "No supporting detail recorded"}.\n\nConsideration: ${signal.concern}\n\nNext check: ${signal.next}`).join("\n\n")}\n\n## Recommended next actions\n\n${planning.recommendations.length ? planning.recommendations.map((item) => `- ${item}`).join("\n") : "No open planning prompts were identified from the saved inputs; validate current assumptions before scheduling."}\n\n## Scope notes\n\nArchitecture choices remain advisory until service fit is reviewed. AWS pricing reflects only the returned published-rate estimate and stated exclusions. EC2 and EBS estimates may be unavailable where the public AWS price file exceeds the bounded reader. This report does not include imported source files, secrets, or credentials.\n`;
}

function ProjectReport({ project }: { project: Project }) {
  const [includeCost, setIncludeCost] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function exportReport() {
    setBusy(true);
    setMessage("");
    const planning = makePlanningData(project);
    let estimate: ReportEstimate | null = null;
    let estimateNote = includeCost ? "No AWS usage assumptions are saved in Cost Analysis." : "Cost estimate was not requested.";
    if (includeCost && typeof planning.costAssumptions.service === "string") {
      try {
        const response = await fetch(apiUrl("/pricing/estimate"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(planning.costAssumptions) });
        const result = await response.json();
        if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "The estimate could not be loaded.");
        estimate = result as ReportEstimate;
        estimateNote = "A current published-rate estimate could not be retrieved.";
      } catch (error) {
        estimateNote = error instanceof Error ? error.message : "The local pricing service could not be reached.";
      }
    }
    const contents = reportText(project, planning, estimate, estimateNote);
    const blobUrl = URL.createObjectURL(new Blob([contents], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "cloudroute-project";
    link.href = blobUrl;
    link.download = `${safeName}-migration-report.md`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    setMessage(estimate ? "Report exported with a sourced AWS and currency estimate." : `Report exported. ${includeCost ? estimateNote : "Cost estimate was not requested."}`);
    setBusy(false);
  }
  const planning = makePlanningData(project);
  return <section className="settings-panel assessment-panel" aria-labelledby="report-title" style={{ marginTop: 28 }}>
    <p className="eyebrow"><span className="eyebrow-line" />ASSESSMENT · ARCHITECTURE · COST · ROADMAP</p>
    <h2 id="report-title">A reviewable migration brief.</h2>
    <p className="dialog-copy">Export saved project details, architecture components and flows, plan progress, risk signals, and a fresh sourced cost estimate when available.</p>
    <div className="assessment-grid" style={{ marginTop: 18 }}><article className="scenario-compare" style={{ marginTop: 0 }}><div><b>Assessment and design</b><span>{Object.values(planning.answers).filter((value) => value !== null && value !== undefined && String(value).trim()).length} saved assessment entries · {planning.targetNodes.length} target components</span></div></article><article className="scenario-compare" style={{ marginTop: 0 }}><div><b>Roadmap and risk</b><span>{planning.tasks.length} dependency-ordered work items · {planning.signals.length} readiness topics</span></div></article></div>
    <label className="assessment-message" style={{ display: "flex", alignItems: "center", gap: 9, marginTop: 18 }}><input type="checkbox" checked={includeCost} onChange={(event) => setIncludeCost(event.target.checked)} /> Include a fresh AWS cost estimate when saved usage assumptions are available</label>
    <div className="assessment-actions"><button className="primary-cta" type="button" disabled={busy} onClick={() => void exportReport()}>{busy ? "Preparing report…" : "Export migration report (.md)"}<Icon name="arrow" size={15} /></button><span className="privacy-note"><Icon name="settings" size={13} /> Generated in this browser; price requests go to the local service.</span></div>
    {message && <p className="assessment-message" role="status" aria-live="polite">{message}</p>}
    <p className="recommendation-note">The report uses Markdown so it can be reviewed in common editors. It includes only this project’s saved information; imported configuration source files are never included.</p>
  </section>;
}

function SettingsView({ projects, onBack }: { projects: number; onBack: () => void }) {
  return <div className="page-content section-page"><p className="eyebrow"><span className="eyebrow-line" />WORKSPACE PREFERENCES</p><h1>Settings<span className="title-period">.</span></h1><p className="lead">Your workspace stays on this device.</p><section className="settings-panel"><div><span>Appearance</span><b>Night Route · dark</b><small>Dark theme follows your workspace preference.</small></div><div><span>Motion</span><b>System preference</b><small>CloudRoute respects reduced motion set in your device settings.</small></div><div><span>Local projects</span><b>{projects} {projects === 1 ? "project" : "projects"}</b><small>Project details are stored in this browser.</small></div><button className="text-action" type="button" onClick={onBack}>Back to overview <Icon name="arrow" size={15} /></button></section></div>;
}
