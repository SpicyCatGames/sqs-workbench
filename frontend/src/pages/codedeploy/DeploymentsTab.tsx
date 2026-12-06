import { useMemo, useState } from 'react';
import { Eye, Play, RefreshCw, Square } from 'lucide-react';
import {
  codeDeployApi,
  type DeployApplication,
  type DeploymentGroup,
  type DeploymentInfo,
  type DeploymentRevision,
  type DeploymentTarget,
} from '../../lib/codeDeployApi';
import { errorMessage, useToast } from '../../lib/context';
import {
  Button,
  ErrorState,
  Field,
  IconButton,
  Modal,
  Select,
  SkeletonRows,
  TextInput,
  Textarea,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  DEPLOYMENT_STATUSES,
  DeploymentStatusBadge,
  LifecycleStatusBadge,
  appSpecTemplate,
  formatIso,
  revisionLabel,
} from './CodeDeployUi';

interface Props {
  application: DeployApplication;
  groups: DeploymentGroup[];
  deployments: DeploymentInfo[];
  loading: boolean;
  error: string;
  onReload: () => void;
}

function emptyRevision(platform: string): DeploymentRevision {
  return {
    type: platform === 'Server' ? 'S3' : 'AppSpecContent',
    bucket: '',
    key: '',
    bundleType: 'zip',
    version: '',
    eTag: '',
    repository: '',
    commitId: '',
    appSpecContent: appSpecTemplate(platform),
  };
}

