import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowDownToLine, ArrowUpFromLine, Plus, RefreshCw, Shield, Trash2 } from 'lucide-react';
import { ec2Api, type Ec2SecurityGroup, type RulePermission } from '../../lib/ec2Api';
import { errorMessage, useToast } from '../../lib/context';
import { useReload } from '../../lib/useReload';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  KeyValue,
  Modal,
  Select,
  SkeletonRows,
  TextInput,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { COMMON_RULES, portsLabel, protocolLabel, ruleDescription, ruleSources } from './Ec2Ui';

type Direction = 'ingress' | 'egress';

export function SecurityGroupDetailPage() {
  const { id } = useParams<{ id: string }>();
  const groupId = id ?? '';
  const navigate = useNavigate();
  const { toast } = useToast();

  const [group, setGroup] = useState<Ec2SecurityGroup | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [ruleDir, setRuleDir] = useState<Direction | null>(null);
  const [preset, setPreset] = useState('ssh');
  const [protocol, setProtocol] = useState('tcp');
  const [fromPort, setFromPort] = useState('22');
  const [toPort, setToPort] = useState('22');
  const [cidr, setCidr] = useState('0.0.0.0/0');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [removeTarget, setRemoveTarget] = useState<{ rule: RulePermission; dir: Direction } | null>(null);

  const { loading, error, load } = useReload(async () => {
    setGroup(await ec2Api.getSecurityGroup(groupId));
  }, [groupId]);

  const openAddRule = (dir: Direction) => {
    setRuleDir(dir);
    setFormError('');
    setPreset('ssh');
    setProtocol('tcp');
    setFromPort('22');
    setToPort('22');
    setCidr('0.0.0.0/0');
    setDescription('');
  };

  const applyPreset = (value: string) => {
    setPreset(value);
    if (value === 'custom-tcp') {
      setProtocol('tcp');
      setFromPort('');
      setToPort('');
      return;
    }
    if (value === 'custom-udp') {
      setProtocol('udp');
      setFromPort('');
      setToPort('');
      return;
    }
    const rule = COMMON_RULES.find((r) => r.label === value);
    if (rule) {
      setProtocol(rule.protocol);
      setFromPort(rule.from !== undefined ? String(rule.from) : '');
      setToPort(rule.to !== undefined ? String(rule.to) : '');
      setCidr(rule.cidr);
    }
  };

  const handleAddRule = async () => {
    if (!ruleDir) return;
    setBusy(true);
    setFormError('');
    try {
      const payload = {
        protocol,
        fromPort: fromPort === '' ? undefined : Number(fromPort),
        toPort: toPort === '' ? undefined : Number(toPort),
        cidr,
        description,
      };
      if (ruleDir === 'ingress') await ec2Api.addIngressRule(groupId, payload);
      else await ec2Api.addEgressRule(groupId, payload);
      toast('success', 'Rule added', `${ruleDir === 'ingress' ? 'Inbound' : 'Outbound'} rule added to ${group?.groupName ?? groupId}`);
      setRuleDir(null);
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveRule = async () => {
    if (!removeTarget) return;
    setBusy(true);
    try {
      if (removeTarget.dir === 'ingress') await ec2Api.removeIngressRule(groupId, removeTarget.rule);
      else await ec2Api.removeEgressRule(groupId, removeTarget.rule);
      toast('success', 'Rule removed');
      setRemoveTarget(null);
      await load();
    } catch (err) {
      toast('error', 'Failed to remove rule', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await ec2Api.deleteSecurityGroup(groupId);
      toast('success', 'Security group deleted', groupId);
      navigate('/ec2/security-groups');
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setBusy(false);
      setDeleteOpen(false);
    }
  };

  return (
    <div className="page">
      <div className="breadcrumbs">
        <Link to="/ec2">EC2</Link>
        <span className="sep">/</span>
        <Link to="/ec2/security-groups">Security groups</Link>
        <span className="sep">/</span>
        <span>{group?.groupName ?? groupId}</span>
      </div>

      <div className="detail-header-card">
        <div style={{ minWidth: 0 }}>
          <div className="detail-title-row">
            <h1 className="detail-name">{group?.groupName ?? groupId}</h1>
            {group && <Badge>{group.vpcId || 'no VPC'}</Badge>}
          </div>
          <div className="detail-meta">
            <span className="mono">{groupId}</span>
            {group && <span>{group.description}</span>}
          </div>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => openAddRule('ingress')} disabled={!group}>
            <ArrowDownToLine size={14} /> Add inbound rule
          </Button>
          <Button variant="secondary" onClick={() => openAddRule('egress')} disabled={!group}>
            <ArrowUpFromLine size={14} /> Add outbound rule
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)} disabled={!group}>
            <Trash2 size={14} /> Delete
          </Button>
        </div>
      </div>

      {loading && <div className="table-wrap"><SkeletonRows rows={6} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}

      {!loading && !error && group && (
        <div className="prop-stack">
          <div className="card card-pad">
            <h3 className="card-title" style={{ marginBottom: 14 }}>Details</h3>
            <dl className="kv-grid">
              <KeyValue label="Group name">{group.groupName}</KeyValue>
              <KeyValue label="Group ID" mono>{group.groupId}</KeyValue>
              <KeyValue label="VPC ID" mono>{group.vpcId || '—'}</KeyValue>
              <KeyValue label="Owner" mono>{group.ownerId || '—'}</KeyValue>
              <KeyValue label="Description" >{group.description || '—'}</KeyValue>
              <KeyValue label="Name tag">{group.tags.Name || '—'}</KeyValue>
            </dl>
          </div>

          <RulesCard
            title="Inbound rules"
            tone="success"
            rules={group.ingress}
            onAdd={() => openAddRule('ingress')}
            onRemove={(rule) => setRemoveTarget({ rule, dir: 'ingress' })}
          />
          <RulesCard
            title="Outbound rules"
            tone="warn"
            rules={group.egress}
            onAdd={() => openAddRule('egress')}
            onRemove={(rule) => setRemoveTarget({ rule, dir: 'egress' })}
          />
        </div>
      )}

      <Modal
        open={!!ruleDir}
        title={ruleDir === 'egress' ? 'Add outbound rule' : 'Add inbound rule'}
        subtitle={group ? group.groupName : undefined}
        onClose={() => setRuleDir(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRuleDir(null)} disabled={busy}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleAddRule()} loading={busy}>Add rule</Button>
          </>
        }
      >
        {formError && <div className="inline-error">{formError}</div>}
        <Field label="Type">
          <Select value={preset} onChange={(e) => applyPreset(e.target.value)}>
            {COMMON_RULES.map((r) => (
              <option key={r.label} value={r.label}>{r.label}</option>
            ))}
            <option value="custom-tcp">Custom TCP</option>
            <option value="custom-udp">Custom UDP</option>
          </Select>
        </Field>
        <div className="form-grid">
          <Field label="Protocol">
            <Select value={protocol} onChange={(e) => setProtocol(e.target.value)}>
              <option value="tcp">TCP</option>
              <option value="udp">UDP</option>
              <option value="icmp">ICMP</option>
              <option value="-1">All traffic</option>
            </Select>
          </Field>
          <Field label="Port range" hint="From and to. Leave blank for all ports.">
            <div style={{ display: 'flex', gap: 6 }}>
              <TextInput type="number" value={fromPort} onChange={(e) => setFromPort(e.target.value)} placeholder="From" disabled={protocol === '-1' || protocol === 'icmp'} />
              <TextInput type="number" value={toPort} onChange={(e) => setToPort(e.target.value)} placeholder="To" disabled={protocol === '-1' || protocol === 'icmp'} />
            </div>
          </Field>
        </div>
        <Field label={ruleDir === 'egress' ? 'Destination' : 'Source'} hint="IPv4 CIDR block, e.g. 0.0.0.0/0.">
          <TextInput value={cidr} onChange={(e) => setCidr(e.target.value)} placeholder="0.0.0.0/0" spellCheck={false} />
        </Field>
        <Field label="Description" hint="Optional note for this rule.">
          <TextInput value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Allow SSH from anywhere" />
        </Field>
      </Modal>

      <ConfirmDialog
        open={!!removeTarget}
        title="Remove rule?"
        message="This rule will be removed from the security group immediately."
        confirmLabel="Remove rule"
        loading={busy}
        onConfirm={() => void handleRemoveRule()}
        onClose={() => setRemoveTarget(null)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete security group?"
        message={<>Permanently delete <strong>{group?.groupName}</strong>? Instances and network interfaces still using it must be detached first.</>}
        confirmLabel="Delete"
        loading={busy}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}

function RulesCard({
  title,
  tone,
  rules,
  onAdd,
  onRemove,
}: {
  title: string;
  tone: 'success' | 'warn';
  rules: RulePermission[];
  onAdd: () => void;
  onRemove: (rule: RulePermission) => void;
}) {
  return (
    <div className="card card-pad">
      <div className="card-title-row" style={{ marginBottom: 12 }}>
        <h3 className="card-title"><Shield size={15} style={{ marginRight: 6 }} />{title}</h3>
        <span className="muted" style={{ fontSize: 12.5 }}>{rules.length} rule{rules.length === 1 ? '' : 's'}</span>
        <span style={{ flex: 1 }} />
        <Button variant="secondary" size="sm" onClick={onAdd}><Plus size={13} /> Add rule</Button>
      </div>

      {rules.length === 0 ? (
        <EmptyState title="No rules" description="Add a rule to allow traffic." />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Protocol</th>
                <th>Port range</th>
                <th>Source / Destination</th>
                <th>Description</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r, i) => (
                <tr key={`${r.protocol}-${i}`}>
                  <td><Badge tone={tone}>{protocolLabel(r.protocol)}</Badge></td>
                  <td>{portsLabel(r)}</td>
                  <td className="mono">{ruleSources(r).join(', ') || '—'}</td>
                  <td>{ruleDescription(r) || <span className="muted">—</span>}</td>
                  <td>
                    <div className="row-actions">
                      <IconButton className="danger" title="Remove rule" onClick={() => onRemove(r)}>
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
