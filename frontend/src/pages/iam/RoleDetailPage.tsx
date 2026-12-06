import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { iamApi, validatePolicyJson, type IamRoleDetail } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { formatIsoDate, useReload } from '../../lib/useReload';
import { Button, EmptyState, ErrorState, Field, IconButton, KeyValue, Modal, NumberInput, Select, Spinner, Tabs, TextInput, Textarea } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { AttachPolicyDialog, InlinePolicyDialog, ManagedBadge, PolicyDocViewer, TagsCard } from './IamUi';

const TABS = [
  { id: 'permissions', label: 'Permissions' },
  { id: 'trust', label: 'Trust relationships' },
  { id: 'instances', label: 'Instance profiles' },
  { id: 'tags', label: 'Tags' },
];

export function RoleDetailPage() {
  const { name = '' } = useParams();
  const roleName = decodeURIComponent(name);
  const navigate = useNavigate();
  const { toast } = useToast();
  const [role, setRole] = useState<IamRoleDetail | null>(null);
  const [tab, setTab] = useState('permissions');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [maxSession, setMaxSession] = useState(3600);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const { loading, error, load } = useReload(async () => {
    const res = await iamApi.getRole(roleName);
    setRole(res);
    setDescription(res.description);
    setMaxSession(res.maxSessionDuration);
  }, [roleName]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await iamApi.deleteRole(roleName);
      toast('success', 'Role deleted', roleName);
      navigate('/iam/roles');
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleEdit = async () => {
    setEditSaving(true);
    setEditError('');
    try {
      await iamApi.updateRole(roleName, { description, maxSessionDuration: maxSession });
      toast('success', 'Role updated');
      setEditOpen(false);
      await load();
    } catch (err) {
      setEditError(errorMessage(err));
    } finally {
      setEditSaving(false);
    }
  };

  return (
    <div className="page">
      <div className="breadcrumbs" style={{ marginBottom: 6 }}>
        <button type="button" className="link-btn" onClick={() => navigate('/iam/roles')}>Roles</button>
        <span className="sep">/</span>
        <span>{roleName}</span>
      </div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{roleName}</h1>
          <p className="page-description mono" style={{ fontSize: 12 }}>{role?.arn ?? '…'}</p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="ghost" onClick={() => navigate('/iam/roles')}>
            <ArrowLeft size={15} /> Back
          </Button>
          <Button variant="secondary" onClick={() => setEditOpen(true)} disabled={!role}>
            <Pencil size={15} /> Edit
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={15} /> Delete
          </Button>
        </div>
      </div>

      {loading && !role && <Spinner label="Loading role…" />}
      {!loading && !role && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}
      {role && error && (
        <div className="inline-error" style={{ marginBottom: 14 }}>
          Refresh failed: {error}
          <span style={{ flex: 1 }} />
          <button type="button" className="link-btn" onClick={() => void load()}>Retry</button>
        </div>
      )}

      {role && (
        <>
          <div className="card detail-header-card">
            <div className="kv-grid" style={{ flex: 1 }}>
              <KeyValue label="Role ID">{role.roleId || '—'}</KeyValue>
              <KeyValue label="Path" mono>{role.path}</KeyValue>
              <KeyValue label="Created">{formatIsoDate(role.createDate)}</KeyValue>
              <KeyValue label="Max session">{role.maxSessionDuration}s</KeyValue>
              <KeyValue label="Description">{role.description || '—'}</KeyValue>
            </div>
          </div>

          <Tabs tabs={TABS} active={tab} onChange={setTab} />

          {tab === 'permissions' && <PermissionsTab roleName={roleName} role={role} onChanged={() => void load()} />}
          {tab === 'trust' && <TrustTab roleName={roleName} role={role} onChanged={() => void load()} />}
          {tab === 'instances' && <InstanceProfilesTab roleName={roleName} role={role} onChanged={() => void load()} />}
          {tab === 'tags' && (
            <TagsCard
              noun="role"
              tags={role.tags}
              onAdd={async (k, v) => { await iamApi.tagRoleResource(roleName, { [k]: v }); await load(); }}
              onRemove={async (k) => { await iamApi.untagRoleResource(roleName, [k]); await load(); }}
            />
          )}
        </>
      )}

      <Modal
        open={editOpen}
        title={`Edit ${roleName}`}
        onClose={() => setEditOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditOpen(false)} disabled={editSaving}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleEdit()} loading={editSaving}>Save changes</Button>
          </>
        }
      >
        {editError && <div className="inline-error">{editError}</div>}
        <Field label="Description">
          <TextInput value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this role for?" />
        </Field>
        <Field label="Maximum session duration (seconds)" hint="Between 3600 and 43200.">
          <NumberInput value={maxSession} min={3600} max={43200} step={3600} onChange={(e) => setMaxSession(Number(e.target.value))} />
        </Field>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete role?"
        message={<>Delete role <strong>{roleName}</strong>? Detach all policies and remove inline policies and instance profiles first.</>}
        confirmLabel="Delete role"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}

// ------------------------------------------------------------ permissions

