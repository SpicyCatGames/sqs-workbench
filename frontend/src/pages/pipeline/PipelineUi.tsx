import { Badge } from '../../components/ui';

// ------------------------------------------------------------------ badges

export function PipelineStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'Succeeded':
      return <Badge tone="success">Succeeded</Badge>;
    case 'InProgress':
    case 'Stopping':
      return <Badge tone="warn">{status === 'InProgress' ? 'In progress' : status}</Badge>;
    case 'Failed':
      return <Badge tone="dlq">Failed</Badge>;
    case 'Stopped':
    case 'Superseded':
      return <Badge>{status}</Badge>;
    default:
      return <Badge>{status || 'Never run'}</Badge>;
  }
}

export function ActionStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'Succeeded':
      return <Badge tone="success">Succeeded</Badge>;
    case 'InProgress':
      return <Badge tone="warn">In progress</Badge>;
    case 'Failed':
      return <Badge tone="dlq">Failed</Badge>;
    case 'Abandoned':
    case 'Stopped':
      return <Badge tone="dlq">{status}</Badge>;
    default:
      return <Badge>{status || 'Not run'}</Badge>;
  }
}

export function StageStatusBadge({ status, enabled }: { status: string; enabled: boolean }) {
  if (!enabled) return <Badge tone="warn">Transition disabled</Badge>;
  if (status === 'Succeeded') return <Badge tone="success">Succeeded</Badge>;
  if (status === 'InProgress') return <Badge tone="warn">In progress</Badge>;
  if (status === 'Failed') return <Badge tone="dlq">Failed</Badge>;
  return <Badge>{status || 'Not run'}</Badge>;
}

export function CategoryBadge({ category }: { category: string }) {
  switch (category) {
    case 'Source':
      return <Badge tone="fifo">Source</Badge>;
    case 'Build':
      return <Badge tone="success">Build</Badge>;
    case 'Test':
      return <Badge tone="warn">Test</Badge>;
    case 'Deploy':
      return <Badge tone="dlq">Deploy</Badge>;
    case 'Approval':
      return <Badge>Approval</Badge>;
    default:
      return <Badge>{category || 'Custom'}</Badge>;
  }
}

// ------------------------------------------------------------------ format

export function formatIso(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

/** Relative time such as "3 min ago". */
export function timeAgo(iso?: string | null): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, Date.now() - then);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

export function shortExecutionId(id: string): string {
  return id ? id.slice(0, 8) : '—';
}

// -------------------------------------------------------------- providers

export interface ActionProvider {
  key: string;
  category: string;
  owner: string;
  provider: string;
  version: string;
  configuration: Record<string, string>;
  outputs: string[];
  inputs: string[];
}

