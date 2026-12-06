import { useState } from 'react';
import { RefreshCw, Square, XCircle } from 'lucide-react';
import {
  codePipelineApi,
  type PipelineExecutionDetail,
  type PipelineExecutionSummary,
} from '../../lib/codePipelineApi';
import { errorMessage, useToast } from '../../lib/context';
import {
  Button,
  ErrorState,
  IconButton,
  Modal,
  SkeletonRows,
  TextInput,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  ActionStatusBadge,
  PipelineStatusBadge,
  formatIso,
  shortExecutionId,
} from './PipelineUi';

interface Props {
  name: string;
  executions: PipelineExecutionSummary[];
  loading: boolean;
  error: string;
  onReload: () => void;
  onChanged: () => void;
}

export function PipelineExecutionsTab({ name, executions, loading, error, onReload, onChanged }: Props) {
  const { toast } = useToast();
  const [filter, setFilter] = useState('');
  const [detail, setDetail] = useState<PipelineExecutionDetail | null>(null);
  const [detailError, setDetailError] = useState('');
  const [detailLoading, setDetailLoading] = useState(false);
  const [stopTarget, setStopTarget] = useState<PipelineExecutionSummary | null>(null);
  const [stopping, setStopping] = useState(false);

  const openDetail = async (execution: PipelineExecutionSummary) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      setDetail(await codePipelineApi.getExecution(name, execution.id));
    } catch (err) {
      setDetailError(errorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleStop = async () => {
    if (!stopTarget) return;
    setStopping(true);
    try {
      await codePipelineApi.stopExecution(name, stopTarget.id);
      toast('success', 'Stopping execution', shortExecutionId(stopTarget.id));
      setStopTarget(null);
      onChanged();
    } catch (err) {
      toast('error', 'Could not stop execution', errorMessage(err));
    } finally {
      setStopping(false);
    }
  };

  const query = filter.trim().toLowerCase();
  const filtered = query
    ? executions.filter(
        (e) =>
          e.id.toLowerCase().includes(query) ||
          e.status.toLowerCase().includes(query) ||
          e.triggerType.toLowerCase().includes(query),
      )
    : executions;

  return (
    <>
      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 340 }}>
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter executions by ID, status or trigger…"
          />
        </div>
        <Button variant="ghost" size="sm" onClick={onReload} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
        </Button>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {executions.length} execution{executions.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading && (
        <div className="table-wrap">
          <SkeletonRows rows={5} />
        </div>
      )}
      {!loading && error && (
        <div className="card">
          <ErrorState message={error} onRetry={onReload} />
        </div>
      )}

      {!loading && !error && executions.length === 0 && (
        <div className="card card-pad">
          <p className="muted" style={{ margin: 0 }}>
            This pipeline has not run yet. Use <strong>Run pipeline</strong> to start an execution.
          </p>
        </div>
      )}

      {!loading && !error && executions.length > 0 && filtered.length === 0 && (
        <div className="card card-pad">
          <p className="muted" style={{ margin: 0 }}>
            Nothing matches “{filter}”.
          </p>
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Execution ID</th>
                <th>Status</th>
                <th>Trigger</th>
                <th>Source revisions</th>
                <th>Started</th>
                <th>Last update</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.id}>
                  <td className="queue-name-cell" onClick={() => void openDetail(e)}>
                    <div className="qname mono">{shortExecutionId(e.id)}</div>
                    <div className="qurl mono">{e.id}</div>
                  </td>
                  <td>
                    <PipelineStatusBadge status={e.status} />
                  </td>
                  <td>
                    {e.triggerType || '—'}
                    {e.triggerDetail && <div className="muted" style={{ fontSize: 11.5 }}>{e.triggerDetail}</div>}
                  </td>
                  <td style={{ maxWidth: 260 }}>
                    {e.sourceRevisions.length === 0 && <span className="muted">—</span>}
                    {e.sourceRevisions.map((r) => (
                      <div key={`${r.actionName}-${r.revisionId}`} className="mono" style={{ fontSize: 12 }}>
                        {r.revisionSummary || r.revisionId || r.actionName}
                      </div>
                    ))}
                  </td>
                  <td>{formatIso(e.startTime)}</td>
                  <td>{formatIso(e.lastUpdateTime)}</td>
                  <td onClick={(ev) => ev.stopPropagation()}>
                    <div className="row-actions">
                      <IconButton
                        className="danger"
                        title="Stop execution"
                        disabled={e.status !== 'InProgress' && e.status !== 'Stopping'}
                        onClick={() => setStopTarget(e)}
                      >
                        <Square size={14} />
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
        open={!!detail || detailLoading || !!detailError}
        title="Execution details"
        subtitle={detail?.summary.id}
        wide
        onClose={() => {
          setDetail(null);
          setDetailError('');
        }}
        footer={
          <Button
            variant="secondary"
            onClick={() => {
              setDetail(null);
              setDetailError('');
            }}
          >
            Close
          </Button>
        }
      >
        {detailLoading && <SkeletonRows rows={4} />}
        {!detailLoading && detailError && <ErrorState message={detailError} />}
        {!detailLoading && detail && (
          <>
            <div className="stats-row" style={{ marginBottom: 14 }}>
              <div className="stat">
                <div>
                  <div className="stat-value">
                    <PipelineStatusBadge status={detail.summary.status} />
                  </div>
                  <div className="stat-label">Status</div>
                </div>
              </div>
              <div className="stat">
                <div>
                  <div className="stat-value">{detail.actions.length}</div>
                  <div className="stat-label">Action executions</div>
                </div>
              </div>
            </div>
            {detail.summary.statusSummary && (
              <div className="inline-info" style={{ marginBottom: 12 }}>
                <XCircle size={16} />
                <span>{detail.summary.statusSummary}</span>
              </div>
            )}
            <table className="data-table">
              <thead>
                <tr>
                  <th>Stage</th>
                  <th>Action</th>
                  <th>Status</th>
                  <th>Started</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {detail.actions.map((a) => (
                  <tr key={a.id}>
                    <td>{a.stageName}</td>
                    <td>
                      <div>{a.actionName}</div>
                      {a.summary && <div className="muted" style={{ fontSize: 11.5 }}>{a.summary}</div>}
                      {a.errorMessage && <div className="field-error">{a.errorMessage}</div>}
                    </td>
                    <td>
                      <ActionStatusBadge status={a.status} />
                    </td>
                    <td>{formatIso(a.startTime)}</td>
                    <td>{formatIso(a.lastUpdateTime)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {detail.summary.sourceRevisions.length > 0 && (
              <>
                <h3 className="card-title" style={{ margin: '18px 0 8px' }}>Source revisions</h3>
                <dl className="kv-grid">
                  {detail.summary.sourceRevisions.map((r) => (
                    <div className="kv-row" key={`${r.actionName}-${r.revisionId}`}>
                      <dt className="kv-label">{r.actionName}</dt>
                      <dd className="kv-value kv-mono">
                        {r.revisionId || '—'}
                        {r.revisionSummary ? ` · ${r.revisionSummary}` : ''}
                      </dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={!!stopTarget}
        title="Stop execution?"
        message={
          <>
            Stop execution <strong>{stopTarget ? shortExecutionId(stopTarget.id) : ''}</strong>? Actions that
            are already running finish, and later stages do not start.
          </>
        }
        confirmLabel="Stop execution"
        loading={stopping}
        onConfirm={() => void handleStop()}
        onClose={() => setStopTarget(null)}
      />
    </>
  );
}
