import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Rocket } from 'lucide-react';
import { codeDeployApi, type ComputePlatform } from '../../lib/codeDeployApi';
import { errorMessage, useToast } from '../../lib/context';
import { Button, Field, TextInput } from '../../components/ui';
import { COMPUTE_PLATFORMS } from './CodeDeployUi';

export function CreateApplicationPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState<ComputePlatform>('Server');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await codeDeployApi.createApplication(name, platform);
      toast('success', 'Application created', res.name);
      navigate(`/codedeploy/applications/${encodeURIComponent(res.name)}`);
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
            <button type="button" className="link-btn" onClick={() => navigate('/codedeploy')}>
              CodeDeploy
            </button>
            <span className="sep">/</span>
            <span>Create application</span>
          </div>
          <h1 className="page-title">Create application</h1>
          <p className="page-description">
            An application is a name that groups deployment groups. The compute platform decides what kind of
            target CodeDeploy deploys to and cannot be changed later.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="ghost" onClick={() => navigate('/codedeploy')} disabled={saving}>
            <ArrowLeft size={15} /> Cancel
          </Button>
          <Button variant="primary" onClick={() => void handleCreate()} loading={saving} disabled={!name.trim()}>
            <Rocket size={15} /> Create application
          </Button>
        </div>
      </div>

      {error && <div className="inline-error">{error}</div>}

      <div className="card card-pad">
        <h2 className="card-title">Application details</h2>
        <div className="form-grid">
          <Field
            label="Application name"
            className="span-2"
            hint="Letters, numbers and the characters . _ + - (up to 100)."
          >
            <TextInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="my-application"
              spellCheck={false}
            />
          </Field>
        </div>

        <h3 className="card-title" style={{ margin: '18px 0 8px' }}>Compute platform</h3>
        <div className="platform-grid">
          {COMPUTE_PLATFORMS.map((option) => (
            <button
              type="button"
              key={option.value}
              className={`platform-card ${platform === option.value ? 'platform-card-active' : ''}`}
              onClick={() => setPlatform(option.value)}
            >
              <div className="platform-card-title">{option.label}</div>
              <div className="platform-card-description">{option.description}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
