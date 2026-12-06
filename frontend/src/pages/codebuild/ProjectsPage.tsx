import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Hammer, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { codeBuildApi, type CodeBuildProject } from '../../lib/codeBuildApi';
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
import { SourceTypeBadge, formatIso } from './CodeBuildUi';

export function ProjectsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [projects, setProjects] = useState<CodeBuildProject[]>([]);
  const [filter, setFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CodeBuildProject | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const res = await codeBuildApi.listProjects();
    setProjects(res.projects);
  });

  const totals = useMemo(
    () => ({
      repositories: projects.filter((p) =>
        ['GITHUB', 'GITHUB_ENTERPRISE', 'BITBUCKET', 'CODECOMMIT'].includes(p.source.type),
      ).length,
      s3: projects.filter((p) => p.artifacts.type === 'S3').length,
      privileged: projects.filter((p) => p.environment.privilegedMode).length,
    }),
    [projects],
  );

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.source.type.toLowerCase().includes(q) ||
        p.environment.image.toLowerCase().includes(q) ||
        p.environment.computeType.toLowerCase().includes(q),
    );
  }, [projects, filter]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await codeBuildApi.deleteProject(deleteTarget.name);
      toast('success', 'Project deleted', deleteTarget.name);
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
          <h1 className="page-title">Build projects</h1>
          <p className="page-description">
            AWS CodeBuild projects compile source code, run unit tests and produce deployable artifacts. Open a
            project to start builds and inspect their phases.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => navigate('/codebuild/create')}>
            <Plus size={15} /> Create build project
          </Button>
        </div>
      </div>

      <div className="stats-row">
        <Stat label="Build projects" value={projects.length} icon={<Hammer size={17} />} />
        <Stat label="Repository sources" value={totals.repositories} icon={<Hammer size={17} />} />
        <Stat label="S3 artifacts" value={totals.s3} icon={<Hammer size={17} />} />
        <Stat label="Privileged mode" value={totals.privileged} icon={<Hammer size={17} />} />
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
            placeholder="Filter projects by name, source or image…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {projects.length} project{projects.length === 1 ? '' : 's'}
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

      {!loading && !error && projects.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<Hammer size={28} />}
            title="No build projects"
            description="Create a build project to run buildspec phases in an AWS-managed build environment."
            action={
              <Button variant="primary" onClick={() => navigate('/codebuild/create')}>
                <Plus size={15} /> Create build project
              </Button>
            }
          />
        </div>
      )}

      {!loading && !error && projects.length > 0 && filtered.length === 0 && (
        <div className="card">
          <EmptyState title="No matching projects" description={`Nothing matches "${filter}".`} />
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Project name</th>
                <th>Source</th>
                <th>Environment</th>
                <th>Compute</th>
                <th className="num-cell">Timeout</th>
                <th>Last modified</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.name}>
                  <td
                    className="queue-name-cell"
                    onClick={() => navigate(`/codebuild/projects/${encodeURIComponent(p.name)}`)}
                  >
                    <div className="qname">{p.name}</div>
                    <div className="qurl">{p.description || p.arn}</div>
                  </td>
                  <td>
                    <SourceTypeBadge type={p.source.type} />
                  </td>
                  <td>
                    <div className="mono" style={{ fontSize: 12.5 }}>{p.environment.image || '—'}</div>
                    <div className="muted" style={{ fontSize: 11.5 }}>
                      {p.environment.type.replace(/_/g, ' ').toLowerCase()}
                    </div>
                  </td>
                  <td className="mono" style={{ fontSize: 12.5 }}>
                    {p.environment.computeType.replace('BUILD_GENERAL1_', '')}
                  </td>
                  <td className="num-cell">{p.timeoutInMinutes} min</td>
                  <td>{formatIso(p.lastModified)}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions">
                      <IconButton
                        title="Edit project"
                        onClick={() => navigate(`/codebuild/projects/${encodeURIComponent(p.name)}/edit`)}
                      >
                        <Pencil size={14} />
                      </IconButton>
                      <IconButton className="danger" title="Delete project" onClick={() => setDeleteTarget(p)}>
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
        Tip: click a project to start a build, retry or stop builds and review every build phase.
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete build project?"
        message={
          <>
            Delete project <strong>{deleteTarget?.name}</strong>? Build history for the project is removed. This
            cannot be undone.
          </>
        }
        confirmLabel="Delete project"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
