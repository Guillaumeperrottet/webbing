import "server-only";
import { query } from "./db";
import type { DependencyDelivery } from "./dependency-workflow";

export async function dependencyDeliveries(): Promise<DependencyDelivery[]> {
  const rows = (await query<DependencyDelivery>(`WITH latest AS (
    SELECT DISTINCT ON (p.repository) p.repository,p.number,p.merged_sha,p.finished_at,u.title
    FROM ops_dependency_approvals p JOIN ops_dependency_updates u ON u.repository=p.repository AND u.number=p.number
    WHERE p.status='merged' AND p.merged_sha IS NOT NULL AND p.finished_at>now()-interval '30 days'
    ORDER BY p.repository,p.finished_at DESC,p.id DESC
  ) SELECT l.repository,l.number,l.title,l.merged_sha,l.finished_at AS merged_at,
    a.vercel_id AS project_id,coalesce(a.name,l.repository) AS name,d.commit_sha AS current_sha,
    (SELECT max(r.finished_at) FROM ops_releases r WHERE r.project_id=a.vercel_id AND r.status='succeeded'
      AND r.proof->>'sha'=l.merged_sha) AS published_at
    FROM latest l LEFT JOIN ops_applications a ON a.repository IN (l.repository,'https://github.com/'||l.repository,'https://github.com/'||l.repository||'.git','https://github.com/'||l.repository||'/') AND a.environment='production' AND a.archived_at IS NULL
    LEFT JOIN ops_deployments d ON d.deployment_id=a.current_deployment_id
    ORDER BY l.finished_at DESC,a.name`)).rows;
  return rows.map(row => ({ ...row, merged_at: new Date(row.merged_at).toISOString(), published_at: row.published_at ? new Date(row.published_at).toISOString() : null }));
}
