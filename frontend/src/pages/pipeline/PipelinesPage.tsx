import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GitBranch, Plus, RefreshCw, Search, Trash2, Workflow } from 'lucide-react';
import { codePipelineApi, type PipelineSummary } from '../../lib/codePipelineApi';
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
import { PipelineStatusBadge, formatIso } from './PipelineUi';

export function PipelinesPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [pipelines, setPipelines] = useState<PipelineSummary[]>([]);
  const [filter, setFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PipelineSummary | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const res = await codePipelineApi.listPipelines();
    setPipelines(res.pipelines);
  });

  const totals = useMemo(
    () => ({
      running: pipelines.filter((p) => p.lastExecutionStatus === 'InProgress').length,
      failed: pipelines.filter((p) => p.lastExecutionStatus === 'Failed').length,
      stages: pipelines.reduce((n, p) => n + p.stageCount, 0),
    }),
    [pipelines],
  );

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return pipelines;
    return pipelines.filter(
      (p) => p.name.toLowerCase().includes(q) || p.lastExecutionStatus.toLowerCase().includes(q),
    );
  }, [pipelines, filter]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setActionLoading(true);
    try {
      await codePipelineApi.deletePipeline(deleteTarget.name);
      toast('success', 'Pipeline deleted', deleteTarget.name);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Pipelines</h1>
          <p className="page-description">
            AWS CodePipeline models and automates your release process. Open a pipeline to run it, watch stage
            progress, approve manual gates and manage stage transitions.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => navigate('/pipeline/create')}>
            <Plus size={15} /> Create pipeline
          </Button>
        </div>
      </div>

      <div className="stats-row">
        <Stat label="Pipelines" value={pipelines.length} icon={<Workflow size={17} />} />
        <Stat label="Running" value={totals.running} icon={<GitBranch size={17} />} />
        <Stat label="Failed last run" value={totals.failed} icon={<GitBranch size={17} />} />
        <Stat label="Stages" value={totals.stages} icon={<GitBranch size={17} />} />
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
            placeholder="Filter pipelines by name or status…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {pipelines.length} pipeline{pipelines.length === 1 ? '' : 's'}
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

      {!loading && !error && pipelines.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<Workflow size={28} />}
            title="No pipelines"
            description="Create a pipeline to connect source, build and deploy stages into one release workflow."
            action={
              <Button variant="primary" onClick={() => navigate('/pipeline/create')}>
                <Plus size={15} /> Create pipeline
              </Button>
            }
          />
        </div>
      )}

      {!loading && !error && pipelines.length > 0 && filtered.length === 0 && (
        <div className="card">
          <EmptyState title="No matching pipelines" description={`Nothing matches "${filter}".`} />
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Pipeline name</th>
                <th>Last execution</th>
                <th className="num-cell">Stages</th>
                <th className="num-cell">Version</th>
                <th>Last updated</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.name}>
                  <td
                    className="queue-name-cell"
                    onClick={() => navigate(`/pipeline/pipelines/${encodeURIComponent(p.name)}`)}
                  >
                    <div className="qname">{p.name}</div>
                    <div className="qurl mono">{p.arn}</div>
                  </td>
                  <td>
                    <PipelineStatusBadge status={p.lastExecutionStatus} />
                  </td>
                  <td className="num-cell">{p.stageCount || '—'}</td>
                  <td className="num-cell">{p.version}</td>
                  <td>{formatIso(p.updated)}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions">
                      <IconButton className="danger" title="Delete pipeline" onClick={() => setDeleteTarget(p)}>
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
        Tip: click a pipeline to see its stage graph, run it, and review past executions.
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete pipeline?"
        message={
          <>
            Delete pipeline <strong>{deleteTarget?.name}</strong>? Its execution history is removed. This cannot be
            undone.
          </>
        }
        confirmLabel="Delete pipeline"
        loading={actionLoading}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
