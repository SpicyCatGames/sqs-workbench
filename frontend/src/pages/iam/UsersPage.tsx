import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, RefreshCw, Search, Trash2, Users } from 'lucide-react';
import { iamApi, type IamUserSummary } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { useReload, formatIsoDate } from '../../lib/useReload';
import { Button, EmptyState, ErrorState, IconButton, SkeletonRows, TextInput } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function UsersPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [users, setUsers] = useState<IamUserSummary[]>([]);
  const [filter, setFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<IamUserSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const res = await iamApi.listUsers();
    setUsers(res.users);
  });

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.userName.toLowerCase().includes(q) || u.arn.toLowerCase().includes(q) || u.userId.toLowerCase().includes(q),
    );
  }, [users, filter]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await iamApi.deleteUser(deleteTarget.userName);
      toast('success', 'User deleted', deleteTarget.userName);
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
          <h1 className="page-title">Users</h1>
          <p className="page-description">
            IAM users are identities with long-term credentials. Attach policies directly, through groups, and manage access keys.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => navigate('/iam/users/create')}>
            <Plus size={15} /> Create user
          </Button>
        </div>
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 320 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter users by name, ARN or ID…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {users.length} user{users.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading && <div className="table-wrap"><SkeletonRows rows={7} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}
      {!loading && !error && users.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<Users size={28} />}
            title="No users yet"
            description="Create your first IAM user to grant console or programmatic access."
            action={<Button variant="primary" onClick={() => navigate('/iam/users/create')}><Plus size={15} /> Create user</Button>}
          />
        </div>
      )}
      {!loading && !error && users.length > 0 && filtered.length === 0 && (
        <div className="card"><EmptyState title="No matching users" description={`Nothing matches "${filter}".`} /></div>
      )}
      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>User name</th>
                <th>User ID</th>
                <th>Path</th>
                <th>Created</th>
                <th>Password last used</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.userName}>
                  <td className="queue-name-cell" onClick={() => navigate(`/iam/users/${encodeURIComponent(u.userName)}`)}>
                    <div className="qname">{u.userName}</div>
                    <div className="qurl">{u.arn}</div>
                  </td>
                  <td className="mono" style={{ fontSize: 12 }}>{u.userId || '—'}</td>
                  <td className="mono" style={{ fontSize: 12.5 }}>{u.path}</td>
                  <td>{formatIsoDate(u.createDate) || '—'}</td>
                  <td>{u.passwordLastUsed ? formatIsoDate(u.passwordLastUsed) : <span className="muted">Never</span>}</td>
                  <td>
                    <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                      <IconButton className="danger" title="Delete user" onClick={() => setDeleteTarget(u)}>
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
        open={!!deleteTarget}
        title="Delete user?"
        message={
          <>
            Delete user <strong>{deleteTarget?.userName}</strong>? The user must have no group memberships, attached policies,
            inline policies, access keys or login profile before it can be deleted.
          </>
        }
        confirmLabel="Delete user"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
