import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { iamApi, validatePolicyJson } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { Button, Field, NumberInput, Select, TextInput, Textarea } from '../../components/ui';
import { TagEditor, entriesToTags, type TagEntry } from './IamUi';

const SERVICE_PRESETS: { label: string; service: string }[] = [
  { label: 'EC2', service: 'ec2.amazonaws.com' },
  { label: 'Lambda', service: 'lambda.amazonaws.com' },
  { label: 'ECS tasks', service: 'ecs-tasks.amazonaws.com' },
  { label: 'ECS', service: 'ecs.amazonaws.com' },
  { label: 'CodeBuild', service: 'codebuild.amazonaws.com' },
  { label: 'CodeDeploy', service: 'codedeploy.amazonaws.com' },
  { label: 'CodePipeline', service: 'codepipeline.amazonaws.com' },
  { label: 'EventBridge / Scheduler', service: 'scheduler.amazonaws.com' },
  { label: 'Custom (edit JSON)', service: '' },
];

function trustForService(service: string): string {
  return JSON.stringify(
    {
      Version: '2012-10-17',
      Statement: [
        service
          ? { Effect: 'Allow', Principal: { Service: service }, Action: 'sts:AssumeRole' }
          : { Effect: 'Allow', Principal: { AWS: 'arn:aws:iam::ACCOUNT_ID:root' }, Action: 'sts:AssumeRole' },
      ],
    },
    null,
    2,
  );
}

export function CreateRolePage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [roleName, setRoleName] = useState('');
  const [path, setPath] = useState('/');
  const [description, setDescription] = useState('');
  const [maxSession, setMaxSession] = useState(3600);
  const [preset, setPreset] = useState('ec2.amazonaws.com');
  const [trust, setTrust] = useState(trustForService('ec2.amazonaws.com'));
  const [tags, setTags] = useState<TagEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handlePreset = (service: string) => {
    setPreset(service);
    if (service) setTrust(trustForService(service));
  };

  const handleCreate = async () => {
    setSaving(true);
    setError('');
    const validation = validatePolicyJson(trust);
    if (!roleName.trim()) {
      setError('Role name is required.');
      setSaving(false);
      return;
    }
    if (validation) {
      setError(`Trust policy: ${validation}`);
      setSaving(false);
      return;
    }
    try {
      await iamApi.createRole({
        roleName: roleName.trim(),
        path: path.trim() || '/',
        description: description.trim() || undefined,
        maxSessionDuration: maxSession,
        assumeRolePolicyDocument: trust,
        tags: entriesToTags(tags),
      });
      toast('success', 'Role created', roleName.trim());
      navigate(`/iam/roles/${encodeURIComponent(roleName.trim())}`);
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
            <button type="button" className="link-btn" onClick={() => navigate('/iam/roles')}>Roles</button>
            <span className="sep">/</span>
            <span>Create role</span>
          </div>
          <h1 className="page-title">Create role</h1>
          <p className="page-description">
            Roles are assumed by trusted entities to obtain temporary credentials. Pick a trusted service or edit the
            trust policy JSON, then attach permissions from the role detail page.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="ghost" onClick={() => navigate('/iam/roles')} disabled={saving}>
            <ArrowLeft size={15} /> Cancel
          </Button>
          <Button variant="primary" onClick={() => void handleCreate()} loading={saving} disabled={!roleName.trim()}>
            <ShieldCheck size={15} /> Create role
          </Button>
        </div>
      </div>

      {error && <div className="inline-error">{error}</div>}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">Role details</h2>
        <div className="form-grid" style={{ marginTop: 12 }}>
          <Field label="Role name" hint="Up to 64 characters: letters, numbers and +=,.@-_">
            <TextInput value={roleName} onChange={(e) => setRoleName(e.target.value)} placeholder="my-service-role" spellCheck={false} />
          </Field>
          <Field label="Path" hint="Organize roles, e.g. /service-role/">
            <TextInput value={path} onChange={(e) => setPath(e.target.value)} placeholder="/" spellCheck={false} />
          </Field>
          <Field label="Maximum session duration (seconds)" className="span-2" hint="Between 3600 (1 hour) and 43200 (12 hours).">
            <NumberInput value={maxSession} min={3600} max={43200} step={3600} onChange={(e) => setMaxSession(Number(e.target.value))} style={{ maxWidth: 240 }} />
          </Field>
          <Field label="Description" className="span-2" hint="What is this role for?">
            <TextInput value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Allows EC2 instances to read from S3" />
          </Field>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">Trusted entity</h2>
        <p className="card-subtitle">Who can assume this role. The trust policy can be edited on the role detail page later.</p>
        <div style={{ marginTop: 12 }}>
          <Field label="Trusted service">
            <Select value={preset} onChange={(e) => handlePreset(e.target.value)} style={{ maxWidth: 360 }}>
              {SERVICE_PRESETS.map((p) => (
                <option key={p.label} value={p.service}>{p.label}{p.service ? ` (${p.service})` : ''}</option>
              ))}
            </Select>
          </Field>
          <Field label="Trust policy (JSON)" hint="Replace ACCOUNT_ID with your account ID for cross-account access.">
            <Textarea value={trust} onChange={(e) => setTrust(e.target.value)} rows={14} spellCheck={false} />
          </Field>
        </div>
      </div>

      <div className="card card-pad">
        <h2 className="card-title">Tags</h2>
        <p className="card-subtitle">Key-value pairs to organize and identify the role.</p>
        <div style={{ marginTop: 10 }}>
          <TagEditor entries={tags} onChange={setTags} />
        </div>
      </div>
    </div>
  );
}
