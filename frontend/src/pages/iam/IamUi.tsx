import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Copy, Download, KeyRound, Plus, Search, Trash2 } from 'lucide-react';
import { iamApi, validatePolicyJson, type IamPolicySummary } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { formatIsoDate, useReload } from '../../lib/useReload';
import { Badge, Button, Field, IconButton, Modal, Select, TextInput, Textarea } from '../../components/ui';

export { formatIsoDate as formatIamDate };

// ------------------------------------------------------- policy doc viewer

export function PolicyDocViewer({ document, maxHeight = 420 }: { document: string; maxHeight?: number }) {
  const [copied, setCopied] = useState(false);
  if (!document) return <span className="muted">No document available.</span>;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(document);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
        <Button variant="secondary" size="sm" onClick={() => void copy()}>
          <Copy size={13} /> {copied ? 'Copied' : 'Copy JSON'}
        </Button>
      </div>
      <pre className="msg-body-preview" style={{ maxHeight, textAlign: 'left' }}>
        {document}
      </pre>
    </div>
  );
}

// --------------------------------------------------------------- tag editor

export interface TagEntry {
  key: string;
  value: string;
}

export function tagsToEntries(tags: Record<string, string>): TagEntry[] {
  return Object.entries(tags).map(([key, value]) => ({ key, value }));
}

export function entriesToTags(entries: TagEntry[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of entries) {
    if (e.key.trim()) out[e.key.trim()] = e.value;
  }
  return out;
}

