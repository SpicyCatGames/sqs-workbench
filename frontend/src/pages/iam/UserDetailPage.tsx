import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, Pencil, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { iamApi, type IamUserDetail } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { formatIsoDate, useReload } from '../../lib/useReload';
import { Badge, Button, EmptyState, ErrorState, IconButton, KeyValue, Modal, Field, Select, Spinner, Tabs, TextInput } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  AccessKeyDialog,
  AttachPolicyDialog,
  InlinePolicyDialog,
  ManagedBadge,
  PolicyDocViewer,
  StatusBadge,
  TagsCard,
} from './IamUi';

const TABS = [
  { id: 'permissions', label: 'Permissions' },
  { id: 'groups', label: 'Groups' },
  { id: 'credentials', label: 'Security credentials' },
  { id: 'tags', label: 'Tags' },
];

export function UserDetailPage() {
  const { name = '' } = useParams();
  const userName = decodeURIComponent(name);
  const navigate = useNavigate();
  const { toast } = useToast();
  const [user, setUser] = useState<IamUserDetail | null>(null);
  const [tab, setTab] = useState('permissions');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { loading, error, load } = useReload(async () => {
    setUser(await iamApi.getUser(userName));
  }, [userName]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await iamApi.deleteUser(userName);
      toast('success', 'User deleted', userName);
      navigate('/iam/users');
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <div className="breadcrumbs" style={{ marginBottom: 6 }}>
        <button type="button" className="link-btn" onClick={() => navigate('/iam/users')}>Users</button>
        <span className="sep">/</span>
        <span>{userName}</span>
      </div>
      <div className="page-header">
        <div>
          <div className="detail-title-row">
            <h1 className="page-title">{userName}</h1>
            {user && user.hasLoginProfile && <Badge tone="success">Console access</Badge>}
          </div>
          <p className="page-description mono" style={{ fontSize: 12 }}>{user?.arn ?? '…'}</p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="ghost" onClick={() => navigate('/iam/users')}>
            <ArrowLeft size={15} /> Back
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={15} /> Delete
          </Button>
        </div>
      </div>

      {loading && !user && <Spinner label="Loading user…" />}
      {!loading && !user && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}
      {user && error && (
        <div className="inline-error" style={{ marginBottom: 14 }}>
          Refresh failed: {error}
          <span style={{ flex: 1 }} />
          <button type="button" className="link-btn" onClick={() => void load()}>Retry</button>
        </div>
      )}

      {user && (
        <>
          <div className="card detail-header-card">
            <div className="kv-grid" style={{ flex: 1 }}>
              <KeyValue label="User ID">{user.userId || '—'}</KeyValue>
              <KeyValue label="Path" mono>{user.path}</KeyValue>
              <KeyValue label="Created">{formatIsoDate(user.createDate)}</KeyValue>
              <KeyValue label="Password last used">{user.passwordLastUsed ? formatIsoDate(user.passwordLastUsed) : 'Never'}</KeyValue>
            </div>
          </div>

          <Tabs tabs={TABS} active={tab} onChange={setTab} />

          {tab === 'permissions' && <PermissionsTab user={user} onChanged={() => void load()} />}
          {tab === 'groups' && <GroupsTab user={user} onChanged={() => void load()} />}
          {tab === 'credentials' && <CredentialsTab user={user} onChanged={() => void load()} />}
          {tab === 'tags' && (
            <TagsCard
              noun="user"
              tags={user.tags}
              onAdd={async (k, v) => { await iamApi.tagUserResource(userName, { [k]: v }); await load(); }}
              onRemove={async (k) => { await iamApi.untagUserResource(userName, [k]); await load(); }}
            />
          )}
        </>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete user?"
        message={<>Delete user <strong>{userName}</strong>? Remove all memberships, policies, keys and the login profile first.</>}
        confirmLabel="Delete user"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}

// ------------------------------------------------------------ permissions

function PermissionsTab({ user, onChanged }: { user: IamUserDetail; onChanged: () => void }) {
  const { toast } = useToast();
  const [attachOpen, setAttachOpen] = useState(false);
  const [inlineOpen, setInlineOpen] = useState(false);
  const [editing, setEditing] = useState<{ name: string; doc: string } | null>(null);
  const [viewing, setViewing] = useState<{ name: string; doc: string } | null>(null);
  const [detachTarget, setDetachTarget] = useState<string | null>(null);
  const [deleteInlineTarget, setDeleteInlineTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const openEditor = async (policyName: string) => {
    try {
      const res = await iamApi.getUserPolicy(user.userName, policyName);
      setEditing({ name: policyName, doc: res.document });
      setInlineOpen(true);
    } catch (err) {
      toast('error', 'Load policy failed', errorMessage(err));
    }
  };

  const openViewer = async (policyName: string) => {
    try {
      const res = await iamApi.getUserPolicy(user.userName, policyName);
      setViewing({ name: policyName, doc: res.document });
    } catch (err) {
      toast('error', 'Load policy failed', errorMessage(err));
    }
  };

  return (
    <>
      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="card-title-row" style={{ marginBottom: 12 }}>
          <h2 className="card-title">Managed policies</h2>
          <span className="muted" style={{ fontSize: 12.5 }}>{user.attachedPolicies.length} attached</span>
          <span style={{ flex: 1 }} />
          <Button variant="secondary" size="sm" onClick={() => setAttachOpen(true)}>
            <Plus size={13} /> Attach policy
          </Button>
        </div>
        {user.attachedPolicies.length === 0 ? (
          <p className="muted">No managed policies attached. Attach an AWS managed or customer managed policy.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Policy name</th><th>Type</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
              <tbody>
                {user.attachedPolicies.map((p) => (
                  <tr key={p.arn}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-faint)', wordBreak: 'break-all' }}>{p.arn}</div>
                    </td>
                    <td><ManagedBadge isAwsManaged={p.arn.includes(':iam::aws:policy')} /></td>
                    <td>
                      <div className="row-actions">
                        <IconButton title="Detach policy" onClick={() => setDetachTarget(p.arn)}>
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
        <div className="card-title-row" style={{ marginBottom: 12 }}>
          <h2 className="card-title">Inline policies</h2>
          <span className="muted" style={{ fontSize: 12.5 }}>{user.inlinePolicyNames.length} embedded</span>
          <span style={{ flex: 1 }} />
          <Button variant="secondary" size="sm" onClick={() => { setEditing(null); setInlineOpen(true); }}>
            <Plus size={13} /> Add inline policy
          </Button>
        </div>
        {user.inlinePolicyNames.length === 0 ? (
          <p className="muted">No inline policies. Inline policies are embedded directly in this user.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Policy name</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
              <tbody>
                {user.inlinePolicyNames.map((n) => (
                  <tr key={n}>
                    <td style={{ fontWeight: 600 }}>{n}</td>
                    <td>
                      <div className="row-actions">
                        <IconButton title="View document" onClick={() => void openViewer(n)}><Eye size={15} /></IconButton>
                        <IconButton title="Edit policy" onClick={() => void openEditor(n)}><Pencil size={15} /></IconButton>
                        <IconButton className="danger" title="Delete policy" onClick={() => setDeleteInlineTarget(n)}>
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

      <AttachPolicyDialog
        open={attachOpen}
        title={`Attach policy to ${user.userName}`}
        attachedArns={new Set(user.attachedPolicies.map((p) => p.arn))}
        onClose={() => setAttachOpen(false)}
        onAttach={async (arn) => { await iamApi.attachUserPolicy(user.userName, arn); onChanged(); }}
      />
      <InlinePolicyDialog
        open={inlineOpen}
        title={editing ? `Edit inline policy ${editing.name}` : `Add inline policy to ${user.userName}`}
        initialName={editing?.name ?? ''}
        initialDoc={editing?.doc ?? '{\n  "Version": "2012-10-17",\n  "Statement": [\n    {\n      "Effect": "Allow",\n      "Action": ["s3:ListBucket"],\n      "Resource": "*"\n    }\n  ]\n}'}
        nameLocked={!!editing}
        onClose={() => { setInlineOpen(false); setEditing(null); }}
        onSave={async (n, doc) => { await iamApi.putUserPolicy(user.userName, n, doc); onChanged(); }}
      />
      <Modal open={!!viewing} title={`Inline policy ${viewing?.name}`} onClose={() => setViewing(null)} wide>
        <PolicyDocViewer document={viewing?.doc ?? ''} />
      </Modal>
      <ConfirmDialog
        open={!!detachTarget}
        danger={false}
        title="Detach policy?"
        message={<>Detach <strong className="mono" style={{ wordBreak: 'break-all' }}>{detachTarget}</strong> from this user?</>}
        confirmLabel="Detach"
        loading={busy}
        onConfirm={() => {
          if (!detachTarget) return;
          setBusy(true);
          iamApi.detachUserPolicy(user.userName, detachTarget)
            .then(() => { toast('success', 'Policy detached'); setDetachTarget(null); onChanged(); })
            .catch((err: unknown) => toast('error', 'Detach failed', errorMessage(err)))
            .finally(() => setBusy(false));
        }}
        onClose={() => setDetachTarget(null)}
      />
      <ConfirmDialog
        open={!!deleteInlineTarget}
        title="Delete inline policy?"
        message={<>Delete inline policy <strong>{deleteInlineTarget}</strong> from this user?</>}
        confirmLabel="Delete"
        loading={busy}
        onConfirm={() => {
          if (!deleteInlineTarget) return;
          setBusy(true);
          iamApi.deleteUserPolicy(user.userName, deleteInlineTarget)
            .then(() => { toast('success', 'Inline policy deleted'); setDeleteInlineTarget(null); onChanged(); })
            .catch((err: unknown) => toast('error', 'Delete failed', errorMessage(err)))
            .finally(() => setBusy(false));
        }}
        onClose={() => setDeleteInlineTarget(null)}
      />
    </>
  );
}

// ----------------------------------------------------------------- groups

function GroupsTab({ user, onChanged }: { user: IamUserDetail; onChanged: () => void }) {
  const { toast } = useToast();
  const [allGroups, setAllGroups] = useState<string[]>([]);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<string | null>(null);

  useReload(async () => {
    const res = await iamApi.listGroups();
    setAllGroups(res.groups.map((g) => g.groupName).filter((g) => !user.groups.includes(g)));
  }, [user.userName]);

  const handleAdd = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await iamApi.addUserToGroup(user.userName, selected);
      toast('success', `Added to ${selected}`);
      setSelected('');
      onChanged();
    } catch (err) {
      toast('error', 'Add failed', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card card-pad">
      <div className="card-title-row" style={{ marginBottom: 12 }}>
        <h2 className="card-title">Group memberships</h2>
        <span className="muted" style={{ fontSize: 12.5 }}>{user.groups.length} group{user.groups.length === 1 ? '' : 's'}</span>
      </div>
      <div className="filter-bar">
        <Select value={selected} onChange={(e) => setSelected(e.target.value)} style={{ maxWidth: 320 }}>
          <option value="">Select a group…</option>
          {allGroups.map((g) => <option key={g} value={g}>{g}</option>)}
        </Select>
        <Button variant="secondary" size="sm" disabled={!selected || busy} loading={busy} onClick={() => void handleAdd()}>
          <Plus size={13} /> Add to group
        </Button>
      </div>
      {user.groups.length === 0 ? (
        <EmptyState icon={<ShieldCheck size={28} />} title="Not in any group" description="Group memberships grant this user the group's permissions." />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Group name</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
            <tbody>
              {user.groups.map((g) => (
                <tr key={g}>
                  <td style={{ fontWeight: 600 }}>{g}</td>
                  <td>
                    <div className="row-actions">
                      <IconButton className="danger" title="Remove from group" onClick={() => setRemoveTarget(g)}>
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
      <ConfirmDialog
        open={!!removeTarget}
        title="Remove from group?"
        message={<>Remove <strong>{user.userName}</strong> from group <strong>{removeTarget}</strong>?</>}
        confirmLabel="Remove"
        loading={busy}
        onConfirm={() => {
          if (!removeTarget) return;
          setBusy(true);
          iamApi.removeUserFromGroup(user.userName, removeTarget)
            .then(() => { toast('success', 'Removed from group'); setRemoveTarget(null); onChanged(); })
            .catch((err: unknown) => toast('error', 'Remove failed', errorMessage(err)))
            .finally(() => setBusy(false));
        }}
        onClose={() => setRemoveTarget(null)}
      />
    </div>
  );
}

// ------------------------------------------------------------ credentials

function CredentialsTab({ user, onChanged }: { user: IamUserDetail; onChanged: () => void }) {
  const { toast } = useToast();
  const [creating, setCreating] = useState(false);
  const [newKey, setNewKey] = useState<{ id: string; secret: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [deleteKeyTarget, setDeleteKeyTarget] = useState<string | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [resetRequired, setResetRequired] = useState(true);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  const handleCreateKey = async () => {
    setCreating(true);
    try {
      const res = await iamApi.createAccessKey(user.userName);
      setNewKey({ id: res.accessKeyId, secret: res.secretAccessKey });
      toast('success', 'Access key created', res.accessKeyId);
      onChanged();
    } catch (err) {
      toast('error', 'Create failed', errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleToggleKey = async (accessKeyId: string, active: boolean) => {
    setBusyKey(accessKeyId);
    try {
      await iamApi.updateAccessKey(user.userName, accessKeyId, active);
      toast('success', active ? 'Access key activated' : 'Access key deactivated');
      onChanged();
    } catch (err) {
      toast('error', 'Update failed', errorMessage(err));
    } finally {
      setBusyKey(null);
    }
  };

  const handleSavePassword = async () => {
    if (!password) {
      setPasswordError('A password is required.');
      return;
    }
    setPasswordSaving(true);
    setPasswordError('');
    try {
      await iamApi.setLoginProfile(user.userName, password, resetRequired);
      toast('success', user.hasLoginProfile ? 'Console password updated' : 'Console access enabled');
      setPassword('');
      setPasswordOpen(false);
      onChanged();
    } catch (err) {
      setPasswordError(errorMessage(err));
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleDeletePassword = async () => {
    try {
      await iamApi.deleteLoginProfile(user.userName);
      toast('success', 'Console access removed');
      onChanged();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    }
  };

  return (
    <>
      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="card-title-row" style={{ marginBottom: 4 }}>
          <h2 className="card-title">Console access</h2>
          <span style={{ flex: 1 }} />
          {user.hasLoginProfile ? <Badge tone="success">Enabled</Badge> : <Badge tone="default">Not enabled</Badge>}
        </div>
        <p className="card-subtitle">
          {user.hasLoginProfile
            ? `Password set${user.loginProfileCreated ? ` on ${formatIsoDate(user.loginProfileCreated)}` : ''}. Reset it to rotate the credentials.`
            : 'Enable a console password so this user can sign in to the AWS Management Console.'}
        </p>
        <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
          <Button variant="secondary" size="sm" onClick={() => { setPassword(''); setPasswordError(''); setPasswordOpen(true); }}>
            {user.hasLoginProfile ? 'Reset password' : 'Enable console access'}
          </Button>
          {user.hasLoginProfile && (
            <Button variant="ghost" size="sm" onClick={() => void handleDeletePassword()}>Remove console access</Button>
          )}
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="card-title-row" style={{ marginBottom: 12 }}>
          <h2 className="card-title">Access keys</h2>
          <span className="muted" style={{ fontSize: 12.5 }}>{user.accessKeys.length} of 2</span>
          <span style={{ flex: 1 }} />
          <Button variant="secondary" size="sm" disabled={user.accessKeys.length >= 2 || creating} loading={creating} onClick={() => void handleCreateKey()}>
            <Plus size={13} /> Create access key
          </Button>
        </div>
        {user.accessKeys.length === 0 ? (
          <p className="muted">No access keys. Create one for programmatic (CLI/SDK) access.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Access key ID</th><th>Status</th><th>Created</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
              <tbody>
                {user.accessKeys.map((k) => (
                  <tr key={k.accessKeyId}>
                    <td className="mono" style={{ fontWeight: 600 }}>{k.accessKeyId}</td>
                    <td><StatusBadge status={k.status} /></td>
                    <td>{formatIsoDate(k.createDate) || '—'}</td>
                    <td>
                      <div className="row-actions">
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={busyKey === k.accessKeyId}
                          onClick={() => void handleToggleKey(k.accessKeyId, k.status.toLowerCase() !== 'active')}
                        >
                          {k.status.toLowerCase() === 'active' ? 'Deactivate' : 'Activate'}
                        </Button>
                        <IconButton className="danger" title="Delete access key" onClick={() => setDeleteKeyTarget(k.accessKeyId)}>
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
        <h2 className="card-title">Multi-factor authentication (MFA)</h2>
        <p className="card-subtitle">{user.mfaDevices.length} device{user.mfaDevices.length === 1 ? '' : 's'} assigned</p>
        {user.mfaDevices.length === 0 ? (
          <p className="muted" style={{ marginTop: 8 }}>No MFA devices assigned to this user.</p>
        ) : (
          <div className="table-wrap" style={{ marginTop: 8 }}>
            <table className="data-table">
              <thead><tr><th>Serial number</th><th>Enabled</th></tr></thead>
              <tbody>
                {user.mfaDevices.map((d) => (
                  <tr key={d.serialNumber}>
                    <td className="mono">{d.serialNumber}</td>
                    <td>{formatIsoDate(d.enableDate) || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {newKey && (
        <AccessKeyDialog accessKeyId={newKey.id} secretAccessKey={newKey.secret} onClose={() => setNewKey(null)} />
      )}

      <Modal
        open={passwordOpen}
        title={user.hasLoginProfile ? 'Reset console password' : 'Enable console access'}
        subtitle={`Set a console password for ${user.userName}.`}
        onClose={() => setPasswordOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPasswordOpen(false)} disabled={passwordSaving}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleSavePassword()} loading={passwordSaving}>Save password</Button>
          </>
        }
      >
        {passwordError && <div className="inline-error">{passwordError}</div>}
        <Field label="Password" hint="Must satisfy the account password policy, if one is set.">
          <TextInput type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
        </Field>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}>
          <input type="checkbox" className="row-check" checked={resetRequired} onChange={(e) => setResetRequired(e.target.checked)} />
          Require password reset on next sign-in
        </label>
      </Modal>

      <ConfirmDialog
        open={!!deleteKeyTarget}
        title="Delete access key?"
        message={<>Delete access key <strong className="mono">{deleteKeyTarget}</strong>? Applications using it will lose access.</>}
        confirmLabel="Delete key"
        loading={busyKey === deleteKeyTarget}
        onConfirm={() => {
          if (!deleteKeyTarget) return;
          setBusyKey(deleteKeyTarget);
          iamApi.deleteAccessKey(user.userName, deleteKeyTarget)
            .then(() => { toast('success', 'Access key deleted'); setDeleteKeyTarget(null); onChanged(); })
            .catch((err: unknown) => toast('error', 'Delete failed', errorMessage(err)))
            .finally(() => setBusyKey(null));
        }}
        onClose={() => setDeleteKeyTarget(null)}
      />
    </>
  );
}
