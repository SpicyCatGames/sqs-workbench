import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { codeBuildApi, type CodeBuildProject, type CodeBuildProjectPayload } from '../../lib/codeBuildApi';
import { errorMessage, useToast } from '../../lib/context';
import { Button, Textarea } from '../../components/ui';

interface Props {
  project: CodeBuildProject;
  onSaved: () => void;
}

export function ProjectBuildspecTab({ project, onSaved }: Props) {
  const { toast } = useToast();
  const [text, setText] = useState(project.source.buildspec);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setText(project.source.buildspec);
    setError('');
  }, [project]);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const payload: CodeBuildProjectPayload = {
        name: project.name,
        description: project.description,
        source: { ...project.source, buildspec: text },
        artifacts: project.artifacts,
        environment: project.environment,
        serviceRole: project.serviceRole,
        timeoutInMinutes: project.timeoutInMinutes,
        queuedTimeoutInMinutes: project.queuedTimeoutInMinutes,
        encryptionKey: project.encryptionKey,
        tags: project.tags,
      };
      await codeBuildApi.updateProject(payload);
      toast('success', 'Buildspec saved', project.name);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card card-pad">
      <div className="card-title-row">
        <div>
          <h2 className="card-title">Buildspec</h2>
          <p className="card-subtitle">
            The inline buildspec.yml for this project. When it is empty, CodeBuild uses the buildspec.yml found in
            the source.
          </p>
        </div>
        <Button variant="primary" onClick={() => void handleSave()} loading={saving}>
          <Save size={14} /> Save buildspec
        </Button>
      </div>

      {error && <div className="inline-error">{error}</div>}

      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={24}
        spellCheck={false}
        style={{ fontFamily: 'var(--mono)', fontSize: 12.5, lineHeight: 1.6 }}
        placeholder={`version: 0.2\n\nphases:\n  build:\n    commands:\n      - echo hello`}
      />
    </div>
  );
}
