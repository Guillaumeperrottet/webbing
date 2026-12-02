"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { Activity, ArrowUpRight, Check, Copy, Search, X } from "lucide-react";
import type { ProjectMonitor } from "@/lib/gestion/project-monitor";
import type { DisplayStatus } from "@/lib/gestion/presentation";
import { RefreshDependencies } from "./dependency-controls";

function Signal({ value }: { value: DisplayStatus }) { return <span className={`ops-badge ops-state-${value.state}`}>{value.label}</span>; }
function CodexBrief({ project }: { project: ProjectMonitor }) {
  const [copied, setCopied] = useState(false), [fallback, setFallback] = useState(false);
  const text = useRef<HTMLTextAreaElement>(null);
  return <div className="ops-codex-brief"><button type="button" className="ops-button ops-button-secondary" aria-label={`Copier la consigne Codex pour ${project.name}`} onClick={async () => {
    try { await navigator.clipboard.writeText(project.prompt); setCopied(true); setFallback(false); }
    catch { setFallback(true); setCopied(false); }
  }}>{copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied ? "Consigne copiée" : "Copier pour Codex"}</button><span className="ops-sr-only" role="status">{copied ? `Consigne de ${project.name} copiée.` : ""}</span>
    <details open={fallback}><summary>Voir la consigne</summary><label><span className="ops-sr-only">Consigne Codex pour {project.name}</span><textarea ref={text} readOnly value={project.prompt} rows={7} /></label>{fallback && <><p>La copie automatique n’est pas disponible dans ce navigateur.</p><button type="button" className="ops-text-button" onClick={() => text.current?.select()}>Sélectionner la consigne</button></>}</details>
  </div>;
}

