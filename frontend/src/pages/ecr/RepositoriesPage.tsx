import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive, Package, Plus, RefreshCw, Search, ShieldCheck, Terminal, Trash2 } from 'lucide-react';
import { ecrApi, type EcrRepository } from '../../lib/ecrApi';
import { errorMessage, useToast } from '../../lib/context';
import { formatIsoDate, useReload } from '../../lib/useReload';
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Modal,
  Select,
  SkeletonRows,
  Stat,
  TextInput,
  Toggle,
} from '../../components/ui';
import { CopyButton } from '../sns/SnsUi';
import { PushCommandsModal, repositoryHost, ScanOnPushBadge, TagMutabilityBadge } from './EcrUi';

export function RepositoriesPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [repositories, setRepositories] = useState<EcrRepository[]>([]);
  const [filter, setFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [pushTarget, setPushTarget] = useState<EcrRepository | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EcrRepository | null>(null);
  const [forceDelete, setForceDelete] = useState(false);

  const [name, setName] = useState('');
  const [mutability, setMutability] = useState('MUTABLE');
  const [scanOnPush, setScanOnPush] = useState(false);
  const [encryption, setEncryption] = useState('AES256');
  const [kmsKey, setKmsKey] = useState('');

  const { loading, error, load } = useReload(async () => {
    const res = await ecrApi.listRepositories();
    setRepositories(res.repositories);
  });

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const sorted = [...repositories].sort((a, b) => a.repositoryName.localeCompare(b.repositoryName));
    if (!q) return sorted;
    return sorted.filter(
      (r) =>
        r.repositoryName.toLowerCase().includes(q) ||
        r.repositoryUri.toLowerCase().includes(q) ||
        r.repositoryArn.toLowerCase().includes(q) ||
        r.imageTagMutability.toLowerCase().includes(q) ||
        r.encryptionType.toLowerCase().includes(q) ||
        Object.keys(r.tags).some((k) => k.toLowerCase().includes(q)),
    );
  }, [repositories, filter]);

  const openCreate = () => {
    setName('');
    setMutability('MUTABLE');
    setScanOnPush(false);
    setEncryption('AES256');
    setKmsKey('');
    setFormError('');
    setCreateOpen(true);
  };

  const handleCreate = async () => {
    setSaving(true);
    setFormError('');
    try {
      const res = await ecrApi.createRepository({
        repositoryName: name,
        imageTagMutability: mutability,
        scanOnPush,
        encryptionType: encryption,
        kmsKey,
      });
      toast('success', 'Repository created', res.repositoryName);
      setCreateOpen(false);
      await load();
      navigate(`/ecr/repositories/${encodeURIComponent(res.repositoryName)}`);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await ecrApi.deleteRepository(deleteTarget.repositoryName, forceDelete);
      toast('success', 'Repository deleted', deleteTarget.repositoryName);
      setDeleteTarget(null);
      setForceDelete(false);
      await load();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const registryHosts = useMemo(
    () => Array.from(new Set(repositories.map((r) => repositoryHost(r.repositoryUri)).filter(Boolean))),
    [repositories],
  );

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Repositories</h1>
          <p className="page-description">
            Amazon ECR private repositories store, manage and scan your container images. Open a repository to browse
            its images, lifecycle policy, permissions and tags.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={openCreate}>
            <Plus size={15} /> Create repository
          </Button>
        </div>
      </div>

      <div className="stats-row">
        <Stat label="Repositories" value={repositories.length} icon={<Package size={17} />} />
        <Stat
          label="Scan on push"
          value={repositories.filter((r) => r.scanOnPush).length}
          icon={<ShieldCheck size={17} />}
        />
        <Stat
          label="Immutable tags"
          value={repositories.filter((r) => r.imageTagMutability === 'IMMUTABLE').length}
          icon={<Archive size={17} />}
        />
        <Stat
          label="Registry"
          value={<span className="mono" style={{ fontSize: 13 }}>{registryHosts[0] ?? '—'}</span>}
          icon={<Terminal size={17} />}
        />
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 360 }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }}
          />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter repositories by name, URI, ARN or tag…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {repositories.length} repositor{repositories.length === 1 ? 'y' : 'ies'}
        </span>
      </div>

      {loading && <div className="table-wrap"><SkeletonRows rows={6} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}

      {!loading && !error && repositories.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<Package size={28} />}
            title="No repositories"
            description="Create a private repository to push and pull container images."
            action={<Button variant="primary" onClick={openCreate}><Plus size={15} /> Create repository</Button>}
          />
        </div>
      )}

      {!loading && !error && repositories.length > 0 && filtered.length === 0 && (
        <div className="card">
          <EmptyState title="No matching repositories" description={`Nothing matches "${filter}".`} />
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Repository name</th>
                <th>URI</th>
                <th>Created at</th>
                <th>Tag immutability</th>
                <th>Scan on push</th>
                <th>Encryption</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((repo) => (
                <tr key={repo.repositoryArn || repo.repositoryName}>
                  <td
                    className="queue-name-cell"
                    onClick={() => navigate(`/ecr/repositories/${encodeURIComponent(repo.repositoryName)}`)}
                  >
                    <div className="qname">{repo.repositoryName}</div>
                    {Object.keys(repo.tags).length > 0 && (
                      <div className="qurl">
                        {Object.entries(repo.tags).slice(0, 3).map(([k, v]) => `${k}=${v}`).join(' · ')}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className="copy-field">
                      <span className="mono copy-field-value">{repo.repositoryUri || '—'}</span>
                      {repo.repositoryUri && <CopyButton text={repo.repositoryUri} size={12} />}
                    </span>
                  </td>
                  <td>{formatIsoDate(repo.createdAt)}</td>
                  <td><TagMutabilityBadge value={repo.imageTagMutability} /></td>
                  <td><ScanOnPushBadge enabled={repo.scanOnPush} /></td>
                  <td>
                    {repo.encryptionType === 'KMS' ? (
                      <span className="copy-field"><span className="mono copy-field-value">KMS</span></span>
                    ) : (
                      repo.encryptionType || 'AES256'
                    )}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions">
                      <IconButton title="View push commands" onClick={() => setPushTarget(repo)}>
                        <Terminal size={15} />
                      </IconButton>
                      <IconButton
                        className="danger"
                        title="Delete repository"
                        onClick={() => { setForceDelete(false); setDeleteTarget(repo); }}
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

      <div className="muted" style={{ marginTop: 14, fontSize: 12 }}>
        Tip: images pushed to a repository can be referenced in an <button type="button" className="link-btn" onClick={() => navigate('/ecs/task-definitions')}>ECS task definition</button>.
      </div>

      {/* ------------------------------------------------------ create modal */}
      <Modal
        open={createOpen}
        title="Create repository"
        subtitle="Private repositories are scoped to this account and region."
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => void handleCreate()}
              loading={saving}
              disabled={!name.trim() || (encryption === 'KMS' && !kmsKey.trim())}
            >
              Create
            </Button>
          </>
        }
      >
        {formError && <div className="inline-error">{formError}</div>}
        <Field
          label="Repository name"
          hint="Lowercase letters, numbers, hyphens, underscores, periods and slashes. Namespace with a slash, e.g. team/api."
        >
          <TextInput
            value={name}
            onChange={(e) => setName(e.target.value.trimStart())}
            placeholder="my-app"
            spellCheck={false}
          />
        </Field>
        <Field label="Tag immutability" hint="Immutable repositories reject pushes that overwrite an existing tag.">
          <Select value={mutability} onChange={(e) => setMutability(e.target.value)}>
            <option value="MUTABLE">Mutable</option>
            <option value="IMMUTABLE">Immutable</option>
          </Select>
        </Field>
        <Field label="Scan on push" hint="Start a vulnerability scan whenever an image is pushed.">
          <Toggle checked={scanOnPush} onChange={setScanOnPush} label="Scan images on push" />
        </Field>
        <Field label="Encryption">
          <Select value={encryption} onChange={(e) => setEncryption(e.target.value)}>
            <option value="AES256">AES-256 (default)</option>
            <option value="KMS">AWS KMS</option>
          </Select>
        </Field>
        {encryption === 'KMS' && (
          <Field label="KMS key ARN" hint="ARN of a customer managed key in this account and region.">
            <TextInput
              value={kmsKey}
              onChange={(e) => setKmsKey(e.target.value)}
              placeholder="arn:aws:kms:us-east-1:123456789012:key/..."
              spellCheck={false}
            />
          </Field>
        )}
      </Modal>

      {/* ------------------------------------------------------- delete modal */}
      <Modal
        open={!!deleteTarget}
        title="Delete repository?"
        onClose={() => { setDeleteTarget(null); setForceDelete(false); }}
        footer={
          <>
            <Button variant="ghost" onClick={() => { setDeleteTarget(null); setForceDelete(false); }} disabled={saving}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void handleDelete()} loading={saving}>
              Delete
            </Button>
          </>
        }
      >
        <p style={{ marginTop: 0, fontSize: 13 }}>
          Delete <strong>{deleteTarget?.repositoryName}</strong>? This cannot be undone.
        </p>
        <Toggle
          checked={forceDelete}
          onChange={setForceDelete}
          label="Force delete — also delete every image in the repository"
        />
      </Modal>

      <PushCommandsModal open={!!pushTarget} repository={pushTarget} onClose={() => setPushTarget(null)} />
    </div>
  );
}
