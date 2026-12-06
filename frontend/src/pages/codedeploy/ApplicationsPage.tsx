import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, RefreshCw, Rocket, Search, Settings2, Trash2 } from 'lucide-react';
import { codeDeployApi, type DeployApplication } from '../../lib/codeDeployApi';
import { errorMessage, useToast } from '../../lib/context';
import { useReload } from '../../lib/useReload';
import {
  Button,
  EmptyState,
  ErrorState,
  IconButton,
  SkeletonRows,
  Stat,
  TextInput,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PlatformBadge, formatIso } from './CodeDeployUi';

export function ApplicationsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [applications, setApplications] = useState<DeployApplication[]>([]);
  const [filter, setFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DeployApplication | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const res = await codeDeployApi.listApplications();
    setApplications(res.applications);
  });

  const totals = useMemo(
    () => ({
      server: applications.filter((a) => a.computePlatform === 'Server').length,
      lambda: applications.filter((a) => a.computePlatform === 'Lambda').length,
      ecs: applications.filter((a) => a.computePlatform === 'ECS').length,
    }),
    [applications],
  );

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return applications;
    return applications.filter(
      (a) => a.name.toLowerCase().includes(q) || a.computePlatform.toLowerCase().includes(q),
    );
  }, [applications, filter]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await codeDeployApi.deleteApplication(deleteTarget.name);
      toast('success', 'Application deleted', deleteTarget.name);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">CodeDeploy applications</h1>
          <p className="page-description">
            CodeDeploy applications group the deployment groups, revisions and configurations used to release
            software to EC2 instances, Lambda functions or ECS services.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => navigate('/codedeploy/deployment-configs')}>
            <Settings2 size={15} /> Deployment configurations
          </Button>
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => navigate('/codedeploy/create')}>
            <Plus size={15} /> Create application
          </Button>
        </div>
      </div>

      <div className="stats-row">
        <Stat label="Applications" value={applications.length} icon={<Rocket size={17} />} />
        <Stat label="EC2 / on-premises" value={totals.server} icon={<Rocket size={17} />} />
        <Stat label="Lambda" value={totals.lambda} icon={<Rocket size={17} />} />
        <Stat label="ECS" value={totals.ecs} icon={<Rocket size={17} />} />
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 340 }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }}
          />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter applications by name or platform…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {applications.length} application{applications.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading && (
        <div className="table-wrap">
          <SkeletonRows rows={6} />
        </div>
      )}
      {!loading && error && (
        <div className="card">
          <ErrorState message={error} onRetry={() => void load()} />
        </div>
      )}

      {!loading && !error && applications.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<Rocket size={28} />}
            title="No CodeDeploy applications"
            description="Create an application to define what you deploy and how CodeDeploy shifts traffic."
            action={
              <Button variant="primary" onClick={() => navigate('/codedeploy/create')}>
                <Plus size={15} /> Create application
              </Button>
            }
          />
        </div>
      )}

      {!loading && !error && applications.length > 0 && filtered.length === 0 && (
        <div className="card">
          <EmptyState title="No matching applications" description={`Nothing matches "${filter}".`} />
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Application</th>
                <th>Compute platform</th>
                <th>Created</th>
                <th>GitHub</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.name}>
                  <td
                    className="queue-name-cell"
                    onClick={() => navigate(`/codedeploy/applications/${encodeURIComponent(a.name)}`)}
                  >
                    <div className="qname">{a.name}</div>
                    <div className="qurl mono">{a.id}</div>
                  </td>
                  <td>
                    <PlatformBadge platform={a.computePlatform} />
                  </td>
                  <td>{formatIso(a.createTime)}</td>
                  <td>{a.linkedToGitHub ? 'Linked' : <span className="muted">—</span>}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions">
                      <IconButton className="danger" title="Delete application" onClick={() => setDeleteTarget(a)}>
                        <Trash2 size={15} />
                      </IconButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="muted" style={{ marginTop: 14, fontSize: 12 }}>
        Tip: open an application to manage deployment groups and start deployments.
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete application?"
        message={
          <>
            Delete application <strong>{deleteTarget?.name}</strong>? All of its deployment groups and deployment
            history are removed. This cannot be undone.
          </>
        }
        confirmLabel="Delete application"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
