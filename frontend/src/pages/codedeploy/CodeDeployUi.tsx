import { Badge } from '../../components/ui';
import type { ComputePlatform, DeploymentRevision } from '../../lib/codeDeployApi';

// ------------------------------------------------------------------ badges

export function DeploymentStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'Succeeded':
      return <Badge tone="success">Succeeded</Badge>;
    case 'InProgress':
      return <Badge tone="warn">In progress</Badge>;
    case 'Queued':
    case 'Ready':
      return <Badge tone="warn">{status}</Badge>;
    case 'Failed':
    case 'BakeryError':
      return <Badge tone="dlq">{status}</Badge>;
    case 'Stopped':
      return <Badge>Stopped</Badge>;
    case 'Created':
      return <Badge>Created</Badge>;
    default:
      return <Badge>{status || '—'}</Badge>;
  }
}

export function PlatformBadge({ platform }: { platform: string }) {
  switch (platform) {
    case 'Lambda':
      return <Badge tone="fifo">Lambda</Badge>;
    case 'ECS':
      return <Badge tone="warn">ECS</Badge>;
    case 'Server':
      return <Badge>EC2 / on-premises</Badge>;
    default:
      return <Badge>{platform || '—'}</Badge>;
  }
}

export function LifecycleStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'Succeeded':
      return <Badge tone="success">Succeeded</Badge>;
    case 'InProgress':
      return <Badge tone="warn">In progress</Badge>;
    case 'Failed':
      return <Badge tone="dlq">Failed</Badge>;
    case 'Skipped':
      return <Badge>Skipped</Badge>;
    default:
      return <Badge>{status || 'Pending'}</Badge>;
  }
}

// ------------------------------------------------------------------ format

export function formatIso(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export function revisionLabel(revision: DeploymentRevision): string {
  switch (revision.type) {
    case 'S3':
      return `s3://${revision.bucket || '—'}/${revision.key || '—'}`;
    case 'GitHub':
      return `${revision.repository || '—'} @ ${revision.commitId ? revision.commitId.slice(0, 8) : '—'}`;
    case 'AppSpecContent':
      return 'Inline AppSpec content';
    default:
      return revision.type || '—';
  }
}

export const DEPLOYMENT_STATUSES = [
  'Created',
  'Queued',
  'Ready',
  'InProgress',
  'Succeeded',
  'Failed',
  'Stopped',
];

export const COMPUTE_PLATFORMS: Array<{ value: ComputePlatform; label: string; description: string }> = [
  {
    value: 'Server',
    label: 'EC2 / On-premises',
    description: 'Deploy to EC2 instances or on-premises servers using the CodeDeploy agent.',
  },
  {
    value: 'Lambda',
    label: 'AWS Lambda',
    description: 'Shift traffic between Lambda function versions through an alias.',
  },
  {
    value: 'ECS',
    label: 'Amazon ECS',
    description: 'Blue/green deployments to ECS services behind an Elastic Load Balancer.',
  },
];

export const ECS_APPSPEC_TEMPLATE = `{
  "version": 0.0,
  "Resources": [
    {
      "TargetService": {
        "Type": "AWS::ECS::Service",
        "Properties": {
          "TaskDefinition": "my-task:2",
          "LoadBalancerInfo": {
            "ContainerName": "app",
            "ContainerPort": 80
          }
        }
      }
    }
  ],
  "Hooks": [
    { "BeforeAllowTraffic": "my-before-traffic-hook" },
    { "AfterAllowTraffic": "my-after-traffic-hook" }
  ]
}`;

export const LAMBDA_APPSPEC_TEMPLATE = `{
  "version": 0.0,
  "Resources": [
    {
      "myFunction": {
        "Type": "AWS::Lambda::Function",
        "Properties": {
          "Name": "my-function",
          "Alias": "live",
          "CurrentVersion": "1",
          "TargetVersion": "2"
        }
      }
    }
  ],
  "Hooks": [
    { "BeforeAllowTraffic": "my-before-traffic-hook" },
    { "AfterAllowTraffic": "my-after-traffic-hook" }
  ]
}`;

export const SERVER_APPSPEC_TEMPLATE = `version: 0.0
os: linux
files:
  - source: /
    destination: /var/www/html
hooks:
  BeforeInstall:
    - location: scripts/before_install.sh
      timeout: 300
      runas: root
  ApplicationStart:
    - location: scripts/start_server.sh
      timeout: 300
      runas: root
`;

export function appSpecTemplate(platform: string): string {
  if (platform === 'ECS') return ECS_APPSPEC_TEMPLATE;
  if (platform === 'Lambda') return LAMBDA_APPSPEC_TEMPLATE;
  return SERVER_APPSPEC_TEMPLATE;
}

/** A tag filter row used by the deployment group form. */
export function newTagFilter() {
  return { key: '', value: '', type: 'KEY_AND_VALUE' };
}
