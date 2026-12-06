import { Badge } from '../../components/ui';
import type { BuildEnvironmentVariable, BuildSource, CodeBuildProjectPayload } from '../../lib/codeBuildApi';

// ------------------------------------------------------------------ badges

export function BuildStatusBadge({ status, complete }: { status: string; complete?: boolean }) {
  switch (status) {
    case 'SUCCEEDED':
      return <Badge tone="success">Succeeded</Badge>;
    case 'IN_PROGRESS':
      return <Badge tone="warn">In progress</Badge>;
    case 'QUEUED':
    case 'PROVISIONING':
    case 'DOWNLOAD_SOURCE':
    case 'INSTALL':
    case 'PRE_BUILD':
    case 'BUILD':
    case 'POST_BUILD':
    case 'UPLOAD_ARTIFACTS':
    case 'FINALIZING':
      return <Badge tone="warn">{phaseLabel(status)}</Badge>;
    case 'FAILED':
    case 'FAULT':
    case 'TIMED_OUT':
      return <Badge tone="dlq">{status.replace('_', ' ').toLowerCase()}</Badge>;
    case 'STOPPED':
      return <Badge>Stopped</Badge>;
    default:
      return <Badge>{complete === false && status ? phaseLabel(status) : 'Not built'}</Badge>;
  }
}

export function PhaseStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'SUCCEEDED':
      return <Badge tone="success">Succeeded</Badge>;
    case 'IN_PROGRESS':
      return <Badge tone="warn">In progress</Badge>;
    case 'FAILED':
    case 'FAULT':
    case 'TIMED_OUT':
      return <Badge tone="dlq">{status.toLowerCase()}</Badge>;
    case 'STOPPED':
      return <Badge>Stopped</Badge>;
    default:
      return <Badge>{status || 'Pending'}</Badge>;
  }
}

export function SourceTypeBadge({ type }: { type: string }) {
  switch (type) {
    case 'GITHUB':
      return <Badge>GitHub</Badge>;
    case 'GITHUB_ENTERPRISE':
      return <Badge>GitHub Enterprise</Badge>;
    case 'BITBUCKET':
      return <Badge>Bitbucket</Badge>;
    case 'CODECOMMIT':
      return <Badge>CodeCommit</Badge>;
    case 'S3':
      return <Badge tone="fifo">Amazon S3</Badge>;
    case 'NO_SOURCE':
      return <Badge>No source</Badge>;
    default:
      return <Badge>{type || '—'}</Badge>;
  }
}

// ------------------------------------------------------------------ labels

export function phaseLabel(phase: string): string {
  const labels: Record<string, string> = {
    SUBMITTED: 'Submitted',
    QUEUED: 'Queued',
    PROVISIONING: 'Provisioning',
    DOWNLOAD_SOURCE: 'Download source',
    INSTALL: 'Install',
    PRE_BUILD: 'Pre-build',
    BUILD: 'Build',
    POST_BUILD: 'Post-build',
    UPLOAD_ARTIFACTS: 'Upload artifacts',
    FINALIZING: 'Finalizing',
    COMPLETED: 'Completed',
  };
  return labels[phase] ?? phase;
}

export function formatIso(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '<1s';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  if (minutes < 60) return `${minutes}m ${rest}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** Duration between two ISO timestamps, in seconds. */
export function durationBetween(start?: string | null, end?: string | null): number {
  if (!start || !end) return 0;
  const a = new Date(start).getTime();
  const b = new Date(end).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 0;
  return (b - a) / 1000;
}

// -------------------------------------------------------------- catalog

export const SOURCE_TYPES: Array<{ type: string; label: string; hint: string }> = [
  { type: 'NO_SOURCE', label: 'No source', hint: 'Run the build from an inline buildspec only.' },
  { type: 'GITHUB', label: 'GitHub', hint: 'https://github.com/<owner>/<repo>.git' },
  { type: 'GITHUB_ENTERPRISE', label: 'GitHub Enterprise', hint: 'https://github.example.com/<owner>/<repo>.git' },
  { type: 'BITBUCKET', label: 'Bitbucket', hint: 'https://bitbucket.org/<owner>/<repo>.git' },
  { type: 'CODECOMMIT', label: 'AWS CodeCommit', hint: 'https://git-codecommit.<region>.amazonaws.com/v1/repos/<repo>' },
  { type: 'S3', label: 'Amazon S3', hint: 'The bucket that holds the source .zip.' },
];

export const COMPUTE_TYPES = [
  'BUILD_GENERAL1_SMALL',
  'BUILD_GENERAL1_MEDIUM',
  'BUILD_GENERAL1_LARGE',
  'BUILD_GENERAL1_XLARGE',
  'BUILD_GENERAL1_2XLARGE',
];

export const ENVIRONMENT_TYPES = ['LINUX_CONTAINER', 'LINUX_GPU_CONTAINER', 'ARM_CONTAINER', 'WINDOWS_SERVER'];

export const ARTIFACTS_TYPES = ['NO_ARTIFACTS', 'S3'];

export const COMMON_IMAGES = [
  'aws/codebuild/standard:5.0',
  'aws/codebuild/standard:6.0',
  'aws/codebuild/standard:7.0',
  'aws/codebuild/amazonlinux2-x86_64-standard:5.0',
  'aws/codebuild/amazonlinux2-aarch64-standard:3.0',
  'aws/codebuild/amazonlinux-x86_64-standard:5.0',
  'aws/codebuild/ubuntu-standard:7.0',
  'public.ecr.aws/docker/library/alpine:latest',
];

export const BUILDS_SPEC_TEMPLATE = `version: 0.2

phases:
  install:
    runtime-versions:
      nodejs: 20
    commands:
      - echo Installing dependencies
  pre_build:
    commands:
      - echo Logging in
  build:
    commands:
      - echo Build started on \`date\`
      - echo Write your build commands here
  post_build:
    commands:
      - echo Build completed on \`date\`
`;

// ---------------------------------------------------------------- helpers

export function defaultProjectPayload(name = ''): CodeBuildProjectPayload {
  return {
    name,
    description: '',
    source: {
      type: 'NO_SOURCE',
      location: '',
      buildspec: BUILDS_SPEC_TEMPLATE,
      gitCloneDepth: undefined,
      insecureSsl: false,
      reportBuildStatus: false,
    },
    artifacts: {
      type: 'NO_ARTIFACTS',
      location: '',
      path: '',
      name: '',
      namespaceType: '',
      packaging: '',
      overrideArtifactName: false,
      encryptionDisabled: false,
    },
    environment: {
      type: 'LINUX_CONTAINER',
      image: 'aws/codebuild/standard:5.0',
      computeType: 'BUILD_GENERAL1_SMALL',
      privilegedMode: false,
      imagePullCredentialsType: '',
      certificate: '',
      environmentVariables: [],
    },
    serviceRole: 'arn:aws:iam::000000000000:role/codebuild-role',
    timeoutInMinutes: 60,
    queuedTimeoutInMinutes: 480,
    encryptionKey: '',
    tags: {},
  };
}

export function newEnvVar(): BuildEnvironmentVariable {
  return { name: '', value: '', type: 'PLAINTEXT' };
}

/** Where the source comes from: an uploaded zip vs an external repository. */
export function isRepositorySource(source: BuildSource): boolean {
  return ['GITHUB', 'GITHUB_ENTERPRISE', 'BITBUCKET', 'CODECOMMIT'].includes(source.type);
}