export function TagEditor({ entries, onChange }: { entries: TagEntry[]; onChange: (next: TagEntry[]) => void }) {
  const set = (idx: number, patch: Partial<TagEntry>) => {
    onChange(entries.map((e, i) => (i === idx ? { ...e, ...patch } : e)));
  };
  return (
    <div className="tag-editor">
      {entries.map((e, i) => (
        <div key={i} className="tag-row">
          <TextInput value={e.key} onChange={(ev) => set(i, { key: ev.target.value })} placeholder="Key" spellCheck={false} />
          <TextInput value={e.value} onChange={(ev) => set(i, { value: ev.target.value })} placeholder="Value (optional)" spellCheck={false} />
          <IconButton title="Remove tag" onClick={() => onChange(entries.filter((_, j) => j !== i))}>
            <Trash2 size={15} />
          </IconButton>
        </div>
      ))}
      <div>
        <Button variant="secondary" size="sm" onClick={() => onChange([...entries, { key: '', value: '' }])}>
          <Plus size={13} /> Add tag
        </Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------ attach policy dialog

export function AttachPolicyDialog({
  open,
  title,
  subtitle,
  attachedArns,
  onClose,
  onAttach,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  attachedArns: Set<string>;
  onClose: () => void;
  onAttach: (arn: string) => Promise<void>;
}) {
  const { toast } = useToast();
  const [policies, setPolicies] = useState<IamPolicySummary[]>([]);
  const [scope, setScope] = useState<'customer' | 'aws'>('customer');
  const [filter, setFilter] = useState('');
  const [attaching, setAttaching] = useState<string | null>(null);

  const { loading } = useReload(async () => {
    if (!open) return;
    const [local, aws] = await Promise.all([
      iamApi.listPolicies('Local', false),
      iamApi.listPolicies('AWS', false),
    ]);
    setPolicies([...local.policies, ...aws.policies]);
  }, [open ]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return policies.filter((p) => {
      if (scope === 'customer' && p.isAwsManaged) return false;
      if (scope === 'aws' && !p.isAwsManaged) return false;
      if (attachedArns.has(p.arn)) return false;
      if (!q) return true;
      return p.policyName.toLowerCase().includes(q) || p.arn.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    }).slice(0, 200);
  }, [policies, scope, filter, attachedArns]);

  const handleAttach = async (arn: string) => {
    setAttaching(arn);
    try {
      await onAttach(arn);
      toast('success', 'Policy attached');
      onClose();
    } catch (err) {
      toast('error', 'Attach failed', errorMessage(err));
    } finally {
      setAttaching(null);
    }
  };

  useEffect(() => {
    if (open) setFilter('');
  }, [open ]);

  return (
    <Modal open={open} title={title} subtitle={subtitle} onClose={onClose} wide>
      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 320 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search policies by name…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <Select value={scope} onChange={(e) => setScope(e.target.value as 'customer' | 'aws')} style={{ maxWidth: 220 }}>
          <option value="customer">Customer managed</option>
          <option value="aws">AWS managed</option>
        </Select>
      </div>
      {loading ? (
        <p className="muted">Loading policies…</p>
      ) : filtered.length === 0 ? (
        <p className="muted">
          {policies.length === 0
            ? 'No policies found.'
            : 'No matching unattached policies (first 200 shown). Refine the search or switch scope.'}
        </p>
      ) : (
        <div className="table-wrap" style={{ maxHeight: 380, overflowY: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Policy name</th>
                <th>Type</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.arn}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{p.policyName}</div>
                    <div className="qurl mono" style={{ fontSize: 11.5, color: 'var(--text-faint)', wordBreak: 'break-all' }}>{p.arn}</div>
                  </td>
                  <td>{p.isAwsManaged ? <Badge tone="fifo">AWS managed</Badge> : <Badge tone="success">Customer</Badge>}</td>
                  <td>
                    <div className="row-actions">
                      <Button variant="secondary" size="sm" loading={attaching === p.arn} onClick={() => void handleAttach(p.arn)}>
                        Attach
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {policies.length > 0 && <p className="muted" style={{ marginTop: 8, fontSize: 12 }}>Showing up to 200 matches — use search to narrow results.</p>}
    </Modal>
  );
}

// ------------------------------------------------------ inline policy dialog

export function InlinePolicyDialog({
  open,
  title,
  subtitle,
  initialName = '',
  initialDoc = '',
  nameLocked = false,
  confirmLabel = 'Save policy',
  onClose,
  onSave,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  initialName?: string;
  initialDoc?: string;
  nameLocked?: boolean;
  confirmLabel?: string;
  onClose: () => void;
  onSave: (name: string, document: string) => Promise<void>;
}) {
  const { toast } = useToast();
  const [name, setName] = useState(initialName);
  const [doc, setDoc] = useState(initialDoc);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName(initialName);
      setDoc(initialDoc);
      setError('');
    }
  }, [open, initialName, initialDoc]);

  const handleSave = async () => {
    const validation = validatePolicyJson(doc);
    if (!name.trim()) {
      setError('Policy name is required.');
      return;
    }
    if (validation) {
      setError(validation);
      return;
    }
    setSaving(true);
    try {
      await onSave(name.trim(), doc);
      toast('success', 'Inline policy saved');
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" onClick={() => void handleSave()} loading={saving}>{confirmLabel}</Button>
        </>
      }
    >
      {error && <div className="inline-error">{error}</div>}
      <Field label="Policy name">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} disabled={nameLocked} placeholder="my-inline-policy" spellCheck={false} />
      </Field>
      <Field label="Policy document (JSON)" hint="Must be a JSON object with a Statement element.">
        <Textarea value={doc} onChange={(e) => setDoc(e.target.value)} rows={16} spellCheck={false} />
      </Field>
    </Modal>
  );
}

// ------------------------------------------------- access key secret dialog

