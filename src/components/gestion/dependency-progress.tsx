import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { dependencyDeliveryState, type DependencyDelivery } from "@/lib/gestion/dependency-workflow";
import { publicationProjects } from "@/lib/gestion/releases";

export function DependencySteps({ step }: { step: number }) {
  return <ol className="ops-maintenance-steps" aria-label="Progression de la mise à jour">{["Tester", "Valider", "Publier", "En ligne"].map((label, index) => <li key={label} aria-current={index === step ? "step" : undefined} data-complete={index < step || step === 3}><span aria-hidden="true">{index < step || step === 3 ? <Check size={12} /> : index + 1}</span>{label}</li>)}</ol>;
}

export function DependencyPublications({ deliveries }: { deliveries: DependencyDelivery[] }) {
  if (!deliveries.length) return null;
  return <section className="ops-panel ops-dependency-deliveries" aria-labelledby="dependency-publication-title"><div className="ops-panel-heading"><div><h2 id="dependency-publication-title">Après la validation</h2><p className="ops-hint">Dernière fusion confirmée par projet, sur les 30 derniers jours.</p></div></div><div>{deliveries.map(delivery => {
    const state = dependencyDeliveryState(delivery);
    const manual = publicationProjects.some(project => project.id === delivery.project_id);
    const params = new URLSearchParams({ vue: "deploiements", retour: delivery.repository });
    if (delivery.project_id) params.set("application", delivery.project_id);
    return <article key={`${delivery.repository}:${delivery.number}:${delivery.project_id}`} className="ops-delivery-row"><div><strong>{delivery.name.split("/").pop()}</strong><span className={`ops-badge ops-state-${state.tone}`}>{state.label}</span><p>{delivery.title} · #{delivery.number}</p><p className="ops-hint">{state.detail}</p>{!manual && <p className="ops-hint">La publication de ce projet se vérifie dans Vercel.</p>}<span className="ops-muted">Révision {delivery.merged_sha.slice(0, 7)} · validée le {new Date(delivery.merged_at).toLocaleDateString("fr-CH", { timeZone: "Europe/Zurich" })}</span></div><div><DependencySteps step={state.step} />{manual ? <Link className="ops-button ops-button-secondary" href={`/gestion?${params}`}>{state.step === 3 ? "Voir le déploiement" : "Vérifier la publication"}<ArrowRight size={15} aria-hidden="true" /></Link> : <a className="ops-button ops-button-secondary" href={`https://vercel.com/guillaumes-projects-faaa7c9a/${encodeURIComponent(delivery.repository.split('/')[1])}/deployments`} target="_blank" rel="noopener noreferrer">Voir dans Vercel<ArrowRight size={15} aria-hidden="true" /></a>}</div></article>;
  })}</div></section>;
}
