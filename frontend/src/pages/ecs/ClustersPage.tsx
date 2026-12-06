import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Boxes, Layers, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { ecsApi, type EcsCluster } from '../../lib/ecsApi';
import { errorMessage, useToast } from '../../lib/context';
import { useReload } from '../../lib/useReload';
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Modal,
  SkeletonRows,
  Stat,
  TextInput,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ClusterStatusBadge } from './EcsUi';

export function ClustersPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [clusters, setClusters] = useState<EcsCluster[]>([]);
  const [filter, setFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<EcsCluster | null>(null);

  const { loading, error, load } = useReload(async () => {
    const res = await ecsApi.listClusters();
    setClusters(res.clusters);
  });

  const totals = useMemo(
    () => ({
      services: clusters.reduce((n, c) => n + c.activeServicesCount, 0),
      running: clusters.reduce((n, c) => n + c.runningTasksCount, 0),
      pending: clusters.reduce((n, c) => n + c.pendingTasksCount, 0),
      instances: clusters.reduce((n, c) => n + c.registeredContainerInstancesCount, 0),
    }),
    [clusters],
  );

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return clusters;
    return clusters.filter(
      (c) =>
        c.clusterName.toLowerCase().includes(q) ||
        c.clusterArn.toLowerCase().includes(q) ||
        c.status.toLowerCase().includes(q) ||
        c.capacityProviders.some((p) => p.toLowerCase().includes(q)),
    );
  }, [clusters, filter]);

  const handleCreate = async () => {
    setSaving(true);
    setFormError('');
    try {
      const res = await ecsApi.createCluster(name);
      toast('success', 'Cluster created', res.clusterName);
      setCreateOpen(false);
      setName('');
      await load();
      navigate(`/ecs/clusters/${encodeURIComponent(res.clusterName)}`);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await ecsApi.deleteCluster(deleteTarget.clusterName);
      toast('success', 'Cluster deleted', deleteTarget.clusterName);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Clusters</h1>
          <p className="page-description">
            Amazon ECS clusters group the services and tasks that run your containers. Open a cluster to manage its services, tasks and container instances.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => { setFormError(''); setCreateOpen(true); }}>
            <Plus size={15} /> Create cluster
          </Button>
        </div>
      </div>

      <div className="stats-row">
        <Stat label="Clusters" value={clusters.length} icon={<Boxes size={17} />} />
        <Stat label="Active services" value={totals.services} icon={<Layers size={17} />} />
        <Stat label="Running tasks" value={totals.running} icon={<Boxes size={17} />} />
        <Stat label="Container instances" value={totals.instances} icon={<Boxes size={17} />} />
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 340 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter clusters by name, ARN or capacity provider…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {clusters.length} cluster{clusters.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading && <div className="table-wrap"><SkeletonRows rows={6} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}

      {!loading && !error && clusters.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<Boxes size={28} />}
            title="No clusters"
            description="Create a cluster to start running container workloads."
            action={<Button variant="primary" onClick={() => setCreateOpen(true)}><Plus size={15} /> Create cluster</Button>}
          />
        </div>
      )}

      {!loading && !error && clusters.length > 0 && filtered.length === 0 && (
        <div className="card"><EmptyState title="No matching clusters" description={`Nothing matches "${filter}".`} /></div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Cluster name</th>
                <th>Status</th>
                <th className="num-cell">Services</th>
                <th className="num-cell">Running tasks</th>
                <th className="num-cell">Pending tasks</th>
                <th className="num-cell">Container instances</th>
                <th>Capacity providers</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.clusterArn || c.clusterName}>
                  <td className="queue-name-cell" onClick={() => navigate(`/ecs/clusters/${encodeURIComponent(c.clusterName)}`)}>
                    <div className="qname">{c.clusterName}</div>
                    <div className="qurl mono">{c.clusterArn}</div>
                  </td>
                  <td><ClusterStatusBadge status={c.status} /></td>
                  <td className="num-cell">{c.activeServicesCount}</td>
                  <td className="num-cell">{c.runningTasksCount}</td>
                  <td className="num-cell">{c.pendingTasksCount}</td>
                  <td className="num-cell">{c.registeredContainerInstancesCount}</td>
                  <td>{c.capacityProviders.length ? c.capacityProviders.join(', ') : <span className="muted">—</span>}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions">
                      <IconButton className="danger" title="Delete cluster" onClick={() => setDeleteTarget(c)}>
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

      <Modal
        open={createOpen}
        title="Create cluster"
        subtitle="Clusters are a logical grouping of tasks and services."
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleCreate()} loading={saving} disabled={!name.trim()}>Create</Button>
          </>
        }
      >
        {formError && <div className="inline-error">{formError}</div>}
        <Field label="Cluster name" hint="Letters, numbers, hyphens and underscores. Must be unique in this region.">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="my-cluster" spellCheck={false} />
        </Field>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete cluster?"
        message={
          <>
            Delete cluster <strong>{deleteTarget?.clusterName}</strong>? The cluster must have no running tasks or active services.
          </>
        }
        confirmLabel="Delete cluster"
        loading={saving}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