export function DeploymentsTab({ application, groups, deployments, loading, error, onReload }: Props) {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [revision, setRevision] = useState<DeploymentRevision>(() => emptyRevision(application.computePlatform));
  const [groupName, setGroupName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [detail, setDetail] = useState<DeploymentInfo | null>(null);
  const [targets, setTargets] = useState<DeploymentTarget[]>([]);
  const [targetsLoading, setTargetsLoading] = useState(false);
  const [targetsError, setTargetsError] = useState('');
  const [stopTarget, setStopTarget] = useState<DeploymentInfo | null>(null);
  const [stopping, setStopping] = useState(false);

  const filtered = useMemo(() => {
    if (!statusFilter) return deployments;
    return deployments.filter((d) => d.status === statusFilter);
  }, [deployments, statusFilter]);

  const openCreate = () => {
    setRevision(emptyRevision(application.computePlatform));
    setGroupName(groups[0]?.name ?? '');
    setDescription('');
    setCreateError('');
    setCreateOpen(true);
  };

  const openDetail = async (deployment: DeploymentInfo) => {
    setDetail(deployment);
    setTargets([]);
    setTargetsError('');
    setTargetsLoading(true);
    try {
      const res = await codeDeployApi.listDeploymentTargets(deployment.id);
      setTargets(res.targets);
    } catch (err) {
      setTargetsError(errorMessage(err));
    } finally {
      setTargetsLoading(false);
    }
  };

  const handleCreate = async () => {
    setCreating(true);
    setCreateError('');
    try {
      const res = await codeDeployApi.createDeployment({
        applicationName: application.name,
        deploymentGroupName: groupName,
        description,
        revision,
      });
      toast('success', 'Deployment started', res.deploymentId);
      setCreateOpen(false);
      onReload();
    } catch (err) {
      setCreateError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleStop = async () => {
    if (!stopTarget) return;
    setStopping(true);
    try {
      const res = await codeDeployApi.stopDeployment(stopTarget.id);
      toast('success', 'Deployment stop requested', res.message || res.status);
      setStopTarget(null);
      onReload();
    } catch (err) {
      toast('error', 'Could not stop the deployment', errorMessage(err));
    } finally {
      setStopping(false);
    }
  };

  const patchRevision = (next: Partial<DeploymentRevision>) =>
    setRevision((r) => ({ ...r, ...next }));

  return (
    <>
      <div className="card-title-row" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="card-title">Deployments</h2>
          <p className="card-subtitle">
            Deploy a revision to a deployment group and follow traffic shifting and lifecycle hooks here.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ width: 170 }}
          >
            <option value="">All statuses</option>
            {DEPLOYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
          <Button variant="ghost" size="sm" onClick={onReload} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={openCreate} disabled={groups.length === 0}>
            <Play size={14} /> Create deployment
          </Button>
        </div>
      </div>

      {groups.length === 0 && (
        <div className="inline-info" style={{ marginBottom: 12 }}>
          <Play size={16} />
          <span>Create a deployment group before starting a deployment.</span>
        </div>
      )}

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

      {!loading && !error && deployments.length === 0 && (
        <div className="card card-pad">
          <p className="muted" style={{ margin: 0 }}>
            No deployments for this application yet.
          </p>
        </div>
      )}

      {!loading && !error && deployments.length > 0 && filtered.length === 0 && (
        <div className="card card-pad">
          <p className="muted" style={{ margin: 0 }}>
            No deployments with status “{statusFilter}”.
          </p>
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Deployment ID</th>
                <th>Status</th>
                <th>Group</th>
                <th>Revision</th>
                <th>Created</th>
                <th>Completed</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((d) => (
                <tr key={d.id}>
                  <td className="queue-name-cell" onClick={() => void openDetail(d)}>
                    <div className="qname mono">{d.id}</div>
                    <div className="qurl">{d.description || d.creator}</div>
                  </td>
                  <td>
                    <DeploymentStatusBadge status={d.status} />
                    {d.errorMessage && (
                      <div className="muted" style={{ fontSize: 11.5 }}>{d.errorMessage}</div>
                    )}
                  </td>
                  <td>{d.deploymentGroupName || '—'}</td>
                  <td className="mono" style={{ fontSize: 12, maxWidth: 260 }}>
                    {revisionLabel(d.revision)}
                  </td>
                  <td>{formatIso(d.createTime)}</td>
                  <td>{formatIso(d.completeTime)}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions">
                      <IconButton title="View deployment" onClick={() => void openDetail(d)}>
                        <Eye size={14} />
                      </IconButton>
                      <IconButton
                        className="danger"
                        title="Stop deployment"
                        disabled={d.status !== 'InProgress' && d.status !== 'Queued' && d.status !== 'Ready'}
                        onClick={() => setStopTarget(d)}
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
        open={createOpen}
        title="Create deployment"
        subtitle={application.name}
        wide
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void handleCreate()} loading={creating}>
              <Play size={14} /> Create deployment
            </Button>
          </>
        }
      >
        {createError && <div className="inline-error">{createError}</div>}
        <div className="form-grid">
          <Field label="Deployment group">
            <Select value={groupName} onChange={(e) => setGroupName(e.target.value)}>
              {groups.map((g) => (
                <option key={g.name} value={g.name}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Revision type">
            <Select
              value={revision.type}
              onChange={(e) =>
                patchRevision({
                  type: e.target.value,
                  appSpecContent:
                    e.target.value === 'AppSpecContent'
                      ? revision.appSpecContent || appSpecTemplate(application.computePlatform)
                      : revision.appSpecContent,
                })
              }
            >
              <option value="S3">Amazon S3</option>
              <option value="GitHub">GitHub</option>
              <option value="AppSpecContent">Inline AppSpec</option>
            </Select>
          </Field>
          <Field label="Description" className="span-2">
            <TextInput
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this deployment changes"
            />
          </Field>
        </div>

        {revision.type === 'S3' && (
          <div className="form-grid">
            <Field label="Bucket">
              <TextInput
                value={revision.bucket}
                onChange={(e) => patchRevision({ bucket: e.target.value })}
                placeholder="my-revisions-bucket"
                spellCheck={false}
              />
            </Field>
            <Field label="Object key">
              <TextInput
                value={revision.key}
                onChange={(e) => patchRevision({ key: e.target.value })}
                placeholder="app.zip"
                spellCheck={false}
              />
            </Field>
            <Field label="Bundle type">
              <Select
                value={revision.bundleType}
                onChange={(e) => patchRevision({ bundleType: e.target.value })}
              >
                <option value="zip">zip</option>
                <option value="tar">tar</option>
                <option value="tgz">tgz</option>
                <option value="YAML">YAML</option>
                <option value="JSON">JSON</option>
              </Select>
            </Field>
            <Field label="Object version" hint="Optional S3 version ID.">
              <TextInput
                value={revision.version}
                onChange={(e) => patchRevision({ version: e.target.value })}
                placeholder="versionId"
                spellCheck={false}
              />
            </Field>
          </div>
        )}

        {revision.type === 'GitHub' && (
          <div className="form-grid">
            <Field label="Repository" hint="owner/repository">
              <TextInput
                value={revision.repository}
                onChange={(e) => patchRevision({ repository: e.target.value })}
                placeholder="my-org/my-repo"
                spellCheck={false}
              />
            </Field>
            <Field label="Commit ID">
              <TextInput
                value={revision.commitId}
                onChange={(e) => patchRevision({ commitId: e.target.value })}
                placeholder="a1b2c3d"
                spellCheck={false}
              />
            </Field>
          </div>
        )}

        {revision.type === 'AppSpecContent' && (
          <Field
            label="AppSpec content"
            hint={
              application.computePlatform === 'Server'
                ? 'appspec.yml for EC2 / on-premises deployments.'
                : 'JSON AppSpec describing the Lambda function or ECS service and its hooks.'
            }
          >
            <Textarea
              value={revision.appSpecContent}
              onChange={(e) => patchRevision({ appSpecContent: e.target.value })}
              rows={14}
              spellCheck={false}
              style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}
            />
          </Field>
        )}
      </Modal>

      <Modal
        open={!!detail}
        title={detail ? `Deployment ${detail.id}` : 'Deployment'}
        subtitle={detail ? `${detail.applicationName} · ${detail.deploymentGroupName}` : undefined}
        wide
        onClose={() => setDetail(null)}
        footer={
          <Button variant="secondary" onClick={() => setDetail(null)}>
            Close
          </Button>
        }
      >
        {detail && (
          <>
            <div className="kv-grid" style={{ marginBottom: 14 }}>
              <div className="kv-row">
                <div className="kv-label">Status</div>
                <div className="kv-value">
                  <DeploymentStatusBadge status={detail.status} />
                </div>
              </div>
              <div className="kv-row">
                <div className="kv-label">Deployment configuration</div>
                <div className="kv-value kv-mono">{detail.deploymentConfigName || '—'}</div>
              </div>
              <div className="kv-row">
                <div className="kv-label">Revision</div>
                <div className="kv-value kv-mono" style={{ fontSize: 12 }}>
                  {revisionLabel(detail.revision)}
                </div>
              </div>
              <div className="kv-row">
                <div className="kv-label">Created</div>
                <div className="kv-value">{formatIso(detail.createTime)}</div>
              </div>
              <div className="kv-row">
                <div className="kv-label">Completed</div>
                <div className="kv-value">{formatIso(detail.completeTime)}</div>
              </div>
              <div className="kv-row">
                <div className="kv-label">Targets</div>
                <div className="kv-value">
                  {detail.targetCount > 0
                    ? `${detail.targetCount} target${detail.targetCount === 1 ? '' : 's'} · ${detail.succeededCount} succeeded · ${detail.failedCount} failed`
                    : '—'}
                </div>
              </div>
            </div>

            {detail.errorMessage && (
              <div className="inline-error" style={{ marginBottom: 12 }}>
                <strong>{detail.errorCode}</strong> {detail.errorMessage}
              </div>
            )}

            <h3 className="card-title" style={{ margin: '8px 0 8px' }}>Deployment targets</h3>
            {targetsLoading && <SkeletonRows rows={3} />}
            {!targetsLoading && targetsError && <ErrorState message={targetsError} />}
            {!targetsLoading && !targetsError && targets.length === 0 && (
              <p className="muted" style={{ fontSize: 12.5 }}>
                No targets were recorded for this deployment.
              </p>
            )}
            {!targetsLoading && !targetsError && targets.length > 0 && (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Target</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Lifecycle events</th>
                  </tr>
                </thead>
                <tbody>
                  {targets.map((t) => (
                    <tr key={t.targetId}>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {t.targetId}
                        {t.detail && <div className="muted">{t.detail}</div>}
                      </td>
                      <td>{t.targetType.replace(/_/g, ' ').toLowerCase()}</td>
                      <td>{t.status || '—'}</td>
                      <td>
                        {t.lifecycleEvents.length === 0 && <span className="muted">—</span>}
                        {t.lifecycleEvents.map((e) => (
                          <div key={e.name} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 3 }}>
                            <LifecycleStatusBadge status={e.status} />
                            <span style={{ fontSize: 12 }}>{e.name}</span>
                            {e.diagnosticsMessage && (
                              <span className="muted" style={{ fontSize: 11 }}>
                                {e.diagnosticsMessage}
                              </span>
                            )}
                          </div>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={!!stopTarget}
        title="Stop deployment?"
        message={
          <>
            Stop deployment <strong className="mono">{stopTarget?.id}</strong>? Traffic already shifted stays where
            it is.
          </>
        }
        confirmLabel="Stop deployment"
        loading={stopping}
        onConfirm={() => void handleStop()}
        onClose={() => setStopTarget(null)}
      />
    </>
  );
}
