import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Hammer } from 'lucide-react';
import { codeBuildApi, type CodeBuildProjectPayload } from '../../lib/codeBuildApi';
import { errorMessage, useToast } from '../../lib/context';
import { Button } from '../../components/ui';
import { ProjectForm } from './ProjectForm';

export function CreateProjectPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (payload: CodeBuildProjectPayload) => {
    setSaving(true);
    setError('');
    try {
      const res = await codeBuildApi.createProject(payload);
      toast('success', 'Project created', res.name);
      navigate(`/codebuild/projects/${encodeURIComponent(res.name)}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="breadcrumbs" style={{ marginBottom: 6 }}>
            <button type="button" className="link-btn" onClick={() => navigate('/codebuild')}>
              CodeBuild
            </button>
            <span className="sep">/</span>
            <span>Create build project</span>
          </div>
          <h1 className="page-title">Create build project</h1>
          <p className="page-description">
            A build project defines where the source comes from, which build environment runs it, and where the
            artifacts go.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="ghost" onClick={() => navigate('/codebuild')} disabled={saving}>
            <ArrowLeft size={15} /> Cancel
          </Button>
          <Button variant="secondary" onClick={() => navigate('/codebuild')} disabled={saving}>
            <Hammer size={15} /> Back to projects
          </Button>
        </div>
      </div>

      <ProjectForm
        mode="create"
        saving={saving}
        error={error}
        onSubmit={(payload) => void submit(payload)}
        onCancel={() => navigate('/codebuild')}
      />
    </div>
  );
}
