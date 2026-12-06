import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Activity, FileCode2, Hammer, Info, Pencil, Play, Trash2 } from 'lucide-react';
import {
  codeBuildApi,
  type CodeBuildBuild,
  type CodeBuildProject,
} from '../../lib/codeBuildApi';
import { errorMessage, useToast } from '../../lib/context';
import { Button, ErrorState, SkeletonRows, Tabs, type TabDef } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useReload } from '../../lib/useReload';
import { ProjectOverviewTab } from './ProjectOverviewTab';
import { ProjectBuildsTab } from './ProjectBuildsTab';
import { ProjectBuildspecTab } from './ProjectBuildspecTab';
import { BuildStatusBadge } from './CodeBuildUi';

const TABS: TabDef[] = [
  { id: 'overview', label: 'Overview', icon: <Info size={14} /> },
  { id: 'builds', label: 'Build history', icon: <Activity size={14} /> },
  { id: 'buildspec', label: 'Buildspec', icon: <FileCode2 size={14} /> },
];

export function ProjectDetailPage() {
  const { name: routeName } = useParams<{ name: string }>();
  const projectName = routeName ?? '';
  const navigate = useNavigate();
  const { toast } = useToast();

  const [project, setProject] = useState<CodeBuildProject | null>(null);
  const [builds, setBuilds] = useState<CodeBuildBuild[]>([]);
  const [buildsLoading, setBuildsLoading] = useState(true);
  const [buildsError, setBuildsError] = useState('');
  const [tab, setTab] = useState('overview');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadBuilds = async () => {
    setBuildsLoading(true);
    setBuildsError('');
    try {
      const { ids } = await codeBuildApi.listBuildsForProject(projectName);
      const res = await codeBuildApi.getBuilds(ids.slice(0, 100));
      setBuilds(res.builds);
    } catch (err) {
      setBuildsError(errorMessage(err));
    } finally {
      setBuildsLoading(false);
    }
  };

  const { loading, error, load } = useReload(async () => {
    const [detail] = await Promise.all([codeBuildApi.getProject(projectName), loadBuilds()]);
    setProject(detail);
  }, [projectName]);

  const inProgress = useMemo(() => builds.some((b) => !b.buildComplete), [builds]);

  useEffect(() => {
    if (!inProgress || loading) return;
    const timer = window.setInterval(() => void loadBuilds(), 4000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inProgress, loading, projectName]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await codeBuildApi.deleteProject(projectName);
      toast('success', 'Project deleted', projectName);
      navigate('/codebuild');
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const latest = builds[0];

  return (
    <div className="page">
      <div className="breadcrumbs">
        <Link to="/codebuild">CodeBuild</Link>
        <span className="sep">/</span>
        <Link to="/codebuild">Build projects</Link>
        <span className="sep">/</span>
        <span>{projectName}</span>
      </div>

      <div className="detail-header-card">
        <div style={{ minWidth: 0 }}>
          <div className="detail-title-row">
            <h1 className="detail-name">{projectName}</h1>
            {latest && <BuildStatusBadge status={latest.buildStatus} complete={latest.buildComplete} />}
          </div>
          <div className="detail-meta">
            <span className="mono">{project?.arn || '—'}</span>
            {project?.environment.image && (
              <span>
                {project.environment.image} · {project.environment.computeType.replace('BUILD_GENERAL1_', '')}
              </span>
            )}
            {latest && <span>Last build {latest.id}</span>}
          </div>
        </div>
        <div className="page-actions">
          <Button
            variant="secondary"
            onClick={() => navigate(`/codebuild/projects/${encodeURIComponent(projectName)}/edit`)}
            disabled={!project}
          >
            <Pencil size={14} /> Edit
          </Button>
          <Button
            variant="primary"
            onClick={() => setTab('builds')}
            disabled={!project}
            title="Open the build history to start a build"
          >
            <Play size={14} /> Builds
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)} disabled={!project}>
            <Trash2 size={14} /> Delete
          </Button>
        </div>
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {loading && (
        <div className="table-wrap">
          <SkeletonRows rows={7} />
        </div>
      )}

      {!loading && error && (
        <div className="card">
          <ErrorState message={error} onRetry={() => void load()} />
        </div>
      )}

      {!loading && !error && project && tab === 'overview' && <ProjectOverviewTab project={project} />}

      {!loading && !error && project && tab === 'builds' && (
        <ProjectBuildsTab
          project={project}
          builds={builds}
          loading={buildsLoading}
          error={buildsError}
          onReload={() => void loadBuilds()}
        />
      )}

      {!loading && !error && project && tab === 'buildspec' && (
        <ProjectBuildspecTab project={project} onSaved={() => void load()} />
      )}

      {!loading && !error && !project && (
        <div className="card card-pad">
          <p className="muted" style={{ margin: 0 }}>
            <Hammer size={14} /> This project could not be loaded.
          </p>
        </div>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete build project?"
        message={
          <>
            Delete project <strong>{projectName}</strong>? Its build history is removed. This cannot be undone.
          </>
        }
        confirmLabel="Delete project"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}
