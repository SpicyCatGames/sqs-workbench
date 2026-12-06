import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, RefreshCw, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { iamApi, type IamRoleSummary } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { useReload, formatIsoDate } from '../../lib/useReload';
import { Button, EmptyState, ErrorState, IconButton, SkeletonRows, TextInput } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function RolesPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [roles, setRoles] = useState<IamRoleSummary[]>([]);
  const [filter, setFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<IamRoleSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const res = await iamApi.listRoles();
    setRoles(res.roles);
  });

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) => r.roleName.toLowerCase().includes(q) || r.arn.toLowerCase().includes(q) || r.description.toLowerCase().includes(q),
    );
  }, [roles, filter]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await iamApi.deleteRole(deleteTarget.roleName);
      toast('success', 'Role deleted', deleteTarget.roleName);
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
          <h1 className="page-title">Roles</h1>
          <p className="page-description">
            Roles delegate access to AWS services, applications and federated users without long-term credentials.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => navigate('/iam/roles/create')}>
            <Plus size={15} /> Create role
          </Button>
        </div>
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 320 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter roles by name, ARN or description…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {roles.length} role{roles.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading && <div className="table-wrap"><SkeletonRows rows={7} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}
      {!loading && !error && roles.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<ShieldCheck size={28} />}
            title="No roles yet"
            description="Create a role so AWS services or applications can assume temporary credentials."
            action={<Button variant="primary" onClick={() => navigate('/iam/roles/create')}><Plus size={15} /> Create role</Button>}
          />
        </div>
      )}
      {!loading && !error && roles.length > 0 && filtered.length === 0 && (
        <div className="card"><EmptyState title="No matching roles" description={`Nothing matches "${filter}".`} /></div>
      )}
      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Role name</th>
                <th>Description</th>
                <th>Created</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.roleName}>
                  <td className="queue-name-cell" onClick={() => navigate(`/iam/roles/${encodeURIComponent(r.roleName)}`)}>
                    <div className="qname">{r.roleName}</div>
                    <div className="qurl">{r.arn}</div>
                  </td>
                  <td style={{ maxWidth: 280 }}>{r.description || <span className="muted">—</span>}</td>
                  <td>{formatIsoDate(r.createDate) || '—'}</td>
                  <td>
                    <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                      <IconButton className="danger" title="Delete role" onClick={() => setDeleteTarget(r)}>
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
        title="Delete role?"
        message={
          <>
            Delete role <strong>{deleteTarget?.roleName}</strong>? All policies must be detached and inline policies
            removed first, and the role must not be attached to an instance profile.
          </>
        }
        confirmLabel="Delete role"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
