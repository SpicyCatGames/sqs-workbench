import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { iamApi, type IamPolicySummary, type PolicyScope } from '../../lib/iamApi';
import { errorMessage, useToast } from '../../lib/context';
import { useReload } from '../../lib/useReload';
import { Badge, Button, EmptyState, ErrorState, IconButton, Select, SkeletonRows, TextInput } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ManagedBadge } from './IamUi';

export function PoliciesPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [policies, setPolicies] = useState<IamPolicySummary[]>([]);
  const [filter, setFilter] = useState('');
  const [scope, setScope] = useState<PolicyScope>('Local');
  const [onlyAttached, setOnlyAttached] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<IamPolicySummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const res = await iamApi.listPolicies(scope, onlyAttached);
    setPolicies(res.policies);
  }, [scope, onlyAttached]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return policies;
    return policies.filter(
      (p) => p.policyName.toLowerCase().includes(q) || p.arn.toLowerCase().includes(q) || p.description.toLowerCase().includes(q),
    );
  }, [policies, filter]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await iamApi.deletePolicy(deleteTarget.arn);
      toast('success', 'Policy deleted', deleteTarget.policyName);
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
          <h1 className="page-title">Policies</h1>
          <p className="page-description">
            Policies define permissions in JSON. Customer managed policies live in this account; AWS managed policies are maintained by AWS.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => navigate('/iam/policies/create')}>
            <Plus size={15} /> Create policy
          </Button>
        </div>
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 320 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter policies by name, ARN or description…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <Select value={scope} onChange={(e) => setScope(e.target.value as PolicyScope)} style={{ maxWidth: 200 }}>
          <option value="Local">Customer managed</option>
          <option value="AWS">AWS managed</option>
          <option value="All">All policies</option>
        </Select>
        <label style={{ display: 'flex', gap: 7, alignItems: 'center', fontSize: 13, alignSelf: 'center' }}>
          <input type="checkbox" className="row-check" checked={onlyAttached} onChange={(e) => setOnlyAttached(e.target.checked)} />
          Attached only
        </label>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} polic{filtered.length === 1 ? 'y' : 'ies'}
        </span>
      </div>

      {loading && <div className="table-wrap"><SkeletonRows rows={8} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}
      {!loading && !error && policies.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<FileText size={28} />}
            title="No policies found"
            description={scope === 'Local' && !onlyAttached
              ? 'Create a customer managed policy to reuse permissions across users, groups and roles.'
              : 'No policies match this filter.'}
            action={scope === 'Local' && !onlyAttached
              ? <Button variant="primary" onClick={() => navigate('/iam/policies/create')}><Plus size={15} /> Create policy</Button>
              : undefined}
          />
        </div>
      )}
      {!loading && !error && policies.length > 0 && filtered.length === 0 && (
        <div className="card"><EmptyState title="No matching policies" description={`Nothing matches "${filter}".`} /></div>
      )}
      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Policy name</th>
                <th>Type</th>
                <th>Attached entities</th>
                <th>Description</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.arn}>
                  <td className="queue-name-cell" onClick={() => navigate(`/iam/policies/${encodeURIComponent(p.arn)}`)}>
                    <div className="qname">{p.policyName}</div>
                    <div className="qurl">{p.arn}</div>
                  </td>
                  <td><ManagedBadge isAwsManaged={p.isAwsManaged} /></td>
                  <td>
                    {p.attachmentCount > 0
                      ? <Badge tone="default">{p.attachmentCount} attached</Badge>
                      : <span className="muted">—</span>}
                  </td>
                  <td style={{ maxWidth: 280 }}>{p.description || <span className="muted">—</span>}</td>
                  <td>
                    <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                      {!p.isAwsManaged && (
                        <IconButton className="danger" title="Delete policy" onClick={() => setDeleteTarget(p)}>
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
      )}

      <div className="muted" style={{ marginTop: 14, fontSize: 12 }}>
        Tip: click a policy to inspect its JSON document, manage versions, see where it is attached and edit tags.
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete policy?"
        message={
          <>
            Delete policy <strong>{deleteTarget?.policyName}</strong>? It must not be attached to any user, group or role,
            and all non-default versions are deleted with it.
          </>
        }
        confirmLabel="Delete policy"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
