import { useMemo, useState } from 'react';
import { Download, KeyRound, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { ec2Api, type Ec2KeyPair } from '../../lib/ec2Api';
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
  TextInput,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { CopyButton } from '../sns/SnsUi';

function downloadKeyMaterial(fileName: string, material: string) {
  const blob = new Blob([material], { type: 'application/x-pem-file' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function KeyPairsPage() {
  const { toast } = useToast();
  const [keyPairs, setKeyPairs] = useState<Ec2KeyPair[]>([]);
  const [filter, setFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [keyType, setKeyType] = useState('rsa');
  const [keyFormat, setKeyFormat] = useState('pem');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [created, setCreated] = useState<{ keyName: string; keyMaterial: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Ec2KeyPair | null>(null);

  const { loading, error, load } = useReload(async () => {
    const res = await ec2Api.listKeyPairs();
    setKeyPairs(res.keyPairs);
  });

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return keyPairs;
    return keyPairs.filter(
      (k) =>
        k.keyName.toLowerCase().includes(q) ||
        k.keyPairId.toLowerCase().includes(q) ||
        k.keyType.toLowerCase().includes(q) ||
        k.fingerprint.toLowerCase().includes(q),
    );
  }, [keyPairs, filter]);

  const handleCreate = async () => {
    setSaving(true);
    setFormError('');
    try {
      const res = await ec2Api.createKeyPair({ name, keyType, keyFormat });
      setCreated(res);
      setCreateOpen(false);
      setName('');
      await load();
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
      await ec2Api.deleteKeyPair(deleteTarget.keyName);
      toast('success', 'Key pair deleted', deleteTarget.keyName);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Key pairs</h1>
          <p className="page-description">
            RSA or ED25519 key pairs used to prove your identity when connecting to EC2 instances. Private keys are downloaded only once, at creation.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => { setFormError(''); setCreateOpen(true); }}>
            <Plus size={15} /> Create key pair
          </Button>
        </div>
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 340 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by name, ID, type or fingerprint…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {keyPairs.length} key pair{keyPairs.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading && <div className="table-wrap"><SkeletonRows rows={5} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}

      {!loading && !error && keyPairs.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<KeyRound size={28} />}
            title="No key pairs"
            description="Create a key pair to connect to your instances over SSH."
            action={<Button variant="primary" onClick={() => setCreateOpen(true)}><Plus size={15} /> Create key pair</Button>}
          />
        </div>
      )}

      {!loading && !error && keyPairs.length > 0 && filtered.length === 0 && (
        <div className="card"><EmptyState title="No matching key pairs" description={`Nothing matches "${filter}".`} /></div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Key pair ID</th>
                <th>Type</th>
                <th>Fingerprint</th>
                <th>Created</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((k) => (
                <tr key={k.keyPairId || k.keyName}>
                  <td className="queue-name-cell">
                    <div className="qname">{k.keyName}</div>
                    <div className="qurl">{k.tags.Name ? `Name tag: ${k.tags.Name}` : 'Key pair'}</div>
                  </td>
                  <td className="mono">{k.keyPairId || '—'}</td>
                  <td>{k.keyType.toUpperCase()}</td>
                  <td className="mono" style={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {k.fingerprint || '—'}
                  </td>
                  <td>{formatIsoDate(k.createTime)}</td>
                  <td>
                    <div className="row-actions">
                      <IconButton className="danger" title="Delete key pair" onClick={() => setDeleteTarget(k)}>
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

      <Modal
        open={createOpen}
        title="Create key pair"
        subtitle="The private key is downloaded automatically and cannot be retrieved later."
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleCreate()} loading={saving} disabled={!name.trim()}>Create key pair</Button>
          </>
        }
      >
        {formError && <div className="inline-error">{formError}</div>}
        <Field label="Name" hint="A name for the key pair, unique in this region.">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="my-ec2-key" spellCheck={false} />
        </Field>
        <Field label="Key pair type">
          <Select value={keyType} onChange={(e) => setKeyType(e.target.value)}>
            <option value="rsa">RSA</option>
            <option value="ed25519">ED25519</option>
          </Select>
        </Field>
        <Field label="Private key file format" hint="PEM works with OpenSSH; PPK is for PuTTY.">
          <Select value={keyFormat} onChange={(e) => setKeyFormat(e.target.value)}>
            <option value="pem">.pem</option>
            <option value="ppk">.ppk</option>
          </Select>
        </Field>
      </Modal>

      <Modal
        open={!!created}
        title="Key pair created"
        subtitle={created ? `${created.keyName}.${keyFormat}` : undefined}
        onClose={() => setCreated(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreated(null)}>Close</Button>
            {created && (
              <Button variant="primary" onClick={() => downloadKeyMaterial(`${created.keyName}.${keyFormat}`, created.keyMaterial)}>
                <Download size={14} /> Download private key
              </Button>
            )}
          </>
        }
      >
        <div className="inline-info">Save this private key now — it is shown only once.</div>
        {created && (
          <Field label="Private key material">
            <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
              <textarea className="input textarea mono" readOnly rows={10} value={created.keyMaterial} />
              <CopyButton text={created.keyMaterial} size={15} />
            </div>
          </Field>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete key pair?"
        message={<>Delete <strong>{deleteTarget?.keyName}</strong>? You will no longer be able to connect to instances that use it.</>}
        confirmLabel="Delete"
        loading={saving}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
