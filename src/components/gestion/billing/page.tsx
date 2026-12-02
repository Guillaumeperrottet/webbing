import "./billing.css";
import Link from "next/link";
import { BarChart3, UsersRound, Activity, AppWindow, BookOpen, Cable, Cloud, Database, DatabaseBackup, FileCheck2, GitPullRequestArrow, ReceiptText, Server, ShieldCheck, Wrench } from "lucide-react";
import { billing } from "@/lib/gestion/billing";
import { swissToday } from "@/lib/gestion/billing/model";
import { navigationGroups } from "@/lib/gestion/navigation";
import { MobileNavigation } from "@/components/gestion/navigation";
import { Logout } from "@/components/gestion/controls";
import { BillingWorkspace } from "./workspace";
import { ClientsView, AnnualView } from "./reports-view";
import { validReportYear } from "@/lib/gestion/billing/reports";

const icons = { clients: UsersRound, activite: BarChart3, ensemble: Activity, applications: AppWindow, bases: Database, sauvegardes: DatabaseBackup, dependances: GitPullRequestArrow, deploiements: Cloud, maintenance: Wrench, connexions: Cable, securite: ShieldCheck, journal: BookOpen, devis: FileCheck2, factures: ReceiptText };
export async function BillingPage({ view, email, documentId, clientId, year }: { view: "devis" | "factures" | "clients" | "activite"; email: string; documentId?: string; clientId?: string; year?: string }) {
  const title = {devis: "Devis", factures: "Factures", clients: "Clients", activite: "Bilan annuel"}[view];
  const kind = view === "devis" ? "quote" : "invoice";
  const today = swissToday(), reportYear = validReportYear(year) ? year : undefined;
  let data;
  try { data = await billing().list(); }
  catch (error) { if ((error as { code?: string }).code !== "42P01") throw error; }
  return <div className="ops-shell">
    <aside className="ops-sidebar"><Link href="/gestion" className="ops-wordmark">webbing<span>gestion</span></Link><p className="ops-sidebar-caption">Ton centre de contrôle</p><nav aria-label="Gestion">{navigationGroups.map(group => <div className="ops-nav-group" key={group.label}><p className="ops-nav-group-label">{group.label}</p>{group.items.map(([key, label]) => { const Icon = icons[key]; return <Link key={key} href={key === "ensemble" ? "/gestion" : `/gestion?vue=${key}`} aria-current={key === view ? "page" : undefined}><Icon size={18} aria-hidden="true" /><span>{label}</span></Link>; })}</div>)}</nav><div className="ops-sidebar-bottom"><div><ShieldCheck size={17} aria-hidden="true" /><span>Session protégée par 2FA</span></div><Logout /><Link href="/">Ouvrir le site Webbing</Link></div></aside>
    <div className="ops-workspace"><header className="ops-topbar"><MobileNavigation view={view} counts={{}} email={email} /><span className="ops-breadcrumb">Gestion<span aria-hidden="true">/</span><strong>{title}</strong></span><div className="ops-topbar-actions"><span className="ops-user">{email}<ShieldCheck size={17} aria-label="Double authentification validée" /></span></div></header>
      <div className="ops-content"><div className="ops-page-heading"><div><p className="ops-eyebrow">WEBBING GESTION · ACTIVITÉ</p><h1>{title}</h1><p className="ops-lead">{{devis: "Préparer une proposition claire, puis la transformer en facture.", factures: "Créer tes factures et suivre les paiements, simplement.", clients: "Retrouver chaque client, ses documents et ses totaux.", activite: "Suivre les montants facturés, les paiements et ce qu’il reste à facturer."}[view]}</p></div></div>
        {process.env.WEBBING_BILLING_PREVIEW === "1" && <p className="ops-billing-preview-banner">Espace de test · Tu peux créer, finaliser et marquer des factures comme payées pour essayer.</p>}
        {data ? view === "clients" ? <ClientsView key={`clients-${clientId}-${reportYear}`} data={data} today={today} initialClient={clientId} initialYear={reportYear} /> : view === "activite" ? <AnnualView key={reportYear} data={data} today={today} initialYear={reportYear} /> : <BillingWorkspace key={kind} initial={data} kind={kind} today={today} initialDocumentId={documentId} /> : <section className="ops-panel ops-panel-padded"><Server size={24} aria-hidden="true" /><h2>Le module attend son initialisation.</h2><p>Les devis et factures seront disponibles après la préparation de leur espace de données.</p></section>}
        <footer className="ops-content-footer"><span>Webbing · Gestion privée</span><span>Heures affichées pour la Suisse</span></footer>
      </div>
    </div>
  </div>;
}
