import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Code2,
  FileJson,
  Package,
  Plus,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Tags as TagsIcon,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  ecrApi,
  type EcrImage,
  type EcrRepository,
  type EcrScanResult,
} from '../../lib/ecrApi';
import { errorMessage, useToast } from '../../lib/context';
import { formatIsoDate, useReload } from '../../lib/useReload';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  KeyValue,
  Modal,
  Select,
  SkeletonRows,
  Stat,
  Tabs,
  Textarea,
  TextInput,
  Toggle,
  type TabDef,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { CopyButton } from '../sns/SnsUi';
import {
  CopyField,
  formatBytes,
  ImageScanBadge,
  PushCommandsModal,
  SeverityBadge,
  shortDigest,
  TagMutabilityBadge,
} from './EcrUi';

const TABS: TabDef[] = [
  { id: 'images', label: 'Images', icon: <Package size={14} /> },
  { id: 'details', label: 'Details', icon: <FileJson size={14} /> },
  { id: 'lifecycle', label: 'Lifecycle policy', icon: <RefreshCw size={14} /> },
  { id: 'permissions', label: 'Permissions', icon: <ShieldCheck size={14} /> },
  { id: 'tags', label: 'Tags', icon: <TagsIcon size={14} /> },
];

const LIFECYCLE_EXAMPLE = JSON.stringify(
  {
    rules: [
      {
        rulePriority: 1,
        description: 'Expire untagged images after 14 days',
        selection: {
          tagStatus: 'untagged',
          countType: 'sinceImagePushed',
          countUnit: 'days',
          countNumber: 14,
        },
        action: { type: 'expire' },
      },
    ],
  },
  null,
  2,
);

const POLICY_EXAMPLE = JSON.stringify(
  {
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'AllowPull',
        Effect: 'Allow',
        Principal: { AWS: 'arn:aws:iam::123456789012:root' },
        Action: ['ecr:GetDownloadUrlForLayer', 'ecr:BatchGetImage', 'ecr:BatchCheckLayerAvailability'],
      },
    ],
  },
  null,
  2,
);

