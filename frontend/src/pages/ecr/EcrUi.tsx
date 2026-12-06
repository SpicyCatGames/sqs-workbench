import { useEffect, useState } from 'react';
import { AlertCircle, Terminal } from 'lucide-react';
import { Badge, Button, Modal } from '../../components/ui';
import { CopyButton } from '../sns/SnsUi';
import { ecrApi, type EcrAuthorization, type EcrRepository } from '../../lib/ecrApi';
import { loadSettings } from '../../lib/settingsStore';
import { errorMessage } from '../../lib/context';

// ------------------------------------------------------------------ badges

export function TagMutabilityBadge({ value }: { value: string }) {
  return value === 'IMMUTABLE' ? <Badge tone="warn">IMMUTABLE</Badge> : <Badge>MUTABLE</Badge>;
}

export function ScanOnPushBadge({ enabled }: { enabled: boolean }) {
  return enabled ? <Badge tone="success">Enabled</Badge> : <Badge>Disabled</Badge>;
}

export function ImageScanBadge({ status }: { status: string }) {
  switch (status) {
    case 'COMPLETE':
      return <Badge tone="success">Complete</Badge>;
    case 'IN_PROGRESS':
    case 'PENDING':
      return <Badge tone="warn">{status.replace('_', ' ')}</Badge>;
    case 'FAILED':
      return <Badge tone="dlq">Failed</Badge>;
    case 'ACTIVE':
      return <Badge tone="success">Active</Badge>;
    case 'INACTIVE':
      return <Badge tone="dlq">Inactive</Badge>;
    default:
      return <Badge>{status || 'Not scanned'}</Badge>;
  }
}

export function SeverityBadge({ severity }: { severity: string }) {
  const value = severity.toUpperCase();
  if (value === 'CRITICAL' || value === 'HIGH') return <Badge tone="dlq">{value}</Badge>;
  if (value === 'MEDIUM') return <Badge tone="warn">{value}</Badge>;
  if (value === 'LOW') return <Badge>{value}</Badge>;
  return <Badge>{value || 'UNKNOWN'}</Badge>;
}

// ---------------------------------------------------------------- helpers

export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KiB', 'MiB', 'GiB', 'TiB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

export function shortDigest(digest: string): string {
  const hash = digest.replace(/^sha256:/, '');
  return hash.length > 19 ? `${hash.slice(0, 19)}…` : digest;
}

/** The registry host of a repository URI, e.g. "123.dkr.ecr.us-east-1.amazonaws.com". */
export function repositoryHost(uri: string): string {
  return (uri || '').split('/')[0] ?? '';
}

export function pushCommands(uri: string, localName: string, region: string, registryHost: string): string[] {
  return [
    `aws ecr get-login-password --region ${region} | docker login --username AWS --password-stdin ${registryHost}`,
    `docker build -t ${localName || 'my-image'} .`,
    `docker tag ${localName || 'my-image'}:latest ${uri}:latest`,
    `docker push ${uri}:latest`,
  ];
}

// ------------------------------------------------------------- copy field

export function CopyField({ value, label }: { value: string; label?: string }) {
  return (
    <span className="copy-field">
      {label && <span className="copy-field-label">{label}</span>}
      <span className="mono copy-field-value">{value || '—'}</span>
      {value && <CopyButton text={value} size={12} />}
    </span>
  );
}

// ---------------------------------------------------- push commands modal

export function PushCommandsModal({
  open,
  repository,
  onClose,
}: {
  open: boolean;
  repository: EcrRepository | null;
  onClose: () => void;
}) {
  const [auth, setAuth] = useState<EcrAuthorization | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !repository) return;
    let alive = true;
    setAuth(null);
    setError('');
    setLoading(true);
    ecrApi
      .getAuthorizationToken()
      .then((res) => {
        if (alive) setAuth(res);
      })
      .catch((err) => {
        if (alive) setError(errorMessage(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, repository]);

  if (!repository) return null;

  const region = loadSettings().region || 'us-east-1';
  const host = auth?.registryHost || repositoryHost(repository.repositoryUri);
  const commands = pushCommands(repository.repositoryUri, repository.repositoryName, region, host);
  const loginLine = auth
    ? `echo '${auth.password}' | docker login --username '${auth.username}' --password-stdin ${host}`
    : '';

  return (
    <Modal
      open={open}
      title="View push commands"
      subtitle={`Authenticate Docker and push an image to ${repository.repositoryName}.`}
      onClose={onClose}
      wide
      footer={<Button variant="secondary" onClick={onClose}>Close</Button>}
    >
      <div className="inline-info">
        <Terminal size={16} />
        <span>
          Run these commands from the directory that contains your Dockerfile. Replace the tag when you push a new
          version.
        </span>
      </div>
      {error && (
        <div className="inline-error">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}
      <ol className="command-list">
        {commands.map((command, i) => (
          <li key={i} className="command-row">
            <span className="command-index">{i + 1}</span>
            <code className="command-block">{command}</code>
            <CopyButton text={command} size={13} />
          </li>
        ))}
      </ol>

      <h3 className="card-title" style={{ margin: '18px 0 8px' }}>Registry credentials</h3>
      <p className="field-hint" style={{ marginTop: 0 }}>
        {loading && 'Fetching an authorization token…'}
        {!loading && auth && `Token expires ${new Date(auth.expiresAt).toLocaleString()}.`}
        {!loading && !auth && !error && 'No authorization token available.'}
      </p>
      {auth && (
        <>
          <div className="command-row" style={{ marginBottom: 8 }}>
            <code className="command-block">{loginLine}</code>
            <CopyButton text={loginLine} size={13} />
          </div>
          <dl className="kv-grid">
            <div className="kv-row"><dt className="kv-label">Registry host</dt><dd className="kv-value kv-mono">{host}</dd></div>
            <div className="kv-row"><dt className="kv-label">Username</dt><dd className="kv-value kv-mono">{auth.username}</dd></div>
            <div className="kv-row"><dt className="kv-label">Password</dt><dd className="kv-value kv-mono">{auth.password}</dd></div>
          </dl>
        </>
      )}
    </Modal>
  );
}
