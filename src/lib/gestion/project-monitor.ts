import type { Application } from "./data";
import type { DependencyUpdate, Repository } from "./github";
import { applicationBackup, applicationHealth, displayDate, type DisplayStatus } from "./presentation";
import { dependencyRepositoryName } from "./dependency-workflow";

export type ProjectMonitor = {
  id: string; name: string; repository: string; status: "incident" | "attention" | "updates" | "clear";
  label: string; tone: string; reasons: string[]; updates: number; majors: number; uncertain: number;
  sync: DisplayStatus; syncedAt: string; prompt: string;
  applications: { name: string; health: DisplayStatus; build: DisplayStatus; backup: DisplayStatus; checkedAt: string; buildAt: string; backupAt: string; url: string | null }[];
  proposals: { number: number; title: string; url: string; kind: string }[];
};

function buildState(state: string | null): DisplayStatus {
  if (state === "READY") return { label: "Réussi", state: "disponible" };
  if (state === "ERROR") return { label: "Échoué", state: "incident" };
  if (state === "CANCELED") return { label: "Annulé", state: "warning" };
  if (["BUILDING", "QUEUED", "INITIALIZING"].includes(state || "")) return { label: "En cours", state: "unknown" };
  return { label: "Non reçu", state: "unknown" };
}

export function projectMonitorData(repositories: Repository[], updates: DependencyUpdate[], apps: Application[], now = Date.now()): ProjectMonitor[] {
  const production = apps.filter(app => app.environment === "production");
  const groups: { id: string; repository: Repository | null; apps: Application[] }[] = repositories.map(repository => ({ id: repository.full_name, repository, apps: production.filter(app => dependencyRepositoryName(app.repository) === repository.full_name) }));
  for (const app of production) {
    if (groups.some(group => group.apps.some(item => item.id === app.id))) continue;
    const name = dependencyRepositoryName(app.repository);
    const group = groups.find(item => item.id === name);
    if (group) group.apps.push(app);
    else groups.push({ id: name || app.id, repository: null, apps: [app] });
  }
  const projects = groups.map(({ id, repository, apps: projectApps }) => {
    const candidate = repository?.full_name || dependencyRepositoryName(projectApps[0]?.repository || null);
    const source = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(candidate) ? candidate : "";
    const proposals = updates.filter(update => update.repository === source).map(update => ({ number: update.number, title: update.title, url: update.url, kind: update.update_type }));
    const synced = Date.parse(repository?.last_sync_at || "");
    const syncRecent = !!repository?.integration_id && !repository.last_error && Number.isFinite(synced) && synced <= now + 300_000 && now - synced <= 3 * 3_600_000;
    const sync: DisplayStatus = { label: !repository?.integration_id ? "Non raccordé" : repository.last_error ? "Accès à vérifier" : syncRecent ? "Synchronisé" : "À actualiser", state: syncRecent ? "disponible" : "unknown" };
    const applications = projectApps.map(app => ({ name: app.name, health: applicationHealth(app, now), build: buildState(app.deployment_state),
      backup: app.backup_required ? applicationBackup(app, now) : { label: "Non requise", state: "unknown" },
      checkedAt: displayDate(app.health_at), buildAt: displayDate(app.deployment_at), backupAt: displayDate(app.backup_at), url: app.url }));
    const reasons: string[] = [];
    const incident = applications.some(app => ["incident", "injoignable", "redirection"].includes(app.health.state));
    for (let i = 0; i < applications.length; i++) {
      const app = applications[i];
      if (!["disponible", "protege"].includes(app.health.state)) reasons.push(!app.url ? `${app.name} : adresse de production à renseigner pour le contrôle HTTP.` : `${app.name} : ${app.health.label.toLocaleLowerCase("fr")}.`);
      if (["incident", "warning"].includes(app.build.state)) reasons.push(`${app.name} : dernier build ${app.build.label.toLocaleLowerCase("fr")}, à examiner avant une publication.`);
      if (app.build.label === "Non reçu") reasons.push(`${app.name} : suivi du build à compléter.`);
      if (projectApps[i].backup_required && app.backup.state !== "disponible") reasons.push(`${app.name} : sauvegarde ${app.backup.label.toLocaleLowerCase("fr")}.`);
    }
    if (!syncRecent) reasons.push("Le suivi GitHub des dépendances reste à vérifier.");
    if (!applications.length) reasons.push("Aucune application de production associée à ce dépôt.");
    const status: ProjectMonitor["status"] = incident ? "incident" : reasons.length ? "attention" : proposals.length ? "updates" : "clear";
    const name = repository?.full_name.split("/")[1] || projectApps[0]?.name || id;
    const labels = { incident: "Incident signalé", attention: "À vérifier", updates: "Maintenance proposée", clear: "Aucune alerte connue" };
    const prompt = [
      `Projet : ${name}${source ? ` — https://github.com/${source}` : " (retrouve son dépôt avant de modifier le code)"}.`,
      "Analyse l’état du projet et prépare les mises à jour de dépendances nécessaires.",
      ...(reasons.length ? ["Points signalés par Webbing (à confirmer) :", ...reasons.map(reason => `- ${reason}`)] : []),
      ...(proposals.length ? ["Propositions GitHub connues :", ...proposals.slice(0, 8).map(proposal => `- #${proposal.number} ${proposal.title} : ${proposal.url}`), ...(proposals.length > 8 ? [`- ${proposals.length - 8} autres propositions à examiner sur GitHub.`] : [])] : ["Vérifie les versions et les vulnérabilités : aucune proposition ouverte connue ne garantit l’absence de problème."]),
      "Reprends les propositions existantes et identifie celles déjà remplacées. Distingue les problèmes des propositions et les incidents de production.",
      "Traite les versions majeures et migrations séparément et attends ma validation avant leur intégration.",
      "Respecte les instructions du dépôt et le travail local. Exécute les tests, le typage, le lint et le build adaptés, sans lancer de tests GitHub en masse.",
      "Respecte le circuit de publication du projet. Termine par les changements, les tests réellement exécutés, les éventuels blocages et la révision poussée ou publiée.",
    ].join("\n");
    return { id, name, repository: source, status, label: labels[status], tone: incident ? "incident" : status === "attention" ? "warning" : status === "updates" ? "unknown" : "disponible",
      reasons, updates: proposals.length, majors: proposals.filter(proposal => proposal.kind === "major").length, uncertain: proposals.filter(proposal => proposal.kind === "unknown").length,
      sync, syncedAt: displayDate(repository?.last_sync_at || null), applications, proposals, prompt };
  });
  const rank = { incident: 0, attention: 1, updates: 2, clear: 3 };
  return projects.sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name));
}