export function RepositoryDetailPage() {
  const { name = '' } = useParams<{ name: string }>();
  const repositoryName = name;
  const navigate = useNavigate();
  const { toast } = useToast();

  const [repo, setRepo] = useState<EcrRepository | null>(null);
  const [images, setImages] = useState<EcrImage[]>([]);
  const [lifecycleText, setLifecycleText] = useState('');
  const [lifecycleEvaluatedAt, setLifecycleEvaluatedAt] = useState('');
  const [policyText, setPolicyText] = useState('');
  const [tab, setTab] = useState('images');
  const [pushOpen, setPushOpen] = useState(false);
  const [deleteRepoOpen, setDeleteRepoOpen] = useState(false);
  const [forceDelete, setForceDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const [repoRes, imageRes] = await Promise.all([
      ecrApi.getRepository(repositoryName),
      ecrApi.listImages(repositoryName),
    ]);
    setRepo(repoRes);
    setImages(imageRes.images);
    try {
      const lifecycle = await ecrApi.getLifecyclePolicy(repositoryName);
      setLifecycleText(lifecycle.policyText);
      setLifecycleEvaluatedAt(lifecycle.lastEvaluatedAt);
    } catch {
      setLifecycleText('');
      setLifecycleEvaluatedAt('');
    }
    try {
      const policy = await ecrApi.getRepositoryPolicy(repositoryName);
      setPolicyText(policy.policyText);
    } catch {
      setPolicyText('');
    }
  }, [repositoryName]);

  const totalSize = useMemo(() => images.reduce((n, i) => n + i.sizeBytes, 0), [images]);
  const lastPushed = useMemo(() => {
    const dates = images.map((i) => i.pushedAt).filter(Boolean).sort();
    return dates[dates.length - 1] ?? '';
  }, [images]);

  const handleDeleteRepo = async () => {
    if (!repo) return;
    setBusy(true);
    try {
      await ecrApi.deleteRepository(repo.repositoryName, forceDelete);
      toast('success', 'Repository deleted', repo.repositoryName);
      navigate('/ecr');
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setBusy(false);
      setDeleteRepoOpen(false);
    }
  };

  if (loading && !repo) {
    return (
      <div className="page">
        <div className="breadcrumbs">
          <Link to="/ecr">ECR</Link>
          <span className="sep">/</span>
          <Link to="/ecr">Repositories</Link>
          <span className="sep">/</span>
          <span>{repositoryName}</span>
        </div>
        <div className="table-wrap"><SkeletonRows rows={6} /></div>
      </div>
    );
  }

  if (error && !repo) {
    return (
      <div className="page">
        <div className="breadcrumbs">
          <Link to="/ecr">ECR</Link>
          <span className="sep">/</span>
          <Link to="/ecr">Repositories</Link>
          <span className="sep">/</span>
          <span>{repositoryName}</span>
        </div>
        <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>
      </div>
    );
  }

  if (!repo) return null;

  return (
    <div className="page">
      <div className="breadcrumbs">
        <Link to="/ecr">ECR</Link>
        <span className="sep">/</span>
        <Link to="/ecr">Repositories</Link>
        <span className="sep">/</span>
        <span>{repo.repositoryName}</span>
      </div>

      <div className="detail-header-card">
        <div style={{ minWidth: 0 }}>
          <div className="detail-title-row">
            <h1 className="detail-name">{repo.repositoryName}</h1>
            <TagMutabilityBadge value={repo.imageTagMutability} />
            {repo.scanOnPush && <Badge tone="success">Scan on push</Badge>}
          </div>
          <div className="detail-meta">
            <span className="mono">{repo.repositoryUri}</span>
            <CopyButton text={repo.repositoryUri} size={12} />
            <span>Created {formatIsoDate(repo.createdAt)}</span>
          </div>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="secondary" onClick={() => setPushOpen(true)}>
            <Terminal size={15} /> View push commands
          </Button>
          <Button
            variant="danger"
            onClick={() => { setForceDelete(false); setDeleteRepoOpen(true); }}
          >
            <Trash2 size={15} /> Delete
          </Button>
        </div>
      </div>

      <div className="stats-row">
        <Stat label="Images" value={images.length} icon={<Package size={17} />} />
        <Stat label="Total size" value={formatBytes(totalSize)} icon={<Package size={17} />} />
        <Stat label="Last pushed" value={<span style={{ fontSize: 14 }}>{formatIsoDate(lastPushed)}</span>} icon={<RefreshCw size={17} />} />
        <Stat label="Encryption" value={repo.encryptionType || 'AES256'} icon={<ShieldCheck size={17} />} />
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === 'images' && (
        <ImagesTab
          repository={repo}
          images={images}
          onReload={load}
          onViewPush={() => setPushOpen(true)}
        />
      )}

      {tab === 'details' && (
        <DetailsTab repository={repo} onReload={load} />
      )}

      {tab === 'lifecycle' && (
        <LifecycleTab
          repository={repo}
          policyText={lifecycleText}
          lastEvaluatedAt={lifecycleEvaluatedAt}
          onSaved={(text) => { setLifecycleText(text); void load(); }}
        />
      )}

      {tab === 'permissions' && (
        <PermissionsTab repository={repo} policyText={policyText} onSaved={(text) => { setPolicyText(text); void load(); }} />
      )}

      {tab === 'tags' && <TagsTab repository={repo} onReload={load} />}

      <PushCommandsModal open={pushOpen} repository={repo} onClose={() => setPushOpen(false)} />

      <Modal
        open={deleteRepoOpen}
        title="Delete repository?"
        onClose={() => setDeleteRepoOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteRepoOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="danger" onClick={() => void handleDeleteRepo()} loading={busy}>Delete</Button>
          </>
        }
      >
        <p style={{ marginTop: 0, fontSize: 13 }}>
          Delete <strong>{repo.repositoryName}</strong>? This cannot be undone.
        </p>
        <Toggle
          checked={forceDelete}
          onChange={setForceDelete}
          label="Force delete — also delete every image in the repository"
        />
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ images

