import type { DependencyUpdate, Repository } from "./github";
import { dependencyTestState, MAX_MANUAL_TESTS } from "./dependency-test-state";

export const dependencyKinds: Record<string, string> = {
  patch: "Correctif", minor: "Version mineure", major: "Version majeure", unknown: "Type à examiner",
};
export function dependencyRepositoryName(value: string | null) {
  return (value || "").replace(/^https:\/\/github\.com\//, "").replace(/\/$/, "").replace(/\.git$/, "");
}
export const dependencyFilters = [
  ["all", "Toutes"], ["small", "Petites mises à jour"], ["major", "Majeures"], ["unknown", "À examiner"],
  ["ready", "À valider"], ["untested", "À tester"], ["pending", "En cours"], ["failed", "Échecs"],
  ["not_started", "Non démarrées"], ["stale", "À retester"], ["passed", "Tests réussis"],
] as const;
export function matchesDependencyFilter(update: DependencyUpdate, filter: string) {
  return filter === "all" || filter === "small" && ["patch", "minor"].includes(update.update_type)
    || filter === "ready" && update.ready || filter === update.update_type || filter === dependencyTestState(update);
}
export function dependencyNextAction(update: DependencyUpdate, connected = true) {
  const state = dependencyTestState(update);
  if (!connected) return { label: "Vérifier l’accès GitHub", detail: "Raccorde ce projet avant de lancer des tests ou de valider une mise à jour.", step: 0, tone: "warning", rank: 0 };
  if (update.approval_status === "requested") return { label: "Suivre la validation", detail: "GitHub vérifie la proposition avant sa fusion. La publication sera une étape séparée.", step: 2, tone: "unknown", rank: 1 };
  if (state === "pending") return { label: "Attendre les résultats", detail: "Les tests sont en cours. Le suivi s’actualise pendant que cette page reste ouverte.", step: 0, tone: "unknown", rank: 2 };
  if (state === "stale") return { label: "Retester la version actuelle", detail: "Le code ou la branche cible a changé depuis les derniers tests.", step: 0, tone: "warning", rank: 5 };
  if (update.ready) return { label: "Examiner et valider", detail: "Les contrôles permettent la validation. Vérifie les changements avant de confirmer la fusion.", step: 1, tone: "disponible", rank: 0 };
  if (state === "failed") return { label: "Corriger avant de retester", detail: "Ouvre le journal pour identifier l’échec. Une correction du code peut être nécessaire.", step: 0, tone: "incident", rank: 3 };
  if (state === "not_started") return { label: "Vérifier le démarrage des tests", detail: update.test_error || "GitHub n’a pas exécuté les contrôles. Vérifie l’accès ou le quota avant un nouveau lancement.", step: 0, tone: "warning", rank: 4 };
  if (state === "passed") return { label: "Vérifier ce qui bloque la validation", detail: `Les tests ont réussi, mais la proposition n’est pas encore validable. ${update.reason}`, step: 1, tone: "warning", rank: 3 };
  return { label: "Examiner puis tester", detail: "Vérifie les changements proposés, puis lance les tests de cette proposition ou sélectionne-la dans ton lot.", step: 0, tone: "unknown", rank: 6 };
}

// A suggestion only selects candidates. Confirmation and all server-side checks
// stay in the existing batch flow. Never silently retry failed or uncertain runs.
export function suggestDependencyBatch(visible: DependencyUpdate[], all: DependencyUpdate[], repositories: Repository[]) {
  const busy = new Set(all.filter(update => dependencyTestState(update) === "pending" || update.approval_status === "requested").map(update => update.repository));
  const connected = new Set(repositories.filter(repo => repo.integration_id && !repo.last_error).map(repo => repo.full_name));
  const candidates = visible.filter(update => connected.has(update.repository) && !busy.has(update.repository)
    && ["patch", "minor"].includes(update.update_type) && update.auto_eligible && !update.ready
    && !["failed", "requested", "running"].includes(update.test_status || "")
    && ["untested", "stale"].includes(dependencyTestState(update)))
    .sort((a, b) => Number(a.update_type !== "patch") - Number(b.update_type !== "patch")
      || a.dependencies.length - b.dependencies.length || a.repository.localeCompare(b.repository) || b.number - a.number);
  const selected = new Map<string, DependencyUpdate>();
  for (const update of candidates) {
    if (!selected.has(update.repository)) selected.set(update.repository, update);
    if (selected.size === MAX_MANUAL_TESTS) break;
  }
  return [...selected.values()];
}

export type DependencyDelivery = {
  repository: string; number: number; title: string; merged_sha: string; merged_at: string;
  project_id: string | null; name: string; current_sha: string | null; published_at: string | null;
};
export function dependencyDeliveryState(delivery: DependencyDelivery) {
  const validRevision = /^[a-f0-9]{40}$/.test(delivery.merged_sha);
  if (validRevision && delivery.current_sha === delivery.merged_sha) return { label: "En ligne", detail: "Cette révision est la version en service connue de Webbing.", step: 3, tone: "disponible" };
  if (validRevision && delivery.published_at && Number.isFinite(Date.parse(delivery.published_at))) return { label: "Déjà publiée", detail: "La publication de cette révision a été vérifiée. Une autre révision est actuellement en service ou reste à vérifier.", step: 3, tone: "unknown" };
  return { label: "Publication à vérifier", detail: "La fusion est confirmée. Vérifie le build final et les changements inclus avant la mise en ligne.", step: 2, tone: "warning" };
}
