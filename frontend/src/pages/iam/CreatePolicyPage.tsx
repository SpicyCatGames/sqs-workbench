import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FilePlus2 } from 'lucide-react';
import { iamApi, validatePolicyJson } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { Button, Field, Select, TextInput, Textarea } from '../../components/ui';
import { TagEditor, entriesToTags, type TagEntry } from './IamUi';

const TEMPLATES: { label: string; description: string; document: string }[] = [
  {
    label: 'Blank',
    description: 'Start from an empty statement list.',
    document: '{\n  "Version": "2012-10-17",\n  "Statement": []\n}',
  },
  {
    label: 'Administrator access',
    description: 'Full access to all services and resources.',
    document:
      '{\n  "Version": "2012-10-17",\n  "Statement": [\n    {\n      "Effect": "Allow",\n      "Action": "*",\n      "Resource": "*"\n    }\n  ]\n}',
  },
  {
    label: 'Read-only access',
    description: 'View and list resources without modifying them.',
    document:
      '{\n  "Version": "2012-10-17",\n  "Statement": [\n    {\n      "Effect": "Allow",\n      "Action": [\n        "s3:Get*",\n        "s3:List*",\n        "s3:Describe*",\n        "ec2:Describe*",\n        "ec2:Get*",\n        "iam:Get*",\n        "iam:List*"\n      ],\n      "Resource": "*"\n    }\n  ]\n}',
  },
  {
    label: 'S3 bucket access',
    description: 'List and read/write objects in a specific bucket.',
    document:
      '{\n  "Version": "2012-10-17",\n  "Statement": [\n    {\n      "Effect": "Allow",\n      "Action": [\n        "s3:ListBucket",\n        "s3:GetObject",\n        "s3:PutObject",\n        "s3:DeleteObject"\n      ],\n      "Resource": [\n        "arn:aws:s3:::BUCKET_NAME",\n        "arn:aws:s3:::BUCKET_NAME/*"\n      ]\n    }\n  ]\n}',
  },
  {
    label: 'SQS queue access',
    description: 'Send, receive and delete messages on a specific queue.',
    document:
      '{\n  "Version": "2012-10-17",\n  "Statement": [\n    {\n      "Effect": "Allow",\n      "Action": [\n        "sqs:SendMessage",\n        "sqs:ReceiveMessage",\n        "sqs:DeleteMessage",\n        "sqs:GetQueueAttributes",\n        "sqs:GetQueueUrl"\n      ],\n      "Resource": "arn:aws:sqs:REGION:ACCOUNT_ID:QUEUE_NAME"\n    }\n  ]\n}',
  },
];

export function CreatePolicyPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [policyName, setPolicyName] = useState('');
  const [path, setPath] = useState('/');
  const [description, setDescription] = useState('');
  const [template, setTemplate] = useState(TEMPLATES[0].label);
  const [document, setDocument] = useState(TEMPLATES[0].document);
  const [tags, setTags] = useState<TagEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleTemplate = (label: string) => {
    setTemplate(label);
    const found = TEMPLATES.find((t) => t.label === label);
    if (found) setDocument(found.document);
  };

  const handleCreate = async () => {
    setSaving(true);
    setError('');
    if (!policyName.trim()) {
      setError('Policy name is required.');
      setSaving(false);
      return;
    }
    const validation = validatePolicyJson(document);
    if (validation) {
      setError(validation);
      setSaving(false);
      return;
    }
    try {
      const res = await iamApi.createPolicy({
        policyName: policyName.trim(),
        path: path.trim() || '/',
        description: description.trim() || undefined,
        document,
        tags: entriesToTags(tags),
      });
      toast('success', 'Policy created', policyName.trim());
      navigate(`/iam/policies/${encodeURIComponent(res.arn)}`);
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
            <button type="button" className="link-btn" onClick={() => navigate('/iam/policies')}>Policies</button>
            <span className="sep">/</span>
            <span>Create policy</span>
          </div>
          <h1 className="page-title">Create policy</h1>
          <p className="page-description">
            Customer managed policies can be attached to users, groups and roles. Start from a template or write JSON directly.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="ghost" onClick={() => navigate('/iam/policies')} disabled={saving}>
            <ArrowLeft size={15} /> Cancel
          </Button>
          <Button variant="primary" onClick={() => void handleCreate()} loading={saving} disabled={!policyName.trim()}>
            <FilePlus2 size={15} /> Create policy
          </Button>
        </div>
      </div>

      {error && <div className="inline-error">{error}</div>}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">Policy details</h2>
        <div className="form-grid" style={{ marginTop: 12 }}>
          <Field label="Policy name" hint="Up to 128 characters: letters, numbers and +=,.@-_">
            <TextInput value={policyName} onChange={(e) => setPolicyName(e.target.value)} placeholder="my-s3-access" spellCheck={false} />
          </Field>
          <Field label="Path" hint="Organize policies, e.g. /service-role/">
            <TextInput value={path} onChange={(e) => setPath(e.target.value)} placeholder="/" spellCheck={false} />
          </Field>
          <Field label="Description" className="span-2" hint="What does this policy allow?">
            <TextInput value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Grants read access to the reports bucket" />
          </Field>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">Policy document</h2>
        <p className="card-subtitle">Replace placeholders such as BUCKET_NAME, REGION and ACCOUNT_ID with real values.</p>
        <div style={{ marginTop: 12 }}>
          <Field label="Template">
            <Select value={template} onChange={(e) => handleTemplate(e.target.value)} style={{ maxWidth: 320 }}>
              {TEMPLATES.map((t) => <option key={t.label} value={t.label}>{t.label} — {t.description}</option>)}
            </Select>
          </Field>
          <Field label="JSON document" hint="Must be a JSON object with a Statement element.">
            <Textarea value={document} onChange={(e) => setDocument(e.target.value)} rows={18} spellCheck={false} />
          </Field>
        </div>
      </div>

      <div className="card card-pad">
        <h2 className="card-title">Tags</h2>
        <p className="card-subtitle">Key-value pairs to organize and identify the policy.</p>
        <div style={{ marginTop: 10 }}>
          <TagEditor entries={tags} onChange={setTags} />
        </div>
      </div>
    </div>
  );
}