function ImagesTab({
  repository,
  images,
  onReload,
  onViewPush,
}: {
  repository: EcrRepository;
  images: EcrImage[];
  onReload: () => Promise<void>;
  onViewPush: () => void;
}) {
  const { toast } = useToast();
  const [filter, setFilter] = useState('');
  const [tagStatus, setTagStatus] = useState<'ALL' | 'TAGGED' | 'UNTAGGED'>('ALL');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [manifestTarget, setManifestTarget] = useState<EcrImage | null>(null);
  const [scanTarget, setScanTarget] = useState<EcrImage | null>(null);
  const [deleteTargets, setDeleteTargets] = useState<EcrImage[] | null>(null);
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return images.filter((image) => {
      if (tagStatus === 'TAGGED' && image.tags.length === 0) return false;
      if (tagStatus === 'UNTAGGED' && image.tags.length > 0) return false;
      if (!q) return true;
      return (
        image.digest.toLowerCase().includes(q) ||
        image.tags.some((t) => t.toLowerCase().includes(q)) ||
        image.mediaType.toLowerCase().includes(q)
      );
    });
  }, [images, filter, tagStatus]);

  const allChecked = filtered.length > 0 && filtered.every((i) => selected.has(i.digest));

  const toggleAll = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allChecked) {
        for (const image of filtered) next.delete(image.digest);
      } else {
        for (const image of filtered) next.add(image.digest);
      }
      return next;
    });
  };

  const toggleOne = (digest: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(digest)) next.delete(digest);
      else next.add(digest);
      return next;
    });
  };

  const handleDelete = async () => {
    if (!deleteTargets) return;
    setBusy(true);
    try {
      const res = await ecrApi.deleteImages(
        repository.repositoryName,
        deleteTargets.map((i) => ({ imageDigest: i.digest })),
      );
      toast(
        res.failures.length ? 'error' : 'success',
        `${res.deleted} image${res.deleted === 1 ? '' : 's'} deleted`,
        res.failures.length ? res.failures.join('; ') : repository.repositoryName,
      );
      setDeleteTargets(null);
      setSelected(new Set());
      await onReload();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="prop-stack">
      <div className="filter-bar" style={{ marginBottom: 12 }}>
        <div style={{ position: 'relative', width: '100%', maxWidth: 320 }}>
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by tag or digest…"
          />
        </div>
        <Select
          value={tagStatus}
          onChange={(e) => setTagStatus(e.target.value as 'ALL' | 'TAGGED' | 'UNTAGGED')}
          style={{ maxWidth: 190 }}
        >
          <option value="ALL">All images</option>
          <option value="TAGGED">Tagged</option>
          <option value="UNTAGGED">Untagged</option>
        </Select>
        <span style={{ flex: 1 }} />
        {selected.size > 0 && (
          <Button
            variant="danger"
            size="sm"
            onClick={() => setDeleteTargets(images.filter((i) => selected.has(i.digest)))}
          >
            <Trash2 size={13} /> Delete {selected.size} selected
          </Button>
        )}
      </div>

      {images.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Package size={28} />}
            title="No images"
            description="Push an image to this repository with Docker, then refresh."
            action={<Button variant="primary" onClick={onViewPush}><Terminal size={15} /> View push commands</Button>}
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState title="No matching images" description="Adjust the tag filter or search text." />
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 34 }}>
                  <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Select all images" />
                </th>
                <th>Image digest</th>
                <th>Tags</th>
                <th className="num-cell">Size</th>
                <th>Pushed at</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((image) => (
                <tr key={image.digest}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selected.has(image.digest)}
                      onChange={() => toggleOne(image.digest)}
                      aria-label={`Select ${image.digest}`}
                    />
                  </td>
                  <td className="mono" title={image.digest}>
                    <div className="copy-field">
                      <span className="copy-field-value">{shortDigest(image.digest)}</span>
                      <CopyButton text={image.digest} size={12} />
                    </div>
                  </td>
                  <td>
                    {image.tags.length ? (
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {image.tags.map((t) => <Badge key={t}>{t}</Badge>)}
                      </div>
                    ) : (
                      <span className="muted">Untagged</span>
                    )}
                  </td>
                  <td className="num-cell">{formatBytes(image.sizeBytes)}</td>
                  <td>{formatIsoDate(image.pushedAt)}</td>
                  <td><ImageScanBadge status={image.status} /></td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions">
                      <Button variant="ghost" size="sm" onClick={() => setManifestTarget(image)}>
                        <Code2 size={13} /> Manifest
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setScanTarget(image)}>
                        <ScanLine size={13} /> Scan
                      </Button>
                      <IconButton
                        className="danger"
                        title="Delete image"
                        onClick={() => setDeleteTargets([image])}
                      >
                        <Trash2 size={15} />
                      </IconButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="muted" style={{ fontSize: 12 }}>
        Tip: deleting an image removes every tag that points to its digest.
      </div>

      <ImageManifestModal
        repositoryName={repository.repositoryName}
        image={manifestTarget}
        onClose={() => setManifestTarget(null)}
      />

      <ImageScanModal
        repositoryName={repository.repositoryName}
        image={scanTarget}
        onClose={() => { setScanTarget(null); void onReload(); }}
      />

      <ConfirmDialog
        open={!!deleteTargets}
        title="Delete images?"
        message={
          <>
            Delete {deleteTargets?.length ?? 0} image{deleteTargets?.length === 1 ? '' : 's'} from{' '}
            <strong>{repository.repositoryName}</strong>? Tags pointing to the selected digests are removed.
          </>
        }
        confirmLabel="Delete"
        loading={busy}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTargets(null)}
      />
    </div>
  );
}