export function AccessKeyDialog({
  accessKeyId,
  secretAccessKey,
  onClose,
}: {
  accessKeyId: string;
  secretAccessKey: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState('');
  const copy = async (text: string, which: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      window.setTimeout(() => setCopied(''), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };
  const download = () => {
    const blob = new Blob([`AccessKeyId,SecretAccessKey\n${accessKeyId},${secretAccessKey}\n`], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'access-key.csv';
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Modal
      open
      title="Access key created"
      subtitle="This is the only time the secret access key is shown. Copy it now or download the .csv file."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={download}><Download size={14} /> Download .csv</Button>
          <Button variant="primary" onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className="inline-info"><KeyRound size={15} /> Store these credentials securely — the secret cannot be retrieved again.</div>
      <Field label="Access key ID">
        <div style={{ display: 'flex', gap: 8 }}>
          <TextInput value={accessKeyId} readOnly spellCheck={false} />
          <Button variant="secondary" size="sm" onClick={() => void copy(accessKeyId, 'id')}>
            <Copy size={13} /> {copied === 'id' ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </Field>
      <Field label="Secret access key">
        <div style={{ display: 'flex', gap: 8 }}>
          <TextInput value={secretAccessKey} readOnly spellCheck={false} type="password" />
          <Button variant="secondary" size="sm" onClick={() => void copy(secretAccessKey, 'secret')}>
            <Copy size={13} /> {copied === 'secret' ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </Field>
    </Modal>
  );
}

// --------------------------------------------------------------- misc bits

export function ManagedBadge({ isAwsManaged }: { isAwsManaged: boolean }) {
  return isAwsManaged ? <Badge tone="fifo">AWS managed</Badge> : <Badge tone="success">Customer managed</Badge>;
}

export function CardLink({ icon, title, description, onClick }: { icon: ReactNode; title: string; description: string; onClick: () => void }) {
  return (
    <button type="button" className="card card-pad" onClick={onClick} style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', width: '100%' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div className="stat-icon" style={{ flexShrink: 0 }}>{icon}</div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{title}</div>
          <div className="muted" style={{ marginTop: 4, fontSize: 13 }}>{description}</div>
        </div>
      </div>
    </button>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const active = status.toLowerCase() === 'active';
  return <Badge tone={active ? 'success' : 'warn'}>{status || '—'}</Badge>;
}

// ------------------------------------------------------------------ tags card

export function TagsCard({
  noun,
  tags,
  onAdd,
  onRemove,
}: {
  noun: string;
  tags: Record<string, string>;
  onAdd: (key: string, value: string) => Promise<void>;
  onRemove: (key: string) => Promise<void>;
}) {
  const { toast } = useToast();
  const [adding, setAdding] = useState(false);
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleAdd = async () => {
    if (!key.trim()) return;
    setSaving(true);
    setError('');
    try {
      await onAdd(key.trim(), value);
      toast('success', 'Tag added');
      setKey('');
      setValue('');
      setAdding(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (tagKey: string) => {
    setBusyKey(tagKey);
    try {
      await onRemove(tagKey);
    } catch (err) {
      toast('error', 'Remove tag failed', errorMessage(err));
    } finally {
      setBusyKey(null);
    }
  };

  const entries = Object.entries(tags);

  return (
    <div className="card card-pad">
      <div className="card-title-row" style={{ marginBottom: 12 }}>
        <h2 className="card-title">Tags</h2>
        <span className="muted" style={{ fontSize: 12.5 }}>{entries.length} tag{entries.length === 1 ? '' : 's'}</span>
        <span style={{ flex: 1 }} />
        <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
          <Plus size={13} /> Add tag
        </Button>
      </div>
      <p className="card-subtitle" style={{ marginBottom: 12 }}>Tags help you organize and identify this {noun}.</p>
      {error && <div className="inline-error">{error}</div>}
      {entries.length === 0 ? (
        <p className="muted">No tags yet.</p>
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
                  <td className="mono" style={{ fontWeight: 600 }}>{k}</td>
                  <td>{v || <span className="muted">—</span>}</td>
                  <td>
                    <div className="row-actions">
                      <IconButton className="danger" title="Remove tag" loading={busyKey === k} onClick={() => void handleRemove(k)}>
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
        open={adding}
        title="Add tag"
        subtitle={`Add a key-value tag to this ${noun}.`}
        onClose={() => setAdding(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdding(false)} disabled={saving}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleAdd()} disabled={!key.trim()} loading={saving}>Add tag</Button>
          </>
        }
      >
        <Field label="Key">
          <TextInput value={key} onChange={(e) => setKey(e.target.value)} placeholder="Project" spellCheck={false} />
        </Field>
        <Field label="Value (optional)">
          <TextInput value={value} onChange={(e) => setValue(e.target.value)} placeholder="webbench" spellCheck={false} />
        </Field>
      </Modal>
    </div>
  );
}
