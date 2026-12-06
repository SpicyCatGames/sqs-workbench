import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { codeBuildApi, type CodeBuildProject, type CodeBuildProjectPayload } from '../../lib/codeBuildApi';
import { errorMessage, useToast } from '../../lib/context';
import { useReload } from '../../lib/useReload';
import { Button, ErrorState, SkeletonRows } from '../../components/ui';
import { ProjectForm } from './ProjectForm';

function toPayload(project: CodeBuildProject): CodeBuildProjectPayload {
  return {
    name: project.name,
    description: project.description,
    source: project.source,
    artifacts: project.artifacts,
    environment: project.environment,
    serviceRole: project.serviceRole,
    timeoutInMinutes: project.timeoutInMinutes,
    queuedTimeoutInMinutes: project.queuedTimeoutInMinutes,
    encryptionKey: project.encryptionKey,
    tags: project.tags,
  };
}

export function EditProjectPage() {
  const { name: routeName } = useParams<{ name: string }>();
  const projectName = routeName ?? '';
  const navigate = useNavigate();
  const { toast } = useToast();
  const [project, setProject] = useState<CodeBuildProject | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const { loading, error: loadError, load } = useReload(async () => {
    setProject(await codeBuildApi.getProject(projectName));
  }, [projectName]);

  const submit = async (payload: CodeBuildProjectPayload) => {
    setSaving(true);
    setError('');
    try {
      await codeBuildApi.updateProject({ ...payload, name: projectName });
      toast('success', 'Project updated', projectName);
      navigate(`/codebuild/projects/${encodeURIComponent(projectName)}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <div className="breadcrumbs">
        <Link to="/codebuild">CodeBuild</Link>
        <span className="sep">/</span>
        <Link to="/codebuild">Build projects</Link>
        <span className="sep">/</span>
        <Link to={`/codebuild/projects/${encodeURIComponent(projectName)}`}>{projectName}</Link>
        <span className="sep">/</span>
        <span>Edit</span>
      </div>

      <div className="page-header">
        <div>
          <h1 className="page-title">Edit {projectName}</h1>
          <p className="page-description">
            Changes apply to new builds. Builds that are already running keep their original configuration.
          </p>
        </div>
        <div className="page-actions">
          <Button
            variant="ghost"
            onClick={() => navigate(`/codebuild/projects/${encodeURIComponent(projectName)}`)}
            disabled={saving}
          >
            <ArrowLeft size={15} /> Cancel
          </Button>
        </div>
      </div>

      {loading && (
        <div className="table-wrap">
          <SkeletonRows rows={8} />
        </div>
      )}
      {!loading && loadError && (
        <div className="card">
          <ErrorState message={loadError} onRetry={() => void load()} />
        </div>
      )}

      {!loading && !loadError && project && (
        <ProjectForm
          mode="edit"
          initial={toPayload(project)}
          saving={saving}
          error={error}
          onSubmit={(payload) => void submit(payload)}
          onCancel={() => navigate(`/codebuild/projects/${encodeURIComponent(projectName)}`)}
        />
      )}
    </div>
  );
}
