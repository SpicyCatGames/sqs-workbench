import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, RefreshCw, Search, Shield, Trash2 } from 'lucide-react';
import { ec2Api, type Ec2SecurityGroup, type Ec2Vpc } from '../../lib/ec2Api';
import { errorMessage, useToast } from '../../lib/context';
import { useReload } from '../../lib/useReload';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Modal,
  SkeletonRows,
  Textarea,
  TextInput,
  Select,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function SecurityGroupsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [groups, setGroups] = useState<Ec2SecurityGroup[]>([]);
  const [vpcs, setVpcs] = useState<Ec2Vpc[]>([]);
  const [filter, setFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Ec2SecurityGroup | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [vpcId, setVpcId] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const { loading, error, load } = useReload(async () => {
    const [sgRes, vpcRes] = await Promise.all([ec2Api.listSecurityGroups(), ec2Api.listVpcs()]);
    setGroups(sgRes.securityGroups);
    setVpcs(vpcRes.vpcs);
    setVpcId((prev) => prev || (vpcRes.vpcs.find((v) => v.isDefault) ?? vpcRes.vpcs[0])?.vpcId || '');
  });

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.groupName.toLowerCase().includes(q) ||
        g.groupId.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.vpcId.toLowerCase().includes(q),
    );
  }, [groups, filter]);

  const handleCreate = async () => {
    setSaving(true);
    setFormError('');
    try {
      const res = await ec2Api.createSecurityGroup({
        name,
        description,
        vpcId: vpcId || undefined,
      });
      toast('success', 'Security group created', res.groupId || name);
      setCreateOpen(false);
      setName('');
      setDescription('');
      await load();
      if (res.groupId) navigate(`/ec2/security-groups/${encodeURIComponent(res.groupId)}`);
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
      await ec2Api.deleteSecurityGroup(deleteTarget.groupId);
      toast('success', 'Security group deleted', deleteTarget.groupId);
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
          <h1 className="page-title">Security groups</h1>
          <p className="page-description">
            Virtual firewalls that control inbound and outbound traffic for your instances and network interfaces.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            Refresh
          </Button>
          <Button variant="primary" onClick={() => { setFormError(''); setCreateOpen(true); }}>
            <Plus size={15} />
            Create security group
          </Button>
        </div>
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 340 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by group name, ID, VPC or description…"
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
            icon={<Shield size={28} />}
            title="No security groups"
            description="Create a security group to control traffic to your instances."
            action={<Button variant="primary" onClick={() => setCreateOpen(true)}><Plus size={15} /> Create security group</Button>}
          />
        </div>
      )}

      {!loading && !error && groups.length > 0 && filtered.length === 0 && (
        <div className="card"><EmptyState title="No matching security groups" description={`Nothing matches "${filter}".`} /></div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Security group name</th>
                <th>Group ID</th>
                <th>VPC</th>
                <th>Description</th>
                <th className="num-cell">Inbound</th>
                <th className="num-cell">Outbound</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((g) => (
                <tr key={g.groupId}>
                  <td className="queue-name-cell" onClick={() => navigate(`/ec2/security-groups/${encodeURIComponent(g.groupId)}`)}>
                    <div className="qname">{g.groupName}</div>
                    <div className="qurl">{g.tags.Name && g.tags.Name !== g.groupName ? g.tags.Name : 'Security group'}</div>
                  </td>
                  <td className="mono">{g.groupId}</td>
                  <td className="mono">{g.vpcId || '—'}</td>
                  <td style={{ maxWidth: 260 }}>{g.description || <span className="muted">—</span>}</td>
                  <td className="num-cell"><Badge>{g.ingress.length}</Badge></td>
                  <td className="num-cell"><Badge>{g.egress.length}</Badge></td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions">
                      <IconButton className="danger" title="Delete security group" onClick={() => setDeleteTarget(g)}>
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

      <div className="muted" style={{ marginTop: 14, fontSize: 12 }}>
        Tip: click a security group to add or remove inbound and outbound rules.
      </div>

      <Modal
        open={createOpen}
        title="Create security group"
        subtitle="A security group controls the traffic allowed to reach your resources."
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleCreate()} loading={saving} disabled={!name.trim()}>Create security group</Button>
          </>
        }
      >
        {formError && <div className="inline-error">{formError}</div>}
        <Field label="Security group name" hint="Must be unique within the VPC.">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="web-sg" />
        </Field>
        <Field label="Description" hint="Required by AWS; defaults to the name.">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Allow HTTP and SSH access" />
        </Field>
        <Field label="VPC">
          <Select value={vpcId} onChange={(e) => setVpcId(e.target.value)}>
            {vpcs.length === 0 && <option value="">Default VPC</option>}
            {vpcs.map((v) => (
              <option key={v.vpcId} value={v.vpcId}>
                {v.vpcId} {v.isDefault ? '(default)' : ''} — {v.cidrBlock}
              </option>
            ))}
          </Select>
        </Field>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete security group?"
        message={<>Delete <strong>{deleteTarget?.groupName}</strong> ({deleteTarget?.groupId})? Resources still using this group must be removed first.</>}
        confirmLabel="Delete"
        loading={saving}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
