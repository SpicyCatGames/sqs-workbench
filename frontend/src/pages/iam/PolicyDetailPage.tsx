import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { iamApi, policyNameFromArn, type IamPolicyDetail } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { formatIsoDate, useReload } from '../../lib/useReload';
import { Badge, Button, ErrorState, IconButton, KeyValue, Spinner, Tabs, Textarea, Field } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ManagedBadge, PolicyDocViewer, TagsCard } from './IamUi';

const TABS = [
  { id: 'permissions', label: 'Permissions' },
  { id: 'versions', label: 'Policy versions' },
  { id: 'attached', label: 'Attached entities' },
  { id: 'tags', label: 'Tags' },
];

export function PolicyDetailPage() {
  const { arn = '' } = useParams();
  const policyArn = decodeURIComponent(arn);
  const navigate = useNavigate();
  const { toast } = useToast();
  const [policy, setPolicy] = useState<IamPolicyDetail | null>(null);
  const [tab, setTab] = useState('permissions');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { loading, error, load } = useReload(async () => {
    setPolicy(await iamApi.getPolicyDetail(policyArn));
  }, [policyArn]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await iamApi.deletePolicy(policyArn);
      toast('success', 'Policy deleted', policy?.policyName);
      navigate('/iam/policies');
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <div className="breadcrumbs" style={{ marginBottom: 6 }}>
        <button type="button" className="link-btn" onClick={() => navigate('/iam/policies')}>Policies</button>
        <span className="sep">/</span>
        <span>{policyNameFromArn(policyArn)}</span>
      </div>
      <div className="page-header">
        <div>
          <div className="detail-title-row">
            <h1 className="page-title">{policy?.policyName ?? policyNameFromArn(policyArn)}</h1>
            {policy && <ManagedBadge isAwsManaged={policy.isAwsManaged} />}
          </div>
          <p className="page-description mono" style={{ fontSize: 12, wordBreak: 'break-all' }}>{policyArn}</p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="ghost" onClick={() => navigate('/iam/policies')}>
            <ArrowLeft size={15} /> Back
          </Button>
          {policy && !policy.isAwsManaged && (
            <Button variant="danger" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={15} /> Delete
            </Button>
          )}
        </div>
      </div>

      {loading && !policy && <Spinner label="Loading policy…" />}
      {!loading && !policy && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}
      {policy && error && (
        <div className="inline-error" style={{ marginBottom: 14 }}>
          Refresh failed: {error}
          <span style={{ flex: 1 }} />
          <button type="button" className="link-btn" onClick={() => void load()}>Retry</button>
        </div>
      )}

      {policy && (
        <>
          <div className="card detail-header-card">
            <div className="kv-grid" style={{ flex: 1 }}>
              <KeyValue label="Policy ID">{policy.policyId || '—'}</KeyValue>
              <KeyValue label="Path" mono>{policy.path}</KeyValue>
              <KeyValue label="Default version">{policy.defaultVersionId || '—'}</KeyValue>
              <KeyValue label="Created">{formatIsoDate(policy.createDate)}</KeyValue>
              <KeyValue label="Last updated">{formatIsoDate(policy.updateDate)}</KeyValue>
              <KeyValue label="Description">{policy.description || '—'}</KeyValue>
            </div>
          </div>

          <Tabs tabs={TABS} active={tab} onChange={setTab} />

          {tab === 'permissions' && (
            <div className="card card-pad">
              <h2 className="card-title" style={{ marginBottom: 4 }}>Default version ({policy.defaultVersionId})</h2>
              <p className="card-subtitle" style={{ marginBottom: 12 }}>This is the document that applies to all attached identities.</p>
              <PolicyDocViewer document={policy.defaultDocument} maxHeight={520} />
            </div>
          )}
          {tab === 'versions' && <VersionsTab policy={policy} onChanged={() => void load()} />}
          {tab === 'attached' && <AttachedTab policy={policy} onChanged={() => void load()} />}
          {tab === 'tags' && (
            <TagsCard
              noun="policy"
              tags={policy.tags}
              onAdd={async (k, v) => { await iamApi.tagPolicyResource(policyArn, { [k]: v }); await load(); }}
              onRemove={async (k) => { await iamApi.untagPolicyResource(policyArn, [k]); await load(); }}
            />
          )}
        </>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete policy?"
        message={<>Delete policy <strong>{policy?.policyName}</strong>? All non-default versions are deleted with it.</>}
        confirmLabel="Delete policy"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}

// ----------------------------------------------------------------- versions

const NEW_VERSION_DOC =
  '{\n  "Version": "2012-10-17",\n  "Statement": [\n    {\n      "Effect": "Allow",\n      "Action": ["s3:ListBucket"],\n      "Resource": "*"\n    }\n  ]\n}';

function VersionsTab({ policy, onChanged }: { policy: IamPolicyDetail; onChanged: () => void }) {
  const { toast } = useToast();
  const [newOpen, setNewOpen] = useState(false);
  const [doc, setDoc] = useState(NEW_VERSION_DOC);
  const [setAsDefault, setSetAsDefault] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [busyVersion, setBusyVersion] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const editable = !policy.isAwsManaged;

  const handleCreate = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await iamApi.createPolicyVersion(policy.arn, doc, setAsDefault);
      toast('success', `Version ${res.versionId} created`, setAsDefault ? 'Set as default.' : undefined);
      setNewOpen(false);
      setDoc(NEW_VERSION_DOC);
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (versionId: string) => {
    setBusyVersion(versionId);
    try {
      await iamApi.setDefaultPolicyVersion(policy.arn, versionId);
      toast('success', `${versionId} is now the default version`);
      onChanged();
    } catch (err) {
      toast('error', 'Set default failed', errorMessage(err));
    } finally {
      setBusyVersion(null);
    }
  };

  return (
    <div className="card card-pad">
      <div className="card-title-row" style={{ marginBottom: 12 }}>
        <h2 className="card-title">Policy versions</h2>
        <span className="muted" style={{ fontSize: 12.5 }}>{policy.versions.length} version{policy.versions.length === 1 ? '' : 's'}</span>
        <span style={{ flex: 1 }} />
        {editable && (
          <Button variant="secondary" size="sm" onClick={() => { setError(''); setNewOpen(true); }}>
            <Plus size={13} /> Create version
          </Button>
        )}
      </div>
      {!editable && (
        <p className="card-subtitle" style={{ marginBottom: 12 }}>AWS managed policies are versioned by AWS and cannot be edited here.</p>
      )}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Version</th>
              <th>Default</th>
              <th>Created</th>
              <th>Document</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {policy.versions.map((v) => (
              <tr key={v.versionId}>
                <td className="mono" style={{ fontWeight: 600 }}>{v.versionId}</td>
                <td>{v.isDefault ? <Badge tone="success">Default</Badge> : <span className="muted">—</span>}</td>
                <td>{formatIsoDate(v.createDate) || '—'}</td>
                <td style={{ maxWidth: 340 }}>
                  {v.document
                    ? <pre className="msg-body-preview" style={{ maxHeight: 120 }}>{v.document.slice(0, 300)}{v.document.length > 300 ? '…' : ''}</pre>
                    : <span className="muted">Unavailable</span>}
                </td>
                <td>
                  <div className="row-actions">
                    {!v.isDefault && editable && (
                      <Button variant="secondary" size="sm" loading={busyVersion === v.versionId} onClick={() => void handleSetDefault(v.versionId)}>
                        Set default
                      </Button>
                    )}
                    {!v.isDefault && editable && (
                      <IconButton className="danger" title="Delete version" onClick={() => setDeleteTarget(v.versionId)}>
                        <Trash2 size={15} />
                      </IconButton>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="inline-info" style={{ marginTop: 12 }}>
        <span>Updating a policy creates a new version. Only the default version applies to attached identities.</span>
      </div>

      {newOpen && (
        <div className="card card-pad" style={{ marginTop: 12, background: 'var(--surface-alt)' }}>
          <h3 className="card-title">New version</h3>
          {error && <div className="inline-error" style={{ marginTop: 8 }}>{error}</div>}
          <div style={{ marginTop: 8 }}>
            <Field label="Policy document (JSON)">
              <Textarea value={doc} onChange={(e) => setDoc(e.target.value)} rows={14} spellCheck={false} />
            </Field>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}>
              <input type="checkbox" className="row-check" checked={setAsDefault} onChange={(e) => setSetAsDefault(e.target.checked)} />
              Set as the default version
            </label>
            <div style={{ display: 'flex', gap: 10, marginTop: 12, justifyContent: 'flex-end' }}>
              <Button variant="ghost" onClick={() => setNewOpen(false)} disabled={saving}>Cancel</Button>
              <Button variant="primary" onClick={() => void handleCreate()} loading={saving}>Create version</Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete version?"
        message={<>Delete version <strong className="mono">{deleteTarget}</strong>? The default version cannot be deleted.</>}
        confirmLabel="Delete version"
        loading={busyVersion === deleteTarget}
        onConfirm={() => {
          if (!deleteTarget) return;
          setBusyVersion(deleteTarget);
          iamApi.deletePolicyVersion(policy.arn, deleteTarget)
            .then(() => { toast('success', 'Version deleted'); setDeleteTarget(null); onChanged(); })
            .catch((err: unknown) => toast('error', 'Delete failed', errorMessage(err)))
            .finally(() => setBusyVersion(null));
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// ----------------------------------------------------------------- attached

function AttachedTab({ policy, onChanged }: { policy: IamPolicyDetail; onChanged: () => void }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const detach = async (kind: 'user' | 'group' | 'role', name: string, arn: string) => {
    const key = `${kind}:${name}`;
    setBusy(key);
    try {
      if (kind === 'user') await iamApi.detachUserPolicy(name, arn);
      if (kind === 'group') await iamApi.detachGroupPolicy(name, arn);
      if (kind === 'role') await iamApi.detachRolePolicy(name, arn);
      toast('success', `Detached from ${kind} ${name}`);
      onChanged();
    } catch (err) {
      toast('error', 'Detach failed', errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const rows: { kind: 'user' | 'group' | 'role'; name: string; href: string }[] = [
    ...policy.attachedUsers.map((name) => ({ kind: 'user' as const, name, href: `/iam/users/${encodeURIComponent(name)}` })),
    ...policy.attachedGroups.map((name) => ({ kind: 'group' as const, name, href: `/iam/groups/${encodeURIComponent(name)}` })),
    ...policy.attachedRoles.map((name) => ({ kind: 'role' as const, name, href: `/iam/roles/${encodeURIComponent(name)}` })),
  ];

  if (rows.length === 0) {
    return (
      <div className="card card-pad">
        <h2 className="card-title">Attached entities</h2>
        <p className="card-subtitle">This policy is not attached to any user, group or role.</p>
      </div>
    );
  }

  return (
    <div className="card card-pad">
      <h2 className="card-title" style={{ marginBottom: 12 }}>Attached entities ({rows.length})</h2>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Name</th><th>Type</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.kind}:${r.name}`}>
                <td className="queue-name-cell">
                  <Link to={r.href} className="qname">{r.name}</Link>
                </td>
                <td><Badge tone="default">{r.kind}</Badge></td>
                <td>
                  <div className="row-actions">
                    <Button variant="secondary" size="sm" loading={busy === `${r.kind}:${r.name}`} onClick={() => void detach(r.kind, r.name, policy.arn)}>
                      Detach
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