// ---------------------------------------------------------- manifest modal

function ImageManifestModal({
  repositoryName,
  image,
  onClose,
}: {
  repositoryName: string;
  image: EcrImage | null;
  onClose: () => void;
}) {
  const [manifest, setManifest] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!image) return;
    let alive = true;
    setManifest('');
    setError('');
    setLoading(true);
    ecrApi
      .getImageManifest(repositoryName, { imageDigest: image.digest })
      .then((res) => {
        if (!alive) return;
        try {
          setManifest(JSON.stringify(JSON.parse(res.manifest), null, 2));
        } catch {
          setManifest(res.manifest);
        }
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
  }, [repositoryName, image]);

  const pretty = manifest;

  return (
    <Modal
      open={!!image}
      title="Image manifest"
      subtitle={image ? `${image.tags.join(', ') || 'Untagged'} · ${image.digest}` : undefined}
      onClose={onClose}
      wide
      footer={<Button variant="secondary" onClick={onClose}>Close</Button>}
    >
      {loading && <SkeletonRows rows={5} />}
      {error && <div className="inline-error"><AlertTriangle size={16} /><span>{error}</span></div>}
      {!loading && !error && (
        <>
          <div className="card-title-row" style={{ marginBottom: 8 }}>
            <span className="muted" style={{ fontSize: 12.5 }}>{image?.mediaType || 'Manifest'}</span>
            <span style={{ flex: 1 }} />
            <CopyButton text={pretty} size={13} />
          </div>
          <pre className="msg-body-preview" style={{ maxHeight: 460 }}>{pretty || 'Empty manifest'}</pre>
        </>
      )}
    </Modal>
  );
}

// -------------------------------------------------------------- scan modal

