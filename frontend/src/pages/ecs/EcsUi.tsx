import { Badge } from '../../components/ui';

export function ClusterStatusBadge({ status }: { status: string }) {
  if (status === 'ACTIVE') return <Badge tone="success">ACTIVE</Badge>;
  if (status === 'INACTIVE') return <Badge tone="dlq">INACTIVE</Badge>;
  return <Badge>{status || 'UNKNOWN'}</Badge>;
}

export function ServiceStatusBadge({ status }: { status: string }) {
  if (status === 'ACTIVE') return <Badge tone="success">ACTIVE</Badge>;
  if (status === 'DRAINING') return <Badge tone="warn">DRAINING</Badge>;
  if (status === 'INACTIVE') return <Badge tone="dlq">INACTIVE</Badge>;
  return <Badge>{status || 'UNKNOWN'}</Badge>;
}

export function TaskStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'RUNNING':
      return <Badge tone="success">RUNNING</Badge>;
    case 'PENDING':
    case 'PROVISIONING':
    case 'ACTIVATING':
      return <Badge tone="warn">{status}</Badge>;
    case 'STOPPED':
    case 'DEPROVISIONING':
    case 'DEACTIVATING':
      return <Badge tone="dlq">{status}</Badge>;
    default:
      return <Badge>{status || 'UNKNOWN'}</Badge>;
  }
}

export function TaskDefinitionStatusBadge({ status }: { status: string }) {
  if (status === 'ACTIVE') return <Badge tone="success">ACTIVE</Badge>;
  if (status === 'INACTIVE') return <Badge tone="dlq">INACTIVE</Badge>;
  return <Badge>{status || 'UNKNOWN'}</Badge>;
}

/** The last path segment of a task or service ARN. */
export function shortArn(arn: string): string {
  if (!arn) return '—';
  const tail = arn.split('/').pop() ?? arn;
  return tail || arn;
}

/** Family:revision label for a task definition ARN. */
export function taskDefLabel(arn: string): string {
  if (!arn) return '—';
  const marker = arn.split('task-definition/').pop() ?? arn;
  return marker || arn;
}

/** The family and revision of a task definition, e.g. { family: "web", revision: 1 }. */
export function parseTaskDefinitionRef(ref: string): { family: string; revision?: number } {
  const label = taskDefLabel(ref);
  const [family, revision] = label.split(':');
  return { family: family ?? label, revision: revision ? Number(revision) : undefined };
}

export function formatCpu(value?: string): string {
  if (!value) return '—';
  const n = Number(value);
  return Number.isNaN(n) ? value : `${(n / 1024).toFixed(n % 1024 === 0 ? 0 : 2)} vCPU`;
}

export function formatMemory(value?: string): string {
  if (!value) return '—';
  const n = Number(value);
  if (Number.isNaN(n)) return value;
  return n >= 1024 ? `${(n / 1024).toFixed(n % 1024 === 0 ? 0 : 1)} GiB` : `${n} MiB`;
}