function PermissionsTab({ roleName, role, onChanged }: { roleName: string; role: IamRoleDetail; onChanged: () => void }) {
  const { toast } = useToast();
  const [attachOpen, setAttachOpen] = useState(false);
  const [inlineOpen, setInlineOpen] = useState(false);
  const [editing, setEditing] = useState<{ name: string; doc: string } | null>(null);
  const [viewing, setViewing] = useState<{ name: string; doc: string } | null>(null);
  const [detachTarget, setDetachTarget] = useState<string | null>(null);
  const [deleteInlineTarget, setDeleteInlineTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadDoc = async (policyName: string) => {
    try {
      return (await iamApi.getRolePolicy(roleName, policyName)).document;
    } catch (err) {
      toast('error', 'Load policy failed', errorMessage(err));
      return null;
    }
  };

  return (
    <>
      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="card-title-row" style={{ marginBottom: 12 }}>
          <h2 className="card-title">Managed policies</h2>
          <span className="muted" style={{ fontSize: 12.5 }}>{role.attachedPolicies.length} attached</span>
          <span style={{ flex: 1 }} />
          <Button variant="secondary" size="sm" onClick={() => setAttachOpen(true)}>
            <Plus size={13} /> Attach policy
          </Button>
        </div>
        {role.attachedPolicies.length === 0 ? (
          <p className="muted">No managed policies attached. This role currently grants no permissions.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Policy name</th><th>Type</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
              <tbody>
                {role.attachedPolicies.map((p) => (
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
          <span className="muted" style={{ fontSize: 12.5 }}>{role.inlinePolicyNames.length} embedded</span>
          <span style={{ flex: 1 }} />
          <Button variant="secondary" size="sm" onClick={() => { setEditing(null); setInlineOpen(true); }}>
            <Plus size={13} /> Add inline policy
          </Button>
        </div>
        {role.inlinePolicyNames.length === 0 ? (
          <p className="muted">No inline policies embedded in this role.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Policy name</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
              <tbody>
                {role.inlinePolicyNames.map((n) => (
                  <tr key={n}>
                    <td style={{ fontWeight: 600 }}>{n}</td>
                    <td>
                      <div className="row-actions">
                        <IconButton title="View document" onClick={() => { void loadDoc(n).then((doc) => doc !== null && setViewing({ name: n, doc })); }}>
                          <Eye size={15} />
                        </IconButton>
                        <IconButton title="Edit policy" onClick={() => { void loadDoc(n).then((doc) => { if (doc !== null) { setEditing({ name: n, doc }); setInlineOpen(true); } }); }}>
                          <Pencil size={15} />
                        </IconButton>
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
        title={`Attach policy to ${roleName}`}
        attachedArns={new Set(role.attachedPolicies.map((p) => p.arn))}
        onClose={() => setAttachOpen(false)}
        onAttach={async (arn) => { await iamApi.attachRolePolicy(roleName, arn); onChanged(); }}
      />
      <InlinePolicyDialog
        open={inlineOpen}
        title={editing ? `Edit inline policy ${editing.name}` : `Add inline policy to ${roleName}`}
        initialName={editing?.name ?? ''}
        initialDoc={editing?.doc ?? '{\n  "Version": "2012-10-17",\n  "Statement": [\n    {\n      "Effect": "Allow",\n      "Action": ["s3:ListBucket"],\n      "Resource": "*"\n    }\n  ]\n}'}
        nameLocked={!!editing}
        onClose={() => { setInlineOpen(false); setEditing(null); }}
        onSave={async (n, doc) => { await iamApi.putRolePolicy(roleName, n, doc); onChanged(); }}
      />
      <Modal open={!!viewing} title={`Inline policy ${viewing?.name}`} onClose={() => setViewing(null)} wide>
        <PolicyDocViewer document={viewing?.doc ?? ''} />
      </Modal>
      <ConfirmDialog
        open={!!detachTarget}
        danger={false}
        title="Detach policy?"
        message={<>Detach <strong className="mono" style={{ wordBreak: 'break-all' }}>{detachTarget}</strong> from this role?</>}
        confirmLabel="Detach"
        loading={busy}
        onConfirm={() => {
          if (!detachTarget) return;
          setBusy(true);
          iamApi.detachRolePolicy(roleName, detachTarget)
            .then(() => { toast('success', 'Policy detached'); setDetachTarget(null); onChanged(); })
            .catch((err: unknown) => toast('error', 'Detach failed', errorMessage(err)))
            .finally(() => setBusy(false));
        }}
        onClose={() => setDetachTarget(null)}
      />
      <ConfirmDialog
        open={!!deleteInlineTarget}
        title="Delete inline policy?"
        message={<>Delete inline policy <strong>{deleteInlineTarget}</strong> from this role?</>}
        confirmLabel="Delete"
        loading={busy}
        onConfirm={() => {
          if (!deleteInlineTarget) return;
          setBusy(true);
          iamApi.deleteRolePolicy(roleName, deleteInlineTarget)
            .then(() => { toast('success', 'Inline policy deleted'); setDeleteInlineTarget(null); onChanged(); })
            .catch((err: unknown) => toast('error', 'Delete failed', errorMessage(err)))
            .finally(() => setBusy(false));
        }}
        onClose={() => setDeleteInlineTarget(null)}
      />
    </>
  );
}

// ------------------------------------------------------------------ trust

function TrustTab({ roleName, role, onChanged }: { roleName: string; role: IamRoleDetail; onChanged: () => void }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [doc, setDoc] = useState(role.assumeRolePolicyDocument);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const openEditor = () => {
    setDoc(role.assumeRolePolicyDocument);
    setError('');
    setEditing(true);
  };

  const handleSave = async () => {
    const validation = validatePolicyJson(doc);
    if (validation) {
      setError(validation);
      return;
    }
    setSaving(true);
    try {
      await iamApi.updateAssumeRolePolicy(roleName, doc);
      toast('success', 'Trust policy updated');
      setEditing(false);
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card card-pad">
      <div className="card-title-row" style={{ marginBottom: 4 }}>
        <h2 className="card-title">Trust relationships</h2>
        <span style={{ flex: 1 }} />
        <Button variant="secondary" size="sm" onClick={openEditor}>
          <Pencil size={13} /> Edit trust policy
        </Button>
      </div>
      <p className="card-subtitle" style={{ marginBottom: 12 }}>
        Who is allowed to assume this role. Trusted entities can call AssumeRole to obtain temporary credentials.
      </p>
      <PolicyDocViewer document={role.assumeRolePolicyDocument} />
      <Modal
        open={editing}
        title="Edit trust policy"
        subtitle="Only entities matching this policy can assume the role."
        onClose={() => setEditing(false)}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleSave()} loading={saving}>Save trust policy</Button>
          </>
        }
      >
        {error && <div className="inline-error">{error}</div>}
        <Field label="Trust policy (JSON)">
          <Textarea value={doc} onChange={(e) => setDoc(e.target.value)} rows={16} spellCheck={false} />
        </Field>
      </Modal>
    </div>
  );
}

// ------------------------------------------------------ instance profiles

function InstanceProfilesTab({ roleName, role, onChanged }: { roleName: string; role: IamRoleDetail; onChanged: () => void }) {
  const { toast } = useToast();
  const [profiles, setProfiles] = useState<string[]>([]);
  const [selected, setSelected] = useState('');
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  useReload(async () => {
    const res = await iamApi.listInstanceProfiles();
    setProfiles(res.profiles.map((p) => p.name));
    if (!selected) setNewName(`${roleName}-profile`);
  }, [roleName]);

  const handleCreateAndAttach = async () => {
    const profileName = newName.trim() || `${roleName}-profile`;
    setBusy(true);
    try {
      try {
        await iamApi.createInstanceProfile(profileName);
      } catch (err) {
        // The profile may already exist — attach to it anyway.
        if (!/EntityAlreadyExists/i.test(errorMessage(err))) throw err;
      }
      await iamApi.addRoleToInstanceProfile(profileName, roleName);
      toast('success', `Role added to instance profile ${profileName}`);
      setSelected('');
      onChanged();
    } catch (err) {
      toast('error', 'Add failed', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAddExisting = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await iamApi.addRoleToInstanceProfile(selected, roleName);
      toast('success', `Role added to instance profile ${selected}`);
      setSelected('');
      onChanged();
    } catch (err) {
      toast('error', 'Add failed', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (profileName: string) => {
    setBusy(true);
    try {
      await iamApi.removeRoleFromInstanceProfile(profileName, roleName);
      toast('success', `Role removed from ${profileName}`);
      onChanged();
    } catch (err) {
      toast('error', 'Remove failed', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const attachable = profiles.filter((p) => !role.instanceProfiles.includes(p));

  return (
    <div className="card card-pad">
      <h2 className="card-title">Instance profiles</h2>
      <p className="card-subtitle" style={{ marginBottom: 12 }}>
        Instance profiles pass this role to EC2 instances. Launch configurations and RunInstances reference the profile, not the role.
      </p>
      <div className="filter-bar">
        <TextInput value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="new-profile-name" spellCheck={false} style={{ maxWidth: 260 }} />
        <Button variant="secondary" size="sm" disabled={busy} loading={busy} onClick={() => void handleCreateAndAttach()}>
          <Plus size={13} /> Create profile &amp; attach
        </Button>
      </div>
      {attachable.length > 0 && (
        <div className="filter-bar">
          <Select value={selected} onChange={(e) => setSelected(e.target.value)} style={{ maxWidth: 260 }}>
            <option value="">Select an existing profile…</option>
            {attachable.map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
          <Button variant="secondary" size="sm" disabled={!selected || busy} onClick={() => void handleAddExisting()}>
            Attach to existing profile
          </Button>
        </div>
      )}
      {role.instanceProfiles.length === 0 ? (
        <EmptyState title="Not attached to any instance profile" description="Attach this role to an instance profile so EC2 instances can assume it." />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Instance profile</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
            <tbody>
              {role.instanceProfiles.map((p) => (
                <tr key={p}>
                  <td style={{ fontWeight: 600 }}>{p}</td>
                  <td>
                    <div className="row-actions">
                      <IconButton className="danger" title="Remove from profile" onClick={() => void handleRemove(p)}>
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
  );
}