function ImageScanModal({
  repositoryName,
  image,
  onClose,
}: {
  repositoryName: string;
  image: EcrImage | null;
  onClose: () => void;
}) {
  const [result, setResult] = useState<EcrScanResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);

  const find = async () => {
    if (!image) return;
    setLoading(true);
    setError('');
    try {
      const res = await ecrApi.getScanFindings(repositoryName, { imageDigest: image.digest });
      setResult(res);
      setNotFound(false);
    } catch (err) {
      setResult(null);
      setNotFound(true);
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const startScan = async () => {
    if (!image) return;
    setBusy(true);
    setError('');
    try {
      await ecrApi.startImageScan(repositoryName, { imageDigest: image.digest });
      await new Promise((resolve) => window.setTimeout(resolve, 600));
      const res = await ecrApi.getScanFindings(repositoryName, { imageDigest: image.digest });
      setResult(res);
      setNotFound(false);
    } catch (err) {
      setResult(null);
      setNotFound(true);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!image) return;
    setResult(null);
    setError('');
    setNotFound(false);
    void find();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repositoryName, image]);

  const findings = result?.findings ?? [];

  return (
    <Modal
      open={!!image}
      title="Image scan findings"
      subtitle={image ? `${image.tags.join(', ') || 'Untagged'} · ${shortDigest(image.digest)}` : undefined}
      onClose={onClose}
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button variant="secondary" onClick={() => void find()} disabled={loading || busy}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => void startScan()} loading={busy}>
            <ScanLine size={14} /> Scan image
          </Button>
        </>
      }
    >
      {error && (
        <div className="inline-info">
          <AlertTriangle size={16} />
          <span>
            {notFound ? `No scan results yet. ${error}` : error} Run a scan to create a basic vulnerability report.
          </span>
        </div>
      )}
      {loading && <SkeletonRows rows={4} />}
      {!loading && !error && result && (
        <div className="prop-stack">
          <dl className="kv-grid">
            <KeyValue label="Scan status"><ImageScanBadge status={result.status} /></KeyValue>
            <KeyValue label="Completed">{formatIsoDate(result.completedAt)}</KeyValue>
            <KeyValue label="Findings">{findings.length}</KeyValue>
          </dl>
          {Object.keys(result.severityCounts).length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {Object.entries(result.severityCounts).map(([severity, count]) => (
                <span key={severity} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                  <SeverityBadge severity={severity} /> <span className="muted">{count}</span>
                </span>
              ))}
            </div>
          )}
          {findings.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck size={28} />}
              title="No vulnerabilities found"
              description="This image scan reported no findings."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Finding</th>
                    <th>Package / URI</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {findings.map((finding, i) => (
                    <tr key={`${finding.name}-${i}`}>
                      <td><SeverityBadge severity={finding.severity} /></td>
                      <td className="mono">{finding.name || '—'}</td>
                      <td className="mono">{finding.uri || '—'}</td>
                      <td>{finding.description || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

// ----------------------------------------------------------------- details

function DetailsTab({ repository, onReload }: { repository: EcrRepository; onReload: () => Promise<void> }) {
  const { toast } = useToast();
  const [mutability, setMutability] = useState(repository.imageTagMutability);
  const [scanOnPush, setScanOnPush] = useState(repository.scanOnPush);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMutability(repository.imageTagMutability);
    setScanOnPush(repository.scanOnPush);
  }, [repository.imageTagMutability, repository.scanOnPush]);

  const dirty = mutability !== repository.imageTagMutability || scanOnPush !== repository.scanOnPush;

  const save = async () => {
    setSaving(true);
    try {
      if (mutability !== repository.imageTagMutability) {
        await ecrApi.putImageTagMutability(repository.repositoryName, mutability);
      }
      if (scanOnPush !== repository.scanOnPush) {
        await ecrApi.putImageScanningConfiguration(repository.repositoryName, scanOnPush);
      }
      toast('success', 'Repository settings saved', repository.repositoryName);
      await onReload();
    } catch (err) {
      toast('error', 'Save failed', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="prop-stack">
      <div className="card card-pad">
        <h3 className="card-title" style={{ marginBottom: 12 }}>Repository details</h3>
        <dl className="kv-grid">
          <KeyValue label="Repository name">{repository.repositoryName}</KeyValue>
          <KeyValue label="Registry ID">{repository.registryId}</KeyValue>
          <KeyValue label="URI">
            <CopyField value={repository.repositoryUri} />
          </KeyValue>
          <KeyValue label="ARN">
            <CopyField value={repository.repositoryArn} />
          </KeyValue>
          <KeyValue label="Created">{formatIsoDate(repository.createdAt)}</KeyValue>
          <KeyValue label="Encryption">
            {repository.encryptionType === 'KMS' ? `KMS${repository.kmsKey ? ` · ${repository.kmsKey}` : ''}` : 'AES-256'}
          </KeyValue>
          <KeyValue label="Tags">{Object.keys(repository.tags).length}</KeyValue>
        </dl>
      </div>

      <div className="card card-pad">
        <div className="card-title-row" style={{ marginBottom: 12 }}>
          <h3 className="card-title">Repository settings</h3>
          <span style={{ flex: 1 }} />
          <Button variant="primary" size="sm" onClick={() => void save()} loading={saving} disabled={!dirty}>
            Save
          </Button>
        </div>
        <div className="form-grid">
          <Field label="Tag immutability" hint="Immutable repositories reject pushes that overwrite an existing tag.">
            <Select value={mutability} onChange={(e) => setMutability(e.target.value)}>
              <option value="MUTABLE">Mutable</option>
              <option value="IMMUTABLE">Immutable</option>
            </Select>
          </Field>
          <Field label="Scan on push" hint="Start a vulnerability scan whenever an image is pushed.">
            <Toggle checked={scanOnPush} onChange={setScanOnPush} label="Scan images on push" />
          </Field>
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------- lifecycle

function LifecycleTab({
  repository,
  policyText,
  lastEvaluatedAt,
  onSaved,
}: {
  repository: EcrRepository;
  policyText: string;
  lastEvaluatedAt: string;
  onSaved: (text: string) => void;
}) {
  const { toast } = useToast();
  const [draft, setDraft] = useState(policyText);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => setDraft(policyText), [policyText]);

  const save = async () => {
    setSaving(true);
    try {
      await ecrApi.putLifecyclePolicy(repository.repositoryName, draft);
      toast('success', 'Lifecycle policy saved', repository.repositoryName);
      onSaved(draft.trim());
    } catch (err) {
      toast('error', 'Save failed', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await ecrApi.deleteLifecyclePolicy(repository.repositoryName);
      toast('success', 'Lifecycle policy deleted', repository.repositoryName);
      setDeleteOpen(false);
      onSaved('');
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="prop-stack">
      <div className="card card-pad">
        <div className="card-title-row" style={{ marginBottom: 10 }}>
          <h3 className="card-title">Lifecycle policy</h3>
          {policyText && <Badge tone="success">Configured</Badge>}
          <span style={{ flex: 1 }} />
          <Button variant="secondary" size="sm" onClick={() => setDraft(LIFECYCLE_EXAMPLE)}>
            Use example
          </Button>
          {policyText && (
            <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={13} /> Delete
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={() => void save()} loading={saving} disabled={!draft.trim()}>
            Save
          </Button>
        </div>
        <p className="card-subtitle" style={{ marginBottom: 12 }}>
          Lifecycle policies expire images automatically. The policy is JSON with a <code>rules</code> array; rules run
          in priority order.
        </p>
        <Textarea
          rows={14}
          className="json-textarea"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={LIFECYCLE_EXAMPLE}
          spellCheck={false}
        />
        {lastEvaluatedAt && (
          <div className="muted" style={{ marginTop: 8, fontSize: 12 }}>
            Last evaluated {formatIsoDate(lastEvaluatedAt)}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete lifecycle policy?"
        message={<>Remove the lifecycle policy from <strong>{repository.repositoryName}</strong>? Existing images are kept.</>}
        confirmLabel="Delete"
        loading={saving}
        onConfirm={() => void remove()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}

// ------------------------------------------------------------- permissions

function PermissionsTab({
  repository,
  policyText,
  onSaved,
}: {
  repository: EcrRepository;
  policyText: string;
  onSaved: (text: string) => void;
}) {
  const { toast } = useToast();
  const [draft, setDraft] = useState(policyText);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => setDraft(policyText), [policyText]);

  const save = async () => {
    setSaving(true);
    try {
      await ecrApi.setRepositoryPolicy(repository.repositoryName, draft);
      toast('success', 'Repository policy saved', repository.repositoryName);
      onSaved(draft.trim());
    } catch (err) {
      toast('error', 'Save failed', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await ecrApi.deleteRepositoryPolicy(repository.repositoryName);
      toast('success', 'Repository policy deleted', repository.repositoryName);
      setDeleteOpen(false);
      onSaved('');
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="prop-stack">
      <div className="card card-pad">
        <div className="card-title-row" style={{ marginBottom: 10 }}>
          <h3 className="card-title">Permissions</h3>
          {policyText && <Badge tone="success">Policy attached</Badge>}
          <span style={{ flex: 1 }} />
          <Button variant="secondary" size="sm" onClick={() => setDraft(POLICY_EXAMPLE)}>
            Use example
          </Button>
          {policyText && (
            <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={13} /> Delete
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={() => void save()} loading={saving} disabled={!draft.trim()}>
            Save
          </Button>
        </div>
        <p className="card-subtitle" style={{ marginBottom: 12 }}>
          A repository policy controls who can push and pull images. It is an IAM policy document scoped to this
          repository.
        </p>
        <Textarea
          rows={14}
          className="json-textarea"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={POLICY_EXAMPLE}
          spellCheck={false}
        />
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete repository policy?"
        message={<>Remove the policy from <strong>{repository.repositoryName}</strong>? Only the account owner can access the repository afterwards.</>}
        confirmLabel="Delete"
        loading={saving}
        onConfirm={() => void remove()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}

// --------------------------------------------------------------------- tags

function TagsTab({ repository, onReload }: { repository: EcrRepository; onReload: () => Promise<void> }) {
  const { toast } = useToast();
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  const addTag = async () => {
    if (!key.trim()) return;
    setBusy(true);
    try {
      await ecrApi.tagResource(repository.repositoryArn, { [key.trim()]: value });
      toast('success', 'Tag added', key.trim());
      setKey('');
      setValue('');
      await onReload();
    } catch (err) {
      toast('error', 'Failed to add tag', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const removeTag = async (tagKey: string) => {
    setBusy(true);
    try {
      await ecrApi.untagResource(repository.repositoryArn, [tagKey]);
      toast('success', 'Tag removed', tagKey);
      await onReload();
    } catch (err) {
      toast('error', 'Failed to remove tag', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const entries = Object.entries(repository.tags);

  return (
    <div className="prop-stack">
      <div className="card card-pad">
        <h3 className="card-title" style={{ marginBottom: 12 }}>Tags</h3>
        <p className="card-subtitle" style={{ marginBottom: 12 }}>
          Tags help you organize, search and identify repositories.
        </p>
        {entries.length === 0 ? (
          <div className="muted" style={{ fontSize: 13 }}>No tags yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Value</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {entries.map(([k, v]) => (
                  <tr key={k}>
                    <td className="mono">{k}</td>
                    <td>{v || <span className="muted">—</span>}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions">
                        <IconButton className="danger" title="Remove tag" disabled={busy} onClick={() => void removeTag(k)}>
                          <Trash2 size={15} />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card card-pad">
        <h3 className="card-title" style={{ marginBottom: 12 }}>Add tag</h3>
        <div className="form-grid">
          <Field label="Key">
            <TextInput value={key} onChange={(e) => setKey(e.target.value)} placeholder="environment" />
          </Field>
          <Field label="Value">
            <TextInput value={value} onChange={(e) => setValue(e.target.value)} placeholder="production" />
          </Field>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="primary" onClick={() => void addTag()} loading={busy} disabled={!key.trim()}>
            <Plus size={15} /> Add tag
          </Button>
        </div>
      </div>
    </div>
  );
}
