import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, RefreshCw, Search, Trash2, UserCog } from 'lucide-react';
import { iamApi, type IamGroupSummary } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { useReload, formatIsoDate } from '../../lib/useReload';
import { Button, EmptyState, ErrorState, Field, IconButton, Modal, SkeletonRows, TextInput } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function GroupsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [groups, setGroups] = useState<IamGroupSummary[]>([]);
  const [filter, setFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPath, setNewPath] = useState('/');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<IamGroupSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const res = await iamApi.listGroups();
    setGroups(res.groups);
  });

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) => g.groupName.toLowerCase().includes(q) || g.arn.toLowerCase().includes(q));
  }, [groups, filter]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    setCreateError('');
    try {
      await iamApi.createGroup({ groupName: newName.trim(), path: newPath.trim() || '/' });
      toast('success', 'Group created', newName.trim());
      setNewName('');
      setCreateOpen(false);
      await load();
    } catch (err) {
      setCreateError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await iamApi.deleteGroup(deleteTarget.groupName);
      toast('success', 'Group deleted', deleteTarget.groupName);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">User groups</h1>
          <p className="page-description">
            Groups collect users so you can attach permissions once. Users gain the permissions of every group they belong to.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus size={15} /> Create group
          </Button>
        </div>
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 320 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter groups by name or ARN…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {groups.length} group{groups.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading && <div className="table-wrap"><SkeletonRows rows={6} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}
      {!loading && !error && groups.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<UserCog size={28} />}
            title="No groups yet"
            description="Create a group, attach policies to it, then add users."
            action={<Button variant="primary" onClick={() => setCreateOpen(true)}><Plus size={15} /> Create group</Button>}
          />
        </div>
      )}
      {!loading && !error && groups.length > 0 && filtered.length === 0 && (
        <div className="card"><EmptyState title="No matching groups" description={`Nothing matches "${filter}".`} /></div>
      )}
      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Group name</th>
                <th>Group ID</th>
                <th>Path</th>
                <th>Created</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((g) => (
                <tr key={g.groupName}>
                  <td className="queue-name-cell" onClick={() => navigate(`/iam/groups/${encodeURIComponent(g.groupName)}`)}>
                    <div className="qname">{g.groupName}</div>
                    <div className="qurl">{g.arn}</div>
                  </td>
                  <td className="mono" style={{ fontSize: 12 }}>{g.groupId || '—'}</td>
                  <td className="mono" style={{ fontSize: 12.5 }}>{g.path}</td>
                  <td>{formatIsoDate(g.createDate) || '—'}</td>
                  <td>
                    <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                      <IconButton className="danger" title="Delete group" onClick={() => setDeleteTarget(g)}>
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
        title="Create group"
        subtitle="Group names must be unique in the account."
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={creating}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleCreate()} disabled={!newName.trim()} loading={creating}>
              Create group
            </Button>
          </>
        }
      >
        {createError && <div className="inline-error">{createError}</div>}
        <Field label="Group name">
          <TextInput value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="developers" spellCheck={false} />
        </Field>
        <Field label="Path" hint="Organize groups, e.g. /division/engineering/">
          <TextInput value={newPath} onChange={(e) => setNewPath(e.target.value)} placeholder="/" spellCheck={false} />
        </Field>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete group?"
        message={
          <>
            Delete group <strong>{deleteTarget?.groupName}</strong>? All users and policies must be removed from it first.
          </>
        }
        confirmLabel="Delete group"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