/** Common action providers, with sensible starter configuration. */
export const ACTION_PROVIDERS: ActionProvider[] = [
  {
    key: 'S3',
    category: 'Source',
    owner: 'AWS',
    provider: 'S3',
    version: '1',
    configuration: { S3Bucket: '', S3ObjectKey: '', PollForSourceChanges: 'false' },
    outputs: ['SourceArtifact'],
    inputs: [],
  },
  {
    key: 'CodeCommit',
    category: 'Source',
    owner: 'AWS',
    provider: 'CodeCommit',
    version: '1',
    configuration: { RepositoryName: '', BranchName: 'main' },
    outputs: ['SourceArtifact'],
    inputs: [],
  },
  {
    key: 'GitHub',
    category: 'Source',
    owner: 'ThirdParty',
    provider: 'GitHub',
    version: '1',
    configuration: { Owner: '', Repo: '', Branch: 'main', OAuthToken: '' },
    outputs: ['SourceArtifact'],
    inputs: [],
  },
  {
    key: 'CodeBuild',
    category: 'Build',
    owner: 'AWS',
    provider: 'CodeBuild',
    version: '1',
    configuration: { ProjectName: '' },
    outputs: ['BuildArtifact'],
    inputs: ['SourceArtifact'],
  },
  {
    key: 'CodeBuildTest',
    category: 'Test',
    owner: 'AWS',
    provider: 'CodeBuild',
    version: '1',
    configuration: { ProjectName: '' },
    outputs: ['TestArtifact'],
    inputs: ['SourceArtifact'],
  },
  {
    key: 'S3Deploy',
    category: 'Deploy',
    owner: 'AWS',
    provider: 'S3',
    version: '1',
    configuration: { BucketName: '', ObjectKey: '', Extract: 'false' },
    outputs: [],
    inputs: ['BuildArtifact'],
  },
  {
    key: 'CodeDeploy',
    category: 'Deploy',
    owner: 'AWS',
    provider: 'CodeDeploy',
    version: '1',
    configuration: { ApplicationName: '', DeploymentGroupName: '' },
    outputs: [],
    inputs: ['BuildArtifact'],
  },
  {
    key: 'ECS',
    category: 'Deploy',
    owner: 'AWS',
    provider: 'ECS',
    version: '1',
    configuration: { ClusterName: '', ServiceName: '', DeploymentTimeout: '15' },
    outputs: [],
    inputs: ['BuildArtifact'],
  },
  {
    key: 'CloudFormation',
    category: 'Deploy',
    owner: 'AWS',
    provider: 'CloudFormation',
    version: '1',
    configuration: {
      ActionMode: 'CREATE_UPDATE',
      StackName: '',
      TemplatePath: 'BuildArtifact::template.yaml',
      Capabilities: 'CAPABILITY_IAM',
    },
    outputs: [],
    inputs: ['BuildArtifact'],
  },
  {
    key: 'Lambda',
    category: 'Invoke',
    owner: 'AWS',
    provider: 'Lambda',
    version: '1',
    configuration: { FunctionName: '' },
    outputs: [],
    inputs: [],
  },
  {
    key: 'Manual',
    category: 'Approval',
    owner: 'AWS',
    provider: 'Manual',
    version: '1',
    configuration: { CustomData: 'Please review this change.' },
    outputs: [],
    inputs: [],
  },
];

export const ACTION_CATEGORIES = ['Source', 'Build', 'Test', 'Deploy', 'Invoke', 'Approval', 'Custom'];

export function providerFor(key: string): ActionProvider {
  return ACTION_PROVIDERS.find((p) => p.key === key) ?? ACTION_PROVIDERS[0];
}

/** A starter pipeline definition used by the create page. */
export function defaultStages(): Array<{ id: number; name: string; actions: Array<{ id: number; providerKey: string; name: string; runOrder: number; configuration: Array<{ key: string; value: string }>; inputArtifacts: string; outputArtifacts: string }> }> {
  return [
    {
      id: 1,
      name: 'Source',
      actions: [
        {
          id: 101,
          providerKey: 'S3',
          name: 'Source',
          runOrder: 1,
          configuration: [
            { key: 'S3Bucket', value: '' },
            { key: 'S3ObjectKey', value: '' },
            { key: 'PollForSourceChanges', value: 'false' },
          ],
          inputArtifacts: '',
          outputArtifacts: 'SourceArtifact',
        },
      ],
    },
    {
      id: 2,
      name: 'Build',
      actions: [
        {
          id: 102,
          providerKey: 'CodeBuild',
          name: 'Build',
          runOrder: 1,
          configuration: [{ key: 'ProjectName', value: '' }],
          inputArtifacts: 'SourceArtifact',
          outputArtifacts: 'BuildArtifact',
        },
      ],
    },
    {
      id: 3,
      name: 'Deploy',
      actions: [
        {
          id: 103,
          providerKey: 'S3Deploy',
          name: 'Deploy',
          runOrder: 1,
          configuration: [
            { key: 'BucketName', value: '' },
            { key: 'ObjectKey', value: 'app.zip' },
            { key: 'Extract', value: 'false' },
          ],
          inputArtifacts: 'BuildArtifact',
          outputArtifacts: '',
        },
      ],
    },
  ];
}
