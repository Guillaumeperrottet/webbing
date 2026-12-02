import assert from "node:assert/strict";
import { test } from "node:test";
import { applicationBackup, applicationCard, applicationHealth } from "../src/lib/gestion/presentation";
import type { Application } from "../src/lib/gestion/data";
import type { DependencyUpdate, Repository } from "../src/lib/gestion/github";
import { dependencyDeliveryState, dependencyNextAction, dependencyRepositoryName, matchesDependencyFilter, suggestDependencyBatch, type DependencyDelivery } from "../src/lib/gestion/dependency-workflow";
import { projectMonitorData } from "../src/lib/gestion/project-monitor";

const now = Date.parse("2026-11-27T09:00:00Z");
const recent = new Date(now - 60_000).toISOString();
const backup = { backup_reported_at: recent, backup_state: "ok", backup_at: recent, backup_max_hours: 36 };

function proposal(repository: string, number: number, changes: Partial<DependencyUpdate> = {}): DependencyUpdate {
  return { repository, number, title: "Update a package", url: "https://github.com/example/app/pull/1", head_sha: "a".repeat(40), base_sha: "b".repeat(40),
    update_type: "patch", dependencies: [{ name: "package", type: "patch", version: "1.2.3" }], checks: [], ready: false, auto_eligible: true,
    reason: "Un contrôle est encore en attente.", checked_at: recent, updated_at: recent, approval_status: null, approval_error: null, approval_url: null,
    test_status: null, test_error: null, test_url: null, test_head_sha: null, test_base_sha: null, test_failure_kind: null, ...changes };
}
const repos = ["a", "b", "c", "d"].map(name => ({ full_name: `example/${name}`, integration_id: "connected", last_error: null } as Repository));

const monitoredRepo = { ...repos[0], last_sync_at: recent };
const monitoredApp = { id: "prod-a", name: "a", repository: "https://github.com/example/a", environment: "production", health_state: "disponible", health_at: recent,
  deployment_state: "READY", deployment_at: recent, ...backup, backup_required: true, url: "https://example.com" } as Application;

test("an update proposal, including failed proposal tests, is maintenance rather than a production incident", () => {
  const update = proposal("example/a", 1, { test_status: "failed", test_failure_kind: "preflight" });
  const [project] = projectMonitorData([monitoredRepo], [update], [monitoredApp], now);
  assert.equal(project.status, "updates");
  assert.deepEqual(project.reasons, []);
  assert.equal(project.applications[0].health.label, "Répond");
  assert.equal(project.updates, 1);
  assert.match(project.prompt, /versions majeures.*séparément/);
});

test("no open proposals cannot clear a stale or missing GitHub connection", () => {
  assert.equal(projectMonitorData([monitoredRepo], [], [monitoredApp], now)[0].status, "clear");
  for (const repo of [{ ...monitoredRepo, integration_id: null }, { ...monitoredRepo, last_error: "Access denied" }, { ...monitoredRepo, last_sync_at: new Date(now - 4 * 3_600_000).toISOString() }]) {
    const [project] = projectMonitorData([repo], [], [monitoredApp], now);
    assert.equal(project.status, "attention");
    assert.notEqual(project.sync.state, "disponible");
  }
});

test("production incidents, build failures and incomplete observations remain distinct", () => {
  const incident = projectMonitorData([monitoredRepo], [], [{ ...monitoredApp, health_state: "incident" }], now)[0];
  assert.equal(incident.status, "incident");
  const build = projectMonitorData([monitoredRepo], [], [{ ...monitoredApp, deployment_state: "ERROR" }], now)[0];
  assert.equal(build.status, "attention");
  assert.equal(build.applications[0].health.state, "disponible");
  const stale = projectMonitorData([monitoredRepo], [], [{ ...monitoredApp, health_state: "incident", health_at: new Date(now - 46 * 60_000).toISOString() }], now)[0];
  assert.equal(stale.status, "attention");
  const missingBackup = projectMonitorData([monitoredRepo], [], [{ ...monitoredApp, backup_state: "erreur" }], now)[0];
  assert.equal(missingBackup.status, "attention");
});

test("production applications without a registered repository stay visible; staging is excluded", () => {
  const unknown = { ...monitoredApp, id: "unregistered", name: "unknown", repository: null, url: null, health_state: null, health_at: null };
  const staging = { ...monitoredApp, id: "staging", environment: "staging", health_state: "incident" };
  const projects = projectMonitorData([monitoredRepo], [], [monitoredApp, unknown, staging], now);
  assert.equal(projects.length, 2);
  const unregistered = projects.find(project => project.name === "unknown")!;
  assert.equal(unregistered.status, "attention");
  assert.equal(unregistered.sync.label, "Non raccordé");
  assert.ok(unregistered.reasons.some(reason => reason.includes("adresse de production à renseigner")));
  assert.equal(projects.find(project => project.name === "a")?.applications.length, 1);
});

test("publication context matches the repository URLs stored in the application inventory", () => {
  for (const value of ["example/app", "https://github.com/example/app", "https://github.com/example/app.git", "https://github.com/example/app/"]) {
    assert.equal(dependencyRepositoryName(value), "example/app");
  }
  assert.equal(dependencyRepositoryName(null), "");
});