export function ProjectMonitorDashboard({ projects, initialRepository = "", initialFilter = "all" }: { projects: ProjectMonitor[]; initialRepository?: string; initialFilter?: string }) {
  const id = useId();
  const [search, setSearch] = useState(initialRepository), [filter, setFilter] = useState(["attention", "updates"].includes(initialFilter) ? initialFilter : "all");
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr");
  const term = normalize(search.trim());
  const attention = projects.filter(project => ["incident", "attention"].includes(project.status));
  const maintenance = projects.filter(project => project.updates > 0);
  const visible = projects.filter(project => (filter === "all" || filter === "attention" && attention.includes(project) || filter === "updates" && project.updates > 0)
    && normalize(`${project.name} ${project.repository} ${project.applications.map(app => app.name).join(" ")}`).includes(term));
  return <>
    <section className="ops-monitor-intro"><div><span className="ops-eyebrow">SURVEILLER ICI · CORRIGER DANS CODEX</span><h2>Un point de situation, par projet.</h2><p>Repère ce qui demande ton attention, copie la consigne et reprends le projet dans Codex. Une fois les corrections poussées et publiées, reviens actualiser le suivi.</p></div><RefreshDependencies label="Actualiser le suivi" /></section>
    <div className="ops-stats ops-stats-three"><div><span>Projets suivis</span><strong>{projects.length}</strong><small>Production et dépôts raccordés</small></div><div><span>Points à vérifier</span><strong>{attention.length}</strong><small>Incidents, sauvegardes ou suivi incomplet</small></div><div><span>Maintenance proposée</span><strong>{maintenance.length}</strong><small>{projects.reduce((sum, project) => sum + project.updates, 0)} propositions GitHub connues</small></div></div>
    <section className="ops-project-monitor" aria-labelledby={`${id}-title`}><div className="ops-directory-heading"><h2 id={`${id}-title`}>Suivi des projets</h2><p>Les mises à jour disponibles sont séparées des incidents constatés.</p></div>
      <div className="ops-directory-toolbar"><div className="ops-search"><Search size={18} aria-hidden="true" /><label className="ops-sr-only" htmlFor={`${id}-search`}>Rechercher un projet</label><input id={`${id}-search`} type="search" placeholder="Rechercher un projet…" value={search} onChange={event => setSearch(event.target.value)} />{search && <button type="button" aria-label="Effacer la recherche" onClick={() => setSearch("")}><X size={16} aria-hidden="true" /></button>}</div><div className="ops-segmented" role="group" aria-label="État des projets">{[["all", "Tous", projects.length], ["attention", "À vérifier", attention.length], ["updates", "Mises à jour", maintenance.length]].map(([key, label, count]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(String(key))}>{label}<span>{count}</span></button>)}</div></div>
      <p className="ops-directory-count" role="status">{visible.length} projet{visible.length > 1 ? "s" : ""}{filter === "attention" ? " à vérifier" : filter === "updates" ? " avec des mises à jour proposées" : ""}</p>
      <div className="ops-monitor-grid">{visible.map(project => <article className="ops-panel ops-monitor-card" key={project.id}><header><span className="ops-app-initial" aria-hidden="true">{project.name[0].toUpperCase()}</span><div><h3>{project.name}</h3><span className={`ops-badge ops-state-${project.tone}`}>{project.label}</span></div></header>
        {project.reasons.length > 0 && <ul className="ops-monitor-reasons">{project.reasons.slice(0, 3).map(reason => <li key={reason}>{reason}</li>)}{project.reasons.length > 3 && <li>{project.reasons.length - 3} autre(s) point(s) dans les détails.</li>}</ul>}
        <div className="ops-monitor-signals">{project.applications.map(app => <section key={app.name} aria-label={`Production de ${app.name}`}>
          {project.applications.length > 1 && <h4>{app.name}</h4>}<dl><div><dt>Disponibilité HTTP</dt><dd><Signal value={app.health} /></dd></div><div><dt>Dernier build reçu</dt><dd><Signal value={app.build} /></dd></div><div><dt>Sauvegarde</dt><dd><Signal value={app.backup} /></dd></div></dl><p>Contrôle HTTP · {app.checkedAt}</p>
        </section>)}{!project.applications.length && <p className="ops-hint">Associe une application de production pour suivre sa disponibilité.</p>}</div>
        <div className="ops-monitor-dependencies"><div><strong>Dépendances</strong><span>{project.updates ? `${project.updates} proposition${project.updates > 1 ? "s" : ""} à examiner` : project.sync.state === "disponible" ? "Aucune proposition ouverte connue" : "État à confirmer"}</span></div>{project.updates > 0 && <p>{project.majors} majeure(s) · {project.uncertain} type(s) à préciser</p>}<p>Suivi GitHub : {project.sync.label.toLocaleLowerCase("fr")} · {project.syncedAt}</p></div>
        <footer><CodexBrief project={project} /><details className="ops-monitor-details"><summary>Détails et sources</summary><dl>{project.applications.map(app => <div key={app.name}><dt>{app.name}</dt><dd>Build · {app.buildAt}<br />Sauvegarde · {app.backupAt}{app.url && <><br /><a href={app.url} target="_blank" rel="noopener noreferrer">Ouvrir le site<ArrowUpRight size={13} aria-hidden="true" /></a></>}</dd></div>)}</dl>{project.reasons.length > 3 && <ul>{project.reasons.slice(3).map(reason => <li key={reason}>{reason}</li>)}</ul>}{project.repository && <a href={`https://github.com/${project.repository}`} target="_blank" rel="noopener noreferrer">Voir le dépôt GitHub<ArrowUpRight size={13} aria-hidden="true" /></a>}{project.proposals.length > 0 && <ul className="ops-monitor-proposals">{project.proposals.map(proposal => <li key={proposal.number}><a href={proposal.url} target="_blank" rel="noopener noreferrer">#{proposal.number} · {proposal.title}</a></li>)}</ul>}</details></footer>
      </article>)}</div>
      {!visible.length && <div className="ops-directory-empty"><Activity size={24} aria-hidden="true" /><h3>Aucun projet dans cette vue</h3><p>Essaie un autre nom ou enlève le filtre.</p><button type="button" className="ops-button ops-button-secondary" onClick={() => { setSearch(""); setFilter("all"); }}>Voir tous les projets</button></div>}
    </section>
    <p className="ops-monitor-scope">Ce suivi utilise les réponses HTTP, les événements de build, les rapports du NAS et les propositions GitHub. Un build réussi ne confirme pas tous les parcours clients. Aucun audit de vulnérabilités n’est actuellement remonté ici.</p>
    <details className="ops-monitor-advanced"><summary>Accès avancés</summary><p>Les outils manuels restent disponibles pour une intervention ponctuelle.</p><Link href="/gestion?vue=dependances&mode=manuel">Ouvrir les outils manuels de dépendances<ArrowUpRight size={14} aria-hidden="true" /></Link></details>
  </>;
}
