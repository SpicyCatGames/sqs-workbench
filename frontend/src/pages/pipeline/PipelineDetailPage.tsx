import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Activity, FileCode2, GitBranch, Play, Square, Tags as TagsIcon, Trash2, Workflow } from 'lucide-react';
import {
  codePipelineApi,
  type PipelineDefinition,
  type PipelineExecutionSummary,
  type PipelineState,
} from '../../lib/codePipelineApi';
import { errorMessage, useToast } from '../../lib/context';
import { Button, ErrorState, SkeletonRows, Tabs, type TabDef } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useReload } from '../../lib/useReload';
import { PipelineStatusBadge, formatIso } from './PipelineUi';
import { PipelineOverviewTab } from './PipelineOverviewTab';
import { PipelineExecutionsTab } from './PipelineExecutionsTab';
import { PipelineDefinitionTab } from './PipelineDefinitionTab';
import { PipelineTagsTab } from './PipelineTagsTab';

const TABS: TabDef[] = [
  { id: 'overview', label: 'Stage graph', icon: <GitBranch size={14} /> },
  { id: 'executions', label: 'Executions', icon: <Activity size={14} /> },
  { id: 'definition', label: 'Definition', icon: <FileCode2 size={14} /> },
  { id: 'tags', label: 'Tags', icon: <TagsIcon size={14} /> },
];

export function PipelineDetailPage() {
  const { name: routeName } = useParams<{ name: string }>();
  const pipelineName = routeName ?? '';
  const navigate = useNavigate();
  const { toast } = useToast();

  const [definition, setDefinition] = useState<PipelineDefinition | null>(null);
  const [arn, setArn] = useState('');
  const [version, setVersion] = useState(0);
  const [created, setCreated] = useState('');
  const [updated, setUpdated] = useState('');
  const [state, setState] = useState<PipelineState | null>(null);
  const [executions, setExecutions] = useState<PipelineExecutionSummary[]>([]);
  const [tab, setTab] = useState('overview');
  const [runLoading, setRunLoading] = useState(false);
  const [stopLoading, setStopLoading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [execLoading, setExecLoading] = useState(true);
  const [execError, setExecError] = useState('');

  const loadExecutions = async () => {
    setExecLoading(true);
    setExecError('');
    try {
      const res = await codePipelineApi.listExecutions(pipelineName);
      setExecutions(res.executions);
    } catch (err) {
      setExecError(errorMessage(err));
    } finally {
      setExecLoading(false);
    }
  };

  const { loading, error, load } = useReload(async () => {
    const [detail, currentState] = await Promise.all([
      codePipelineApi.getPipeline(pipelineName),
      codePipelineApi.getPipelineState(pipelineName),
    ]);
    setDefinition(detail.definition);
    setArn(detail.arn);
    setVersion(currentState.version || detail.version);
    setCreated(detail.created);
    setUpdated(detail.updated);
    setState(currentState);
    await loadExecutions();
  }, [pipelineName]);

  const refreshState = async () => {
    try {
      setState(await codePipelineApi.getPipelineState(pipelineName));
    } catch {
      /* transient poll error — keep the last known state */
    }
    await loadExecutions();
  };

  const inProgress =
    !!state &&
    (state.stages.some((s) => s.status === 'InProgress') ||
      executions.some((e) => e.status === 'InProgress' || e.status === 'Stopping'));

  useEffect(() => {
    if (!inProgress || loading) return;
    const timer = window.setInterval(() => void refreshState(), 4000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inProgress, loading, pipelineName]);

  const latestExecution = [...executions].sort(
    (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime(),
  )[0];

  const handleRun = async () => {
    setRunLoading(true);
    try {
      const res = await codePipelineApi.startExecution(pipelineName);
      toast('success', 'Pipeline execution started', res.executionId);
      setTab('executions');
      await refreshState();
    } catch (err) {
      toast('error', 'Could not start the pipeline', errorMessage(err));
    } finally {
      setRunLoading(false);
    }
  };

  const handleStop = async () => {
    if (!latestExecution) return;
    setStopLoading(true);
    try {
      await codePipelineApi.stopExecution(pipelineName, latestExecution.id);
      toast('success', 'Stopping execution', latestExecution.id);
      await refreshState();
    } catch (err) {
      toast('error', 'Could not stop the execution', errorMessage(err));
    } finally {
      setStopLoading(false);
    }
  };

  const handleDelete = async () => {
    setDeleteLoading(true);
    try {
      await codePipelineApi.deletePipeline(pipelineName);
      toast('success', 'Pipeline deleted', pipelineName);
      navigate('/pipeline');
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="page">
      <div className="breadcrumbs">
        <Link to="/pipeline">CodePipeline</Link>
        <span className="sep">/</span>
        <Link to="/pipeline">Pipelines</Link>
        <span className="sep">/</span>
        <span>{pipelineName}</span>
      </div>

      <div className="detail-header-card">
        <div style={{ minWidth: 0 }}>
          <div className="detail-title-row">
            <h1 className="detail-name">{pipelineName}</h1>
            <PipelineStatusBadge status={state?.stages.find((s) => s.status === 'InProgress') ? 'InProgress' : executions[0]?.status ?? ''} />
            <span className="badge">version {version}</span>
          </div>
          <div className="detail-meta">
            <span className="mono">{arn || '—'}</span>
            {updated && <span>Last updated {formatIso(updated)}</span>}
            {created && <span>Created {formatIso(created)}</span>}
          </div>
        </div>
        <div className="page-actions">
          <Button
            variant="secondary"
            onClick={() => void handleStop()}
            loading={stopLoading}
            disabled={!latestExecution || latestExecution.status !== 'InProgress'}
          >
            <Square size={14} /> Stop
          </Button>
          <Button variant="primary" onClick={() => void handleRun()} loading={runLoading}>
            <Play size={14} /> Run pipeline
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={14} /> Delete
          </Button>
        </div>
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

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

      {!loading && !error && tab === 'overview' && (
        <PipelineOverviewTab
          name={pipelineName}
          state={state}
          stages={definition?.stages ?? []}
          onChanged={() => void refreshState()}
        />
      )}

      {!loading && !error && tab === 'executions' && (
        <PipelineExecutionsTab
          name={pipelineName}
          executions={executions}
          loading={execLoading}
          error={execError}
          onReload={() => void loadExecutions()}
          onChanged={() => void refreshState()}
        />
      )}

      {!loading && !error && tab === 'definition' && definition && (
        <PipelineDefinitionTab definition={definition} onSaved={() => void load()} />
      )}

      {!loading && !error && tab === 'tags' && arn && (
        <PipelineTagsTab arn={arn} onChanged={() => void load()} />
      )}

      {!loading && !error && tab === 'definition' && !definition && (
        <div className="card card-pad">
          <p className="muted" style={{ margin: 0 }}>
            <Workflow size={14} /> No definition loaded yet.
          </p>
        </div>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete pipeline?"
        message={
          <>
            Delete pipeline <strong>{pipelineName}</strong>? Its execution history is removed. This cannot be
            undone.
          </>
        }
        confirmLabel="Delete pipeline"
        loading={deleteLoading}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}
