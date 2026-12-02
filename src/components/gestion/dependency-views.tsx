import Link from 'next/link';
import { GitPullRequestArrow, ExternalLink, Search, ChevronRight, ArrowRight } from 'lucide-react';
import type { Repository, DependencyUpdate } from '@/lib/gestion/github';
import type { Integration } from '@/lib/gestion/providers';
import { disconnectGitHub } from '@/app/gestion/actions';
import { GitHubConnectionForm, RefreshDependencies, ApproveDependency, LaunchDependencyTests } from './dependency-controls';
import { DependencyBatchPicker, DependencyProgressRefresh, DependencyBatchHistory } from './dependency-batches';
import { dependencyTestState, testStateLabels, type BatchResult } from '@/lib/gestion/dependency-test-state';
import { dependencyFilters, dependencyKinds, dependencyNextAction, matchesDependencyFilter, type DependencyDelivery } from '@/lib/gestion/dependency-workflow';
import { DependencyPublications, DependencySteps } from './dependency-progress';
function date(value: string | null) { return value ? new Date(value).toLocaleString('fr-CH', { timeZone: 'Europe/Zurich', dateStyle: 'short', timeStyle: 'short' }) : 'Pas encore synchronisé'; }

export function DependencyView({ repositories, updates, filter = 'all', page = 1, batches = [], repository = '', search = '', deliveries = [] }: {
  repositories: Repository[]; updates: DependencyUpdate[]; filter?: string; page?: number; batches?: BatchResult[];
  repository?: string; search?: string; deliveries?: DependencyDelivery[];
}) {
  const selected = dependencyFilters.some(([key]) => key === filter) ? filter : 'all';
  const selectedRepository = repositories.some(repo => repo.full_name === repository) ? repository : '';
  const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr');
  const term = normalize(search.trim());
  const pool = updates.filter(update => (!selectedRepository || update.repository === selectedRepository) && normalize(`${update.title} ${update.repository} #${update.number} ${update.dependencies.map(d => d.name).join(' ')}`).includes(term));
  const filtered = pool.filter(update => matchesDependencyFilter(update, selected));
  const groups = repositories.map(repo => ({ repo, proposals: filtered.filter(update => update.repository === repo.full_name) }))
    .filter(group => group.proposals.length > 0).map(group => ({ ...group, proposals: [...group.proposals].sort((a, b) => dependencyNextAction(a).rank - dependencyNextAction(b).rank || b.number - a.number) }))
    .sort((a, b) => dependencyNextAction(a.proposals[0], !!a.repo.integration_id && !a.repo.last_error).rank - dependencyNextAction(b.proposals[0], !!b.repo.integration_id && !b.repo.last_error).rank || a.repo.full_name.localeCompare(b.repo.full_name));
  const totalPages = Math.max(1, Math.ceil(groups.length / 6));
  const currentPage = Math.min(totalPages, Number.isSafeInteger(page) && page > 0 ? page : 1);
  const visible = groups.slice((currentPage - 1) * 6, currentPage * 6);
  const href = (key = selected, target = 1) => {
    const params = new URLSearchParams({ vue: 'dependances', mode: 'manuel', filtre: key });
    if (selectedRepository) params.set('depot', selectedRepository);
    if (search.trim()) params.set('recherche', search.trim());
    if (target > 1) params.set('page', String(target));
    return `/gestion?${params}`;
  };
  const active = batches.some(batch => batch.status === 'running' || batch.status === 'checking');
  const pending = active || updates.some(update => dependencyTestState(update) === 'pending' || update.approval_status === 'requested');
  const connected = repositories.filter(repo => repo.integration_id && !repo.last_error).length;
  const scopedDeliveries = deliveries.filter(delivery => !selectedRepository || delivery.repository === selectedRepository);
  return <>
    <p className="ops-monitor-manual-back"><Link href="/gestion?vue=dependances">← Retour au suivi des projets</Link><span>Outils manuels · tests et validations uniquement à ta demande</span></p>
    <div className="ops-inline-tools ops-view-tools"><p className="ops-notice">Une application à la fois, du choix des mises à jour à leur mise en ligne.</p><RefreshDependencies /></div>
    {connected === 0 && <section className="ops-callout"><GitPullRequestArrow size={26} aria-hidden="true" /><div><h2>Raccorder GitHub</h2><p>Ajoute l’accès dédié pour suivre les propositions et les valider ici.</p><Link href="/gestion?vue=connexions">Raccorder GitHub</Link></div></section>}
    <section className="ops-maintenance-guide" aria-label="Comment mettre à jour une application"><div><h2>Par quoi commencer ?</h2><p>Choisis une petite mise à jour, puis confirme un lot de 1 à 3 projets. Après les tests, tu valides les changements et vérifies leur publication.</p><Link href={href('small')}>Voir les petites mises à jour<ArrowRight size={15} aria-hidden="true" /></Link></div><div><DependencySteps step={0} /><span>Tests et fusions à ta demande · publication avec confirmation et 2FA</span></div></section>
    <div className="ops-stats ops-stats-three"><div><span>Projets à maintenir</span><strong>{new Set(updates.map(update => update.repository)).size}</strong><small>{updates.length} propositions · {connected} / {repositories.length} dépôts raccordés</small></div><div><span>Prêtes à valider</span><strong>{updates.filter(update => update.ready).length}</strong><small>Après examen des changements</small></div><div><span>À examiner séparément</span><strong>{updates.filter(update => ['major', 'unknown'].includes(update.update_type)).length}</strong><small>{updates.filter(update => update.update_type === 'major').length} majeures · {updates.filter(update => update.update_type === 'unknown').length} types à confirmer</small></div></div>
    <DependencyPublications deliveries={scopedDeliveries} />
    <section className="ops-panel ops-update-filters" aria-label="Rechercher et filtrer les mises à jour">
      <form key={`${search}:${selectedRepository}:${selected}`} method="get" action="/gestion" className="ops-table-toolbar"><input type="hidden" name="vue" value="dependances" /><input type="hidden" name="mode" value="manuel" /><input type="hidden" name="filtre" value={selected} />
        <div className="ops-search"><Search size={18} aria-hidden="true" /><label className="ops-sr-only" htmlFor="ops-update-search">Rechercher une mise à jour</label><input type="search" name="recherche" id="ops-update-search" defaultValue={search} placeholder="Paquet, application ou numéro de proposition…" /></div>
        <label className="ops-filter-select"><span className="ops-sr-only">Dépôt des mises à jour</span><select name="depot" defaultValue={selectedRepository}><option value="">Toutes les applications</option>{repositories.map(repo => <option key={repo.full_name} value={repo.full_name}>{repo.full_name.split('/')[1]}</option>)}</select></label>
        <button className="ops-button ops-button-secondary">Filtrer</button>{(selectedRepository || search.trim() || selected !== 'all') && <Link className="ops-clear-filters" href="/gestion?vue=dependances&mode=manuel">Effacer les filtres</Link>}
      </form>
      <nav className="ops-filter-chips" aria-label="État des mises à jour">{dependencyFilters.map(([key, label]) => <Link className="ops-filter-chip" aria-current={selected === key ? 'page' : undefined} href={href(key)} key={key}>{label}<span>{pool.filter(update => matchesDependencyFilter(update, key)).length}</span></Link>)}</nav>
    </section>
    <details className="ops-panel ops-disclosure ops-batch-disclosure" id="lot-de-tests" open={active}><summary><div><strong>Préparer un lot de tests</strong><span>À partir des résultats filtrés ci-dessus · 3 projets maximum</span></div><span className={`ops-badge ops-state-${active ? 'warning' : 'unknown'}`}>{active ? 'Lot en cours' : 'À ta demande'}</span></summary><div className="ops-disclosure-body"><DependencyBatchPicker key={`${selectedRepository}:${search}:${selected}`} repositories={repositories} updates={filtered} allUpdates={updates} active={active} /></div></details>
    <DependencyProgressRefresh active={pending} />
    {batches.length > 0 && <details className="ops-panel ops-disclosure" open={active}><summary><div><strong>Derniers lots confirmés</strong><span>Résultats et journaux des exécutions précédentes</span></div></summary><div className="ops-disclosure-body"><DependencyBatchHistory batches={batches} /></div></details>}
    <div className="ops-list-heading"><h2>Par application{selectedRepository ? ` · ${selectedRepository.split('/')[1]}` : ''}</h2><span role="status">{filtered.length} proposition{filtered.length > 1 ? 's' : ''} · {groups.length} projet{groups.length > 1 ? 's' : ''}{totalPages > 1 ? ` · page ${currentPage} / ${totalPages}` : ''}</span></div>
    {visible.map(({ repo, proposals }) => {
      const connectedRepo = !!repo.integration_id && !repo.last_error;
      const next = dependencyNextAction(proposals[0], connectedRepo);
      const publicationHref = `/gestion?${new URLSearchParams({ vue: 'deploiements', retour: repo.full_name })}`;
      return <details className="ops-panel ops-project-maintenance" key={repo.full_name} open={!!selectedRepository || proposals.some(update => update.ready || dependencyTestState(update) === 'pending' || update.approval_status === 'requested')}>
        <summary><span className="ops-app-initial" aria-hidden="true">{repo.full_name.split('/')[1][0].toUpperCase()}</span><div><h3>{repo.full_name.split('/')[1]}</h3><p>{proposals.length} proposition{proposals.length > 1 ? 's' : ''} dans cette vue · {proposals.filter(update => update.update_type === 'major').length} majeure(s)</p></div><span className={`ops-badge ops-state-${next.tone}`}>{next.label}</span><ChevronRight className="ops-disclosure-chevron" size={18} aria-hidden="true" /></summary>
        <div className="ops-project-maintenance-body"><div className="ops-project-next"><div><strong>Prochaine action</strong><p>{next.detail}</p>{repo.last_error && <p className="ops-error">{repo.last_error}</p>}</div><DependencySteps step={next.step} /></div>
          {['small', 'review'].map(category => {
            const choices = proposals.filter(update => ['patch', 'minor'].includes(update.update_type) === (category === 'small'));
            if (!choices.length) return null;
            return <section className="ops-proposal-category" key={category} aria-label={category === 'small' ? 'Petites mises à jour' : 'Versions majeures et types à examiner'}><h4>{category === 'small' ? 'Petites mises à jour' : 'Versions majeures et types à examiner'}</h4>{category === 'review' && <p>À examiner personnellement : une majeure peut demander une migration, et un type non confirmé ne permet pas de juger l’ampleur du changement.</p>}{choices.map(update => {
              const state = dependencyTestState(update), action = dependencyNextAction(update, connectedRepo);
              return <details className="ops-update ops-update-disclosure ops-maintenance-proposal" key={update.number} open={update.ready}><summary><span className="ops-proposal-number">#{update.number}</span><div className="ops-update-summary-text"><strong>{dependencyKinds[update.update_type] || 'Type à examiner'}</strong><p>{update.title}</p></div><span className={`ops-badge ops-state-${action.tone}`}>{testStateLabels[state]}</span><ChevronRight className="ops-disclosure-chevron" size={16} aria-hidden="true" /></summary><div className="ops-update-body"><p className="ops-proposal-packages">{update.dependencies.map(dependency => `${dependency.name}${dependency.version ? ` → ${dependency.version}` : ''}`).join(' · ') || 'Le détail des paquets est à examiner dans les changements GitHub.'}</p><div className="ops-proposal-next"><strong>{action.label}</strong><p>{action.detail}</p></div>
                {update.ready && update.update_type === 'major' && <p className="ops-notice">Version majeure : vérifie la compatibilité et les migrations nécessaires avant ta validation personnelle.</p>}
                <div className="ops-update-actions"><a className="ops-button ops-button-secondary" href={update.url} target="_blank" rel="noopener noreferrer">Voir les changements<ExternalLink size={14} aria-hidden="true" /></a>{!connectedRepo ? <Link href="/gestion?vue=connexions">Vérifier la connexion GitHub</Link> : <><LaunchDependencyTests update={update} /><ApproveDependency update={update} publicationHref={publicationHref} /></>}</div>
                <details className="ops-technical-details"><summary>Détails des contrôles</summary><p>{update.reason}</p><div className="ops-service-row">{update.checks.map((check, index) => <span className="ops-badge ops-state-unknown" key={`${check.name}:${index}`}>{check.url ? <a href={check.url} target="_blank" rel="noopener noreferrer">{check.name} · {check.conclusion || check.status}</a> : `${check.name} · ${check.conclusion || check.status}`}</span>)}</div><p>Dernier contrôle : {date(update.checked_at)} · révision {update.head_sha.slice(0, 7)}</p></details>
              </div></details>;
            })}</section>;
          })}
        </div>
      </details>;
    })}
    {filtered.length === 0 && <section className="ops-directory-empty"><Search size={24} aria-hidden="true" /><h2>Aucune proposition dans cette vue</h2><p>{connected ? 'Change les filtres pour retrouver les autres propositions.' : 'Les propositions apparaîtront après le raccordement GitHub.'}</p><Link className="ops-button ops-button-secondary" href="/gestion?vue=dependances&mode=manuel">Voir toutes les propositions</Link></section>}
    {totalPages > 1 && <nav className="ops-pagination" aria-label="Pages des applications"><span>{currentPage > 1 && <Link className="ops-button ops-button-secondary" href={href(selected, currentPage - 1)}>Précédent</Link>}</span><span>Page {currentPage} sur {totalPages}</span><span>{currentPage < totalPages && <Link className="ops-button ops-button-secondary" href={href(selected, currentPage + 1)}>Suivant</Link>}</span></nav>}
    <details className="ops-panel ops-disclosure"><summary><div><strong>Configuration des dépôts</strong><span>Accès GitHub, contrôles et dernière synchronisation</span></div><span className="ops-section-count">{repositories.length}</span></summary><div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>Dépôt</th><th>Contrôles</th><th>Mises à jour</th><th>Synchronisation</th></tr></thead><tbody>{repositories.map(repo => <tr key={repo.full_name}><td><strong>{repo.full_name.split('/')[1]}</strong>{repo.last_error && <span className="ops-error">{repo.last_error}</span>}</td><td>{repo.setup_pr_url && repo.setup_state !== 'installed' && <a href={repo.setup_pr_url} target="_blank" rel="noopener noreferrer">Voir l’installation</a>}{repo.ci_configured ? 'Configurés' : 'Installation en cours'}</td><td>{repo.setup_state === 'installed' ? 'Tests et validation manuels' : 'Installation en cours'}</td><td>{date(repo.last_sync_at)}</td></tr>)}</tbody></table></div></details>
  </>;
}
export function GitHubConnections({repositories,connections}:{repositories:Repository[];connections:Integration[]}){return <><section className="ops-panel ops-panel-padded"><GitPullRequestArrow size={25} aria-hidden="true"/><h2>Raccorder les mises à jour GitHub</h2><GitHubConnectionForm repositories={repositories}/></section><section className="ops-panel ops-panel-padded"><h2>Accès GitHub de Webbing</h2>{connections.filter(c=>c.provider==='github').map(c=><div className="ops-collector-row" key={c.id}><strong>{c.name}</strong><p>{repositories.filter(r=>r.integration_id===c.id).map(r=>r.full_name.split('/')[1]).join(', ')}</p><p className="ops-hint">Dernière synchronisation : {date(c.last_sync_at)}</p>{c.last_error&&<p className="ops-error">{c.last_error}</p>}<form action={disconnectGitHub}><input type="hidden" name="id" value={c.id}/><button className="ops-button ops-button-secondary">Retirer l’accès de Webbing</button></form></div>)}</section></>;}
