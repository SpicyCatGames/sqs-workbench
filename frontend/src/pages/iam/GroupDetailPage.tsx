import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, Pencil, Plus, RefreshCw, Trash2, UserPlus } from 'lucide-react';
import { iamApi, type IamGroupDetail } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { formatIsoDate, useReload } from '../../lib/useReload';
import { Button, EmptyState, ErrorState, IconButton, KeyValue, Modal, Select, Spinner, Tabs } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { AttachPolicyDialog, InlinePolicyDialog, ManagedBadge, PolicyDocViewer } from './IamUi';

const TABS = [
  { id: 'users', label: 'Users' },
  { id: 'permissions', label: 'Permissions' },
];

export function GroupDetailPage() {
  const { name = '' } = useParams();
  const groupName = decodeURIComponent(name);
  const navigate = useNavigate();
  const { toast } = useToast();
  const [group, setGroup] = useState<IamGroupDetail | null>(null);
  const [tab, setTab] = useState('users');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { loading, error, load } = useReload(async () => {
    setGroup(await iamApi.getGroup(groupName));
  }, [groupName]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await iamApi.deleteGroup(groupName);
      toast('success', 'Group deleted', groupName);
      navigate('/iam/groups');
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <div className="breadcrumbs" style={{ marginBottom: 6 }}>
        <button type="button" className="link-btn" onClick={() => navigate('/iam/groups')}>Groups</button>
        <span className="sep">/</span>
        <span>{groupName}</span>
      </div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{groupName}</h1>
          <p className="page-description mono" style={{ fontSize: 12 }}>{group?.arn ?? '…'}</p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="ghost" onClick={() => navigate('/iam/groups')}>
            <ArrowLeft size={15} /> Back
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={15} /> Delete
          </Button>
        </div>
      </div>

      {loading && !group && <Spinner label="Loading group…" />}
      {!loading && !group && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}
      {group && error && (
        <div className="inline-error" style={{ marginBottom: 14 }}>
          Refresh failed: {error}
          <span style={{ flex: 1 }} />
          <button type="button" className="link-btn" onClick={() => void load()}>Retry</button>
        </div>
      )}

      {group && (
        <>
          <div className="card detail-header-card">
            <div className="kv-grid" style={{ flex: 1 }}>
              <KeyValue label="Group ID">{group.groupId || '—'}</KeyValue>
              <KeyValue label="Path" mono>{group.path}</KeyValue>
              <KeyValue label="Created">{formatIsoDate(group.createDate)}</KeyValue>
              <KeyValue label="Users">{group.users.length}</KeyValue>
            </div>
          </div>

          <Tabs tabs={TABS} active={tab} onChange={setTab} />

          {tab === 'users' && <UsersTab groupName={groupName} group={group} onChanged={() => void load()} />}
          {tab === 'permissions' && <PermissionsTab groupName={groupName} group={group} onChanged={() => void load()} />}
        </>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete group?"
        message={<>Delete group <strong>{groupName}</strong>? Remove all users and policies from it first.</>}
        confirmLabel="Delete group"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}

// ------------------------------------------------------------------ users

function UsersTab({ groupName, group, onChanged }: { groupName: string; group: IamGroupDetail; onChanged: () => void }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [allUsers, setAllUsers] = useState<string[]>([]);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<string | null>(null);

  useReload(async () => {
    const res = await iamApi.listUsers();
    const member = new Set(group.users.map((u) => u.userName));
    setAllUsers(res.users.map((u) => u.userName).filter((u) => !member.has(u)));
  }, [groupName]);

  const handleAdd = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await iamApi.addUserToGroup(selected, groupName);
      toast('success', `Added ${selected} to ${groupName}`);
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
        <h2 className="card-title">Users in this group</h2>
        <span className="muted" style={{ fontSize: 12.5 }}>{group.users.length} user{group.users.length === 1 ? '' : 's'}</span>
      </div>
      <div className="filter-bar">
        <Select value={selected} onChange={(e) => setSelected(e.target.value)} style={{ maxWidth: 320 }}>
          <option value="">Select a user…</option>
          {allUsers.map((u) => <option key={u} value={u}>{u}</option>)}
        </Select>
        <Button variant="secondary" size="sm" disabled={!selected || busy} loading={busy} onClick={() => void handleAdd()}>
          <UserPlus size={13} /> Add user
        </Button>
      </div>
      {group.users.length === 0 ? (
        <EmptyState title="No users in this group" description="Add users to grant them this group's permissions." />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>User name</th><th>Created</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
            <tbody>
              {group.users.map((u) => (
                <tr key={u.userName}>
                  <td className="queue-name-cell" onClick={() => navigate(`/iam/users/${encodeURIComponent(u.userName)}`)}>
                    <div className="qname">{u.userName}</div>
                    <div className="qurl">{u.arn}</div>
                  </td>
                  <td>{formatIsoDate(u.createDate) || '—'}</td>
                  <td>
                    <div className="row-actions">
                      <IconButton className="danger" title="Remove from group" onClick={() => setRemoveTarget(u.userName)}>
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
        title="Remove user?"
        message={<>Remove <strong>{removeTarget}</strong> from group <strong>{groupName}</strong>?</>}
        confirmLabel="Remove"
        loading={busy}
        onConfirm={() => {
          if (!removeTarget) return;
          setBusy(true);
          iamApi.removeUserFromGroup(removeTarget, groupName)
            .then(() => { toast('success', 'User removed'); setRemoveTarget(null); onChanged(); })
            .catch((err: unknown) => toast('error', 'Remove failed', errorMessage(err)))
            .finally(() => setBusy(false));
        }}
        onClose={() => setRemoveTarget(null)}
      />
    </div>
  );
}

// ------------------------------------------------------------ permissions

function PermissionsTab({ groupName, group, onChanged }: { groupName: string; group: IamGroupDetail; onChanged: () => void }) {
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
      return (await iamApi.getGroupPolicy(groupName, policyName)).document;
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
          <span className="muted" style={{ fontSize: 12.5 }}>{group.attachedPolicies.length} attached</span>
          <span style={{ flex: 1 }} />
          <Button variant="secondary" size="sm" onClick={() => setAttachOpen(true)}>
            <Plus size={13} /> Attach policy
          </Button>
        </div>
        {group.attachedPolicies.length === 0 ? (
          <p className="muted">No managed policies attached to this group.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Policy name</th><th>Type</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
              <tbody>
                {group.attachedPolicies.map((p) => (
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
          <span className="muted" style={{ fontSize: 12.5 }}>{group.inlinePolicyNames.length} embedded</span>
          <span style={{ flex: 1 }} />
          <Button variant="secondary" size="sm" onClick={() => { setEditing(null); setInlineOpen(true); }}>
            <Plus size={13} /> Add inline policy
          </Button>
        </div>
        {group.inlinePolicyNames.length === 0 ? (
          <p className="muted">No inline policies embedded in this group.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Policy name</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
              <tbody>
                {group.inlinePolicyNames.map((n) => (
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
        title={`Attach policy to ${groupName}`}
        attachedArns={new Set(group.attachedPolicies.map((p) => p.arn))}
        onClose={() => setAttachOpen(false)}
        onAttach={async (arn) => { await iamApi.attachGroupPolicy(groupName, arn); onChanged(); }}
      />
      <InlinePolicyDialog
        open={inlineOpen}
        title={editing ? `Edit inline policy ${editing.name}` : `Add inline policy to ${groupName}`}
        initialName={editing?.name ?? ''}
        initialDoc={editing?.doc ?? '{\n  "Version": "2012-10-17",\n  "Statement": [\n    {\n      "Effect": "Allow",\n      "Action": ["s3:ListBucket"],\n      "Resource": "*"\n    }\n  ]\n}'}
        nameLocked={!!editing}
        onClose={() => { setInlineOpen(false); setEditing(null); }}
        onSave={async (n, doc) => { await iamApi.putGroupPolicy(groupName, n, doc); onChanged(); }}
      />
      <Modal open={!!viewing} title={`Inline policy ${viewing?.name}`} onClose={() => setViewing(null)} wide>
        <PolicyDocViewer document={viewing?.doc ?? ''} />
      </Modal>
      <ConfirmDialog
        open={!!detachTarget}
        danger={false}
        title="Detach policy?"
        message={<>Detach <strong className="mono" style={{ wordBreak: 'break-all' }}>{detachTarget}</strong> from this group?</>}
        confirmLabel="Detach"
        loading={busy}
        onConfirm={() => {
          if (!detachTarget) return;
          setBusy(true);
          iamApi.detachGroupPolicy(groupName, detachTarget)
            .then(() => { toast('success', 'Policy detached'); setDetachTarget(null); onChanged(); })
            .catch((err: unknown) => toast('error', 'Detach failed', errorMessage(err)))
            .finally(() => setBusy(false));
        }}
        onClose={() => setDetachTarget(null)}
      />
      <ConfirmDialog
        open={!!deleteInlineTarget}
        title="Delete inline policy?"
        message={<>Delete inline policy <strong>{deleteInlineTarget}</strong> from this group?</>}
        confirmLabel="Delete"
        loading={busy}
        onConfirm={() => {
          if (!deleteInlineTarget) return;
          setBusy(true);
          iamApi.deleteGroupPolicy(groupName, deleteInlineTarget)
            .then(() => { toast('success', 'Inline policy deleted'); setDeleteInlineTarget(null); onChanged(); })
            .catch((err: unknown) => toast('error', 'Delete failed', errorMessage(err)))
            .finally(() => setBusy(false));
        }}
        onClose={() => setDeleteInlineTarget(null)}
      />
    </>
  );
}