test("weekly suggestions are bounded, distinct and never select majors, unknown types or uncertain runs", () => {
  const candidates = [proposal("example/a", 1), proposal("example/a", 2), proposal("example/b", 1), proposal("example/c", 1), proposal("example/d", 1)];
  const selected = suggestDependencyBatch(candidates, candidates, repos);
  assert.equal(selected.length, 3);
  assert.equal(new Set(selected.map(update => update.repository)).size, 3);
  for (const changes of [{ update_type: "major" }, { update_type: "unknown" }, { auto_eligible: false }, { ready: true }, { test_status: "failed" }, { test_status: "requested" }]) {
    const update = proposal("example/a", 9, changes);
    assert.deepEqual(suggestDependencyBatch([update], [update], repos), [], JSON.stringify(changes));
  }
  const failedOldRevision = proposal("example/a", 10, { test_status: "failed", test_head_sha: "c".repeat(40) });
  assert.deepEqual(suggestDependencyBatch([failedOldRevision], [failedOldRevision], repos), [], "a stale failure must not become a suggested retry");
});

test("the batch respects the visible filter while considering hidden operations on the same project", () => {
  const patch = proposal("example/a", 1), major = proposal("example/b", 2, { update_type: "major" });
  const all = [patch, major];
  const majors = all.filter(update => matchesDependencyFilter(update, "major"));
  assert.deepEqual(majors, [major]);
  assert.deepEqual(suggestDependencyBatch(majors, all, repos), []);
  const hiddenBusy = proposal("example/a", 3, { approval_status: "requested", update_type: "major" });
  assert.deepEqual(suggestDependencyBatch([patch], [patch, hiddenBusy], repos), []);
  assert.deepEqual(suggestDependencyBatch([patch], [patch], [{ ...repos[0], last_error: "Access denied" }]), []);
  assert.equal(matchesDependencyFilter(patch, "small"), true);
  assert.equal(matchesDependencyFilter(major, "small"), false);
});

test("successful tests are distinguished from an approvable proposal and stale proof", () => {
  const passed = proposal("example/a", 1, { test_status: "success", test_head_sha: "a".repeat(40), test_base_sha: "b".repeat(40) });
  assert.match(dependencyNextAction(passed).label, /bloque/);
  assert.match(dependencyNextAction(passed).detail, /pas encore validable/);
  assert.equal(dependencyNextAction({ ...passed, ready: true }).label, "Examiner et valider");
  assert.equal(dependencyNextAction({ ...passed, base_sha: "c".repeat(40), ready: true }).label, "Retester la version actuelle");
  assert.equal(dependencyNextAction(passed, false).label, "Vérifier l’accès GitHub");
});

test("a merge is not shown as live without serving-version evidence", () => {
  const delivery: DependencyDelivery = { title: "Mise à jour de démonstration", repository: "example/a", name: "a", number: 1, merged_sha: "a".repeat(40), merged_at: recent, project_id: "project", current_sha: "b".repeat(40), published_at: null };
  assert.equal(dependencyDeliveryState(delivery).label, "Publication à vérifier");
  assert.equal(dependencyDeliveryState({ ...delivery, current_sha: delivery.merged_sha }).label, "En ligne");
  assert.equal(dependencyDeliveryState({ ...delivery, published_at: recent }).label, "Déjà publiée", "a historical publication does not describe the current version");
  assert.equal(dependencyDeliveryState({ ...delivery, merged_sha: "", current_sha: "" }).step, 2);
});

test("a past healthy result cannot present an unverified application as responding", () => {
  assert.equal(applicationHealth({ health_state: "disponible", health_at: recent }, now).state, "disponible");
  for (const health_at of [null, "invalid", new Date(now - 46 * 60_000).toISOString()]) {
    assert.equal(applicationHealth({ health_state: "disponible", health_at }, now).state, "unknown");
  }
  assert.equal(applicationHealth({ health_state: "unexpected", health_at: recent }, now).state, "unknown");
});

test("backup freshness requires both a recent NAS report and a successful recent archive", () => {
  assert.equal(applicationBackup(backup, now).state, "disponible");
  assert.equal(applicationBackup({ ...backup, backup_reported_at: new Date(now - 61 * 60_000).toISOString() }, now).label, "Rapport manquant");
  assert.equal(applicationBackup({ ...backup, backup_at: new Date(now - 37 * 3_600_000).toISOString() }, now).label, "Sauvegarde ancienne");
  assert.equal(applicationBackup({ ...backup, backup_at: "invalid" }, now).state, "incident");
  assert.equal(applicationBackup({ ...backup, backup_state: "erreur" }, now).state, "incident");
  assert.equal(applicationBackup({ ...backup, backup_reported_at: null }, now).state, "unknown");
});

test("the application attention filter includes missing required backups but accepts protected access", () => {
  const app = {
    id: "qa", name: "Application QA", slug: "qa", environment: "production", url: "https://qa.example.com", admin_url: null,
    health_state: "protege", health_at: recent, ...backup, backup_required: false, backup_reported_at: null,
    current_deployment_at: null, supabase_ref: null,
  } as Application;
  assert.equal(applicationCard(app, now).needsAttention, false);
  assert.equal(applicationCard(app, now).backup, null);
  assert.equal(applicationCard({ ...app, backup_required: true }, now).needsAttention, true);
  assert.equal(applicationCard({ ...app, backup_required: true, ...backup }, now).needsAttention, false);
  const historic = { ...app, environment: "staging", backup_reported_at: new Date(now - 72 * 3_600_000).toISOString() };
  assert.equal(applicationCard(historic, now).needsAttention, false, "stopped staging backups remain history rather than active backup alerts");
  assert.equal(applicationCard(historic, now).backup?.label, "Historique");
});
