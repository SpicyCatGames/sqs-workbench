import { useState } from 'react';
import { Play, Plus, RefreshCw, RotateCcw, Square, Trash2 } from 'lucide-react';
import {
  codeBuildApi,
  type CodeBuildBuild,
  type CodeBuildProject,
} from '../../lib/codeBuildApi';
import { errorMessage, useToast } from '../../lib/context';
import {
  Button,
  ErrorState,
  Field,
  IconButton,
  Modal,
  SkeletonRows,
  TextInput,
  Textarea,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  BuildStatusBadge,
  PhaseStatusBadge,
  durationBetween,
  formatDuration,
  formatIso,
  phaseLabel,
} from './CodeBuildUi';

interface Props {
  project: CodeBuildProject;
  builds: CodeBuildBuild[];
  loading: boolean;
  error: string;
  onReload: () => void;
}

export function ProjectBuildsTab({ project, builds, loading, error, onReload }: Props) {
  const { toast } = useToast();
  const [startOpen, setStartOpen] = useState(false);
  const [buildspec, setBuildspec] = useState('');
  const [sourceVersion, setSourceVersion] = useState('');
  const [envRows, setEnvRows] = useState<Array<{ name: string; value: string }>>([]);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const [detail, setDetail] = useState<CodeBuildBuild | null>(null);
  const [stopTarget, setStopTarget] = useState<CodeBuildBuild | null>(null);
  const [stopping, setStopping] = useState(false);
  const [retryingId, setRetryingId] = useState('');

  const openStart = () => {
    setBuildspec('');
    setSourceVersion('');
    setEnvRows([]);
    setStartError('');
    setStartOpen(true);
  };

  const handleStart = async () => {
    setStarting(true);
    setStartError('');
    try {
      const res = await codeBuildApi.startBuild({
        projectName: project.name,
        buildspecOverride: buildspec.trim() || undefined,
        sourceVersion: sourceVersion.trim() || undefined,
        environmentVariables: envRows
          .filter((r) => r.name.trim())
          .map((r) => ({ name: r.name, value: r.value, type: 'PLAINTEXT' })),
      });
      toast('success', 'Build started', res.buildId);
      setStartOpen(false);
      onReload();
    } catch (err) {
      setStartError(errorMessage(err));
    } finally {
      setStarting(false);
    }
  };

  const handleStop = async () => {
    if (!stopTarget) return;
    setStopping(true);
    try {
      await codeBuildApi.stopBuild(stopTarget.id);
      toast('success', 'Stopping build', stopTarget.id);
      setStopTarget(null);
      onReload();
    } catch (err) {
      toast('error', 'Could not stop the build', errorMessage(err));
    } finally {
      setStopping(false);
    }
  };

  const handleRetry = async (build: CodeBuildBuild) => {
    setRetryingId(build.id);
    try {
      const res = await codeBuildApi.retryBuild(build.id);
      toast('success', 'Build retried', res.buildId);
      onReload();
    } catch (err) {
      toast('error', 'Retry failed', errorMessage(err));
    } finally {
      setRetryingId('');
    }
  };

  return (
    <>
      <div className="card-title-row" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="card-title">Build history</h2>
          <p className="card-subtitle">
            Each build runs the project&apos;s buildspec in a fresh build environment. Builds are listed newest
            first.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="ghost" size="sm" onClick={onReload} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={openStart}>
            <Play size={14} /> Start build
          </Button>
        </div>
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

      {!loading && !error && builds.length === 0 && (
        <div className="card card-pad">
          <p className="muted" style={{ margin: 0 }}>
            No builds yet. Start a build to run this project&apos;s buildspec.
          </p>
        </div>
      )}

      {!loading && !error && builds.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Build</th>
                <th>Status</th>
                <th>Phase</th>
                <th>Started</th>
                <th className="num-cell">Duration</th>
                <th>Initiator</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {builds.map((build) => {
                const duration = durationBetween(
                  build.startTime,
                  build.endTime || (build.buildComplete ? build.endTime : new Date().toISOString()),
                );
                return (
                  <tr key={build.id}>
                    <td className="queue-name-cell" onClick={() => setDetail(build)}>
                      <div className="qname mono">{build.id}</div>
                      <div className="qurl">build #{build.buildNumber}</div>
                    </td>
                    <td>
                      <BuildStatusBadge status={build.buildStatus} complete={build.buildComplete} />
                    </td>
                    <td>{phaseLabel(build.currentPhase)}</td>
                    <td>{formatIso(build.startTime)}</td>
                    <td className="num-cell">{formatDuration(duration)}</td>
                    <td>{build.initiator || '—'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions">
                        <IconButton
                          title="Retry build"
                          onClick={() => void handleRetry(build)}
                          disabled={!!retryingId}
                        >
                          <RotateCcw size={14} />
                        </IconButton>
                        <IconButton
                          className="danger"
                          title="Stop build"
                          disabled={build.buildComplete}
                          onClick={() => setStopTarget(build)}
                        >
                          <Square size={14} />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={startOpen}
        title="Start build"
        subtitle={project.name}
        wide
        onClose={() => setStartOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setStartOpen(false)} disabled={starting}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void handleStart()} loading={starting}>
              <Play size={14} /> Start build
            </Button>
          </>
        }
      >
        {startError && <div className="inline-error">{startError}</div>}
        <Field
          label="Buildspec override"
          hint={
            project.source.buildspec
              ? 'Leave empty to use the buildspec saved on the project.'
              : 'Leave empty to use the buildspec.yml in the source.'
          }
        >
          <Textarea
            value={buildspec}
            onChange={(e) => setBuildspec(e.target.value)}
            rows={10}
            placeholder="version: 0.2&#10;phases:&#10;  build:&#10;    commands:&#10;      - echo hi"
            spellCheck={false}
            style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}
          />
        </Field>
        <Field label="Source version" hint="A commit SHA, branch or tag, when the source provider supports it.">
          <TextInput
            value={sourceVersion}
            onChange={(e) => setSourceVersion(e.target.value)}
            placeholder="main"
            spellCheck={false}
          />
        </Field>
        <Field label="Environment variable overrides">
          {envRows.length === 0 && <p className="muted" style={{ fontSize: 12.5 }}>No overrides.</p>}
          {envRows.map((row, i) => (
            <div className="env-var-row" key={i}>
              <TextInput
                value={row.name}
                onChange={(e) =>
                  setEnvRows((prev) => prev.map((r, index) => (index === i ? { ...r, name: e.target.value } : r)))
                }
                placeholder="NAME"
                spellCheck={false}
              />
              <TextInput
                value={row.value}
                onChange={(e) =>
                  setEnvRows((prev) => prev.map((r, index) => (index === i ? { ...r, value: e.target.value } : r)))
                }
                placeholder="value"
              />
              <span />
              <IconButton
                className="danger"
                title="Remove override"
                onClick={() => setEnvRows((prev) => prev.filter((_, index) => index !== i))}
              >
                <Trash2 size={14} />
              </IconButton>
            </div>
          ))}
          <Button variant="ghost" size="sm" onClick={() => setEnvRows((prev) => [...prev, { name: '', value: '' }])}>
            <Plus size={13} /> Add override
          </Button>
        </Field>
      </Modal>

      <Modal
        open={!!detail}
        title={detail ? `Build ${detail.id}` : 'Build'}
        subtitle={detail?.arn}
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
                  <BuildStatusBadge status={detail.buildStatus} complete={detail.buildComplete} />
                </div>
              </div>
              <div className="kv-row">
                <div className="kv-label">Current phase</div>
                <div className="kv-value">{phaseLabel(detail.currentPhase)}</div>
              </div>
              <div className="kv-row">
                <div className="kv-label">Started</div>
                <div className="kv-value">{formatIso(detail.startTime)}</div>
              </div>
              <div className="kv-row">
                <div className="kv-label">Completed</div>
                <div className="kv-value">{formatIso(detail.endTime)}</div>
              </div>
              <div className="kv-row">
                <div className="kv-label">Duration</div>
                <div className="kv-value">
                  {formatDuration(
                    durationBetween(
                      detail.startTime,
                      detail.endTime || (detail.buildComplete ? detail.endTime : new Date().toISOString()),
                    ),
                  )}
                </div>
              </div>
              <div className="kv-row">
                <div className="kv-label">Initiator</div>
                <div className="kv-value">{detail.initiator || '—'}</div>
              </div>
              <div className="kv-row">
                <div className="kv-label">Source version</div>
                <div className="kv-value kv-mono">{detail.sourceVersion || '—'}</div>
              </div>
              <div className="kv-row">
                <div className="kv-label">Logs</div>
                <div className="kv-value kv-mono" style={{ fontSize: 12 }}>
                  {detail.logGroup ? (
                    <>
                      {detail.logGroup}
                      {detail.logStream ? ` / ${detail.logStream}` : ''}
                    </>
                  ) : (
                    '—'
                  )}
                </div>
              </div>
              {detail.artifactsLocation && (
                <div className="kv-row">
                  <div className="kv-label">Artifacts</div>
                  <div className="kv-value kv-mono" style={{ fontSize: 12 }}>{detail.artifactsLocation}</div>
                </div>
              )}
            </div>

            <h3 className="card-title" style={{ margin: '8px 0 8px' }}>Phases</h3>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Phase</th>
                  <th>Status</th>
                  <th>Started</th>
                  <th>Ended</th>
                  <th className="num-cell">Duration</th>
                </tr>
              </thead>
              <tbody>
                {detail.phases.map((phase) => (
                  <tr key={phase.phaseType}>
                    <td>{phaseLabel(phase.phaseType)}</td>
                    <td>
                      <PhaseStatusBadge status={phase.phaseStatus} />
                      {phase.messages.map((m, i) => (
                        <div className="muted" style={{ fontSize: 11.5 }} key={i}>
                          {m}
                        </div>
                      ))}
                    </td>
                    <td>{formatIso(phase.startTime)}</td>
                    <td>{formatIso(phase.endTime)}</td>
                    <td className="num-cell">{formatDuration(phase.durationInSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {detail.environmentVariables.length > 0 && (
              <>
                <h3 className="card-title" style={{ margin: '18px 0 8px' }}>Environment variables</h3>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Value</th>
                      <th>Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.environmentVariables.map((v) => (
                      <tr key={v.name}>
                        <td className="mono">{v.name}</td>
                        <td className="mono">{v.value || '—'}</td>
                        <td>{v.type.replace(/_/g, ' ').toLowerCase()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={!!stopTarget}
        title="Stop build?"
        message={
          <>
            Stop build <strong className="mono">{stopTarget?.id}</strong>? The build container is terminated and the
            build status becomes stopped.
          </>
        }
        confirmLabel="Stop build"
        loading={stopping}
        onConfirm={() => void handleStop()}
        onClose={() => setStopTarget(null)}
      />
    </>
  );
}
