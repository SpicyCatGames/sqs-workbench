import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  HardDrive,
  Link2,
  Network,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  Server,
  Shield,
  Square,
  Tags as TagsIcon,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  ec2Api,
  type Ec2InstanceDetail,
  type Ec2SecurityGroup,
  type Ec2Volume,
} from '../../lib/ec2Api';
import { errorMessage, useToast } from '../../lib/context';
import { formatIsoDate, useReload } from '../../lib/useReload';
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
  Stat,
  Tabs,
  TextInput,
  type TabDef,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { InstanceStateBadge, instanceLabel, portsLabel, protocolLabel, ruleSources } from './Ec2Ui';
import { CopyButton } from '../sns/SnsUi';

const TABS: TabDef[] = [
  { id: 'details', label: 'Details', icon: <Server size={14} /> },
  { id: 'security', label: 'Security', icon: <Shield size={14} /> },
  { id: 'networking', label: 'Networking', icon: <Network size={14} /> },
  { id: 'storage', label: 'Storage', icon: <HardDrive size={14} /> },
  { id: 'tags', label: 'Tags', icon: <TagsIcon size={14} /> },
];

export function InstanceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const instanceId = id ?? '';
  const navigate = useNavigate();
  const { toast } = useToast();

  const [instance, setInstance] = useState<Ec2InstanceDetail | null>(null);
  const [volumes, setVolumes] = useState<Ec2Volume[]>([]);
  const [allGroups, setAllGroups] = useState<Ec2SecurityGroup[]>([]);
  const [tab, setTab] = useState('details');
  const [busy, setBusy] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [terminateOpen, setTerminateOpen] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const [detail, volRes, sgRes] = await Promise.all([
      ec2Api.getInstance(instanceId),
      ec2Api.listVolumes(),
      ec2Api.listSecurityGroups(),
    ]);
    setInstance(detail);
    setVolumes(volRes.volumes);
    setAllGroups(sgRes.securityGroups);
  }, [instanceId]);

  const instanceVolumes = useMemo(
    () => volumes.filter((v) => v.instanceId === instanceId || instance?.blockDevices.some((b) => b.volumeId === v.volumeId)),
    [volumes, instanceId, instance],
  );

  const groups = useMemo(
    () => (instance?.securityGroups ?? []).map((g) => allGroups.find((x) => x.groupId === g.id)).filter((g): g is Ec2SecurityGroup => !!g),
    [instance, allGroups],
  );

  const runAction = async (verb: string, action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      toast('success', `Instance ${verb}`, instanceId);
      await load();
    } catch (err) {
      toast('error', `Failed: ${verb}`, errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleTerminate = async () => {
    setBusy(true);
    try {
      await ec2Api.terminateInstances([instanceId]);
      toast('success', 'Instance terminated', instanceId);
      navigate('/ec2');
    } catch (err) {
      toast('error', 'Terminate failed', errorMessage(err));
    } finally {
      setBusy(false);
      setTerminateOpen(false);
    }
  };

  return (
    <div className="page">
      <div className="breadcrumbs">
        <Link to="/ec2">EC2</Link>
        <span className="sep">/</span>
        <Link to="/ec2">Instances</Link>
        <span className="sep">/</span>
        <span>{instance ? instanceLabel(instance) : instanceId}</span>
      </div>

      <div className="detail-header-card">
        <div style={{ minWidth: 0 }}>
          <div className="detail-title-row">
            <h1 className="detail-name">{instance ? instanceLabel(instance) : instanceId}</h1>
            {instance && <InstanceStateBadge state={instance.state} />}
            {instance && instance.instanceType && <Badge tone="warn">{instance.instanceType}</Badge>}
            {instance && instance.availabilityZone && <Badge>{instance.availabilityZone}</Badge>}
          </div>
          <div className="detail-meta">
            <span className="mono">{instanceId}</span>
            {instance && (
              <span>
                {instance.platform || 'Linux/UNIX'} · launched {formatIsoDate(instance.launchTime)}
              </span>
            )}
          </div>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            Refresh
          </Button>
          {instance && instance.state === 'stopped' && (
            <Button variant="secondary" onClick={() => void runAction('started', () => ec2Api.startInstances([instanceId]))} disabled={busy}>
              <Play size={14} /> Start
            </Button>
          )}
          {instance && instance.state === 'running' && (
            <>
              <Button variant="secondary" onClick={() => void runAction('stopped', () => ec2Api.stopInstances([instanceId]))} disabled={busy}>
                <Square size={14} /> Stop
              </Button>
              <Button variant="secondary" onClick={() => void runAction('rebooted', () => ec2Api.rebootInstances([instanceId]))} disabled={busy}>
                <RotateCw size={14} /> Reboot
              </Button>
            </>
          )}
          <Button variant="primary" onClick={() => setConnectOpen(true)} disabled={!instance}>
            <Terminal size={14} /> Connect
          </Button>
          {instance && instance.state !== 'terminated' && (
            <Button variant="danger" onClick={() => setTerminateOpen(true)} disabled={busy}>
              <Trash2 size={14} /> Terminate
            </Button>
          )}
        </div>
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {loading && (
        <div className="table-wrap">
          <SkeletonRows rows={7} />
        </div>
      )}

      {!loading && error && (
        <div className="card">
          <ErrorState message={error} onRetry={() => void load()} />
        </div>
      )}

      {!loading && !error && instance && tab === 'details' && <DetailsTab instance={instance} />}
      {!loading && !error && instance && tab === 'security' && <SecurityTab groups={groups} />}
      {!loading && !error && instance && tab === 'networking' && <NetworkingTab instance={instance} />}
      {!loading && !error && instance && tab === 'storage' && (
        <StorageTab
          instanceId={instanceId}
          volumes={instanceVolumes}
          allVolumes={volumes}
          onChanged={() => void load()}
        />
      )}
      {!loading && !error && instance && tab === 'tags' && (
        <InstanceTagsTab instance={instance} onChanged={() => void load()} />
      )}

      <Modal
        open={connectOpen}
        title="Connect to instance"
        subtitle={instance ? instanceLabel(instance) : undefined}
        onClose={() => setConnectOpen(false)}
      >
        {instance ? (
          <div className="prop-stack">
            <div className="inline-info">
              <Terminal size={16} />
              <span>This console shows connection details only; it does not open a terminal session.</span>
            </div>
            <dl className="kv-grid">
              <KeyValue label="Public IPv4" mono>{instance.publicIp || '—'}</KeyValue>
              <KeyValue label="Private IPv4" mono>{instance.privateIp || '—'}</KeyValue>
              <KeyValue label="Public DNS" mono>{instance.publicDns || '—'}</KeyValue>
              <KeyValue label="Private DNS" mono>{instance.privateDns || '—'}</KeyValue>
              <KeyValue label="Key pair" mono>{instance.keyName || '—'}</KeyValue>
              <KeyValue label="User" mono>{instance.platform.toLowerCase().includes('windows') ? 'Administrator' : 'ec2-user'}</KeyValue>
            </dl>
            <Field label="SSH command">
              <div style={{ display: 'flex', gap: 6 }}>
                <TextInput
                  readOnly
                  value={
                    instance.publicIp
                      ? `ssh -i "${instance.keyName || 'key.pem'}" ${instance.platform.toLowerCase().includes('windows') ? 'Administrator' : 'ec2-user'}@${instance.publicIp}`
                      : 'Instance has no public IP address.'
                  }
                  className="mono"
                />
                {instance.publicIp && (
                  <CopyButton
                    text={`ssh -i "${instance.keyName || 'key.pem'}" ${instance.platform.toLowerCase().includes('windows') ? 'Administrator' : 'ec2-user'}@${instance.publicIp}`}
                    size={15}
                  />
                )}
              </div>
            </Field>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={terminateOpen}
        title="Terminate instance?"
        message={
          <>
            Permanently terminate <strong>{instanceId}</strong>? Instance store volumes are deleted and the instance cannot be recovered.
          </>
        }
        confirmLabel="Terminate"
        loading={busy}
        onConfirm={() => void handleTerminate()}
        onClose={() => setTerminateOpen(false)}
      />
    </div>
  );
}

// -------------------------------------------------------------------- tabs

function DetailsTab({ instance }: { instance: Ec2InstanceDetail }) {
  return (
    <div className="prop-stack">
      <div className="stats-row">
        <Stat label="Instance state" value={<InstanceStateBadge state={instance.state} />} icon={<Activity size={17} />} />
        <Stat label="Instance type" value={instance.instanceType || '—'} icon={<Server size={17} />} />
        <Stat label="Availability zone" value={instance.availabilityZone || '—'} icon={<Network size={17} />} />
        <Stat label="Volumes" value={instance.blockDevices.length} icon={<HardDrive size={17} />} />
      </div>

      <div className="card card-pad">
        <h3 className="card-title" style={{ marginBottom: 14 }}>Instance details</h3>
        <dl className="kv-grid">
          <KeyValue label="Instance ID" mono>{instance.instanceId}</KeyValue>
          <KeyValue label="Name">{instance.name || '—'}</KeyValue>
          <KeyValue label="State">{<InstanceStateBadge state={instance.state} />}</KeyValue>
          <KeyValue label="Instance type" mono>{instance.instanceType}</KeyValue>
          <KeyValue label="AMI ID" mono>{instance.imageId}</KeyValue>
          <KeyValue label="Platform">{instance.platform || '—'}</KeyValue>
          <KeyValue label="Architecture">{instance.architecture || '—'}</KeyValue>
          <KeyValue label="Launch time">{formatIsoDate(instance.launchTime)}</KeyValue>
          <KeyValue label="State transition reason">{instance.stateTransitionReason || '—'}</KeyValue>
          <KeyValue label="State transition message">{instance.stateReason || '—'}</KeyValue>
          <KeyValue label="Tenancy">{instance.tenancy || '—'}</KeyValue>
          <KeyValue label="Virtualization">{instance.virtualizationType || '—'}</KeyValue>
          <KeyValue label="Hypervisor">{instance.hypervisor || '—'}</KeyValue>
          <KeyValue label="Root device">{instance.rootDeviceName || '—'}</KeyValue>
          <KeyValue label="Root device type">{instance.rootDeviceType || '—'}</KeyValue>
          <KeyValue label="EBS optimized">{instance.ebsOptimized ? 'Yes' : 'No'}</KeyValue>
          <KeyValue label="Monitoring">{instance.monitoring || '—'}</KeyValue>
          <KeyValue label="CPU options">{instance.cpuOptions || '—'}</KeyValue>
          <KeyValue label="Key pair" mono>{instance.keyName || '—'}</KeyValue>
          <KeyValue label="IAM instance profile" mono>{instance.iamInstanceProfile || '—'}</KeyValue>
        </dl>
      </div>

      <div className="card card-pad">
        <h3 className="card-title" style={{ marginBottom: 14 }}>User data</h3>
        {instance.userData ? (
          <pre className="json-preview" style={{ maxHeight: 240, overflow: 'auto' }}>{instance.userData}</pre>
        ) : (
          <div className="muted" style={{ fontSize: 13 }}>No user data was supplied when this instance was launched.</div>
        )}
      </div>
    </div>
  );
}

function SecurityTab({ groups }: { groups: Ec2SecurityGroup[] }) {
  if (groups.length === 0) {
    return (
      <div className="card">
        <EmptyState icon={<Shield size={28} />} title="No security groups" description="This instance is not attached to any security group." />
      </div>
    );
  }
  return (
    <div className="prop-stack">
      {groups.map((g) => (
        <div key={g.groupId} className="card card-pad">
          <div className="card-title-row" style={{ marginBottom: 10 }}>
            <h3 className="card-title">
              {g.groupName} <span className="muted mono" style={{ fontWeight: 400, fontSize: 12.5 }}>{g.groupId}</span>
            </h3>
            <span style={{ flex: 1 }} />
            <Link to={`/ec2/security-groups/${encodeURIComponent(g.groupId)}`} className="btn btn-secondary btn-sm">Manage rules</Link>
          </div>
          <p className="card-subtitle" style={{ marginBottom: 12 }}>{g.description}</p>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Direction</th>
                  <th>Protocol</th>
                  <th>Port range</th>
                  <th>Source / Destination</th>
                </tr>
              </thead>
              <tbody>
                {g.ingress.map((r, i) => (
                  <tr key={`in-${i}`}>
                    <td><Badge tone="success">Inbound</Badge></td>
                    <td>{protocolLabel(r.protocol)}</td>
                    <td>{portsLabel(r)}</td>
                    <td className="mono">{ruleSources(r).join(', ') || '—'}</td>
                  </tr>
                ))}
                {g.egress.map((r, i) => (
                  <tr key={`out-${i}`}>
                    <td><Badge tone="warn">Outbound</Badge></td>
                    <td>{protocolLabel(r.protocol)}</td>
                    <td>{portsLabel(r)}</td>
                    <td className="mono">{ruleSources(r).join(', ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

function NetworkingTab({ instance }: { instance: Ec2InstanceDetail }) {
  return (
    <div className="prop-stack">
      <div className="card card-pad">
        <h3 className="card-title" style={{ marginBottom: 14 }}>Networking</h3>
        <dl className="kv-grid">
          <KeyValue label="VPC ID" mono>{instance.vpcId || '—'}</KeyValue>
          <KeyValue label="Subnet ID" mono>{instance.subnetId || '—'}</KeyValue>
          <KeyValue label="Availability zone">{instance.availabilityZone || '—'}</KeyValue>
          <KeyValue label="Private IPv4" mono>{instance.privateIp || '—'}</KeyValue>
          <KeyValue label="Public IPv4" mono>{instance.publicIp || '—'}</KeyValue>
          <KeyValue label="Private DNS" mono>{instance.privateDns || '—'}</KeyValue>
          <KeyValue label="Public DNS" mono>{instance.publicDns || '—'}</KeyValue>
        </dl>
      </div>

      <div className="card card-pad">
        <h3 className="card-title" style={{ marginBottom: 14 }}>Security groups</h3>
        {instance.securityGroups.length === 0 ? (
          <div className="muted" style={{ fontSize: 13 }}>No security groups attached.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Group name</th>
                  <th>Group ID</th>
                </tr>
              </thead>
              <tbody>
                {instance.securityGroups.map((g) => (
                  <tr key={g.id}>
                    <td>{g.name || '—'}</td>
                    <td className="mono">{g.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function StorageTab({
  instanceId,
  volumes,
  allVolumes,
  onChanged,
}: {
  instanceId: string;
  volumes: Ec2Volume[];
  allVolumes: Ec2Volume[];
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [attachOpen, setAttachOpen] = useState(false);
  const [detachTarget, setDetachTarget] = useState<Ec2Volume | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Ec2Volume | null>(null);
  const [selectedVolume, setSelectedVolume] = useState('');
  const [device, setDevice] = useState('/dev/sdf');
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');

  const available = allVolumes.filter((v) => !v.instanceId && v.state === 'available' && v.availabilityZone);

  const handleAttach = async () => {
    if (!selectedVolume) return;
    setBusy(true);
    setModalError('');
    try {
      await ec2Api.attachVolume(selectedVolume, instanceId, device);
      toast('success', 'Volume attached', selectedVolume);
      setAttachOpen(false);
      setSelectedVolume('');
      onChanged();
    } catch (err) {
      setModalError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDetach = async () => {
    if (!detachTarget) return;
    setBusy(true);
    try {
      await ec2Api.detachVolume(detachTarget.volumeId);
      toast('success', 'Volume detached', detachTarget.volumeId);
      setDetachTarget(null);
      onChanged();
    } catch (err) {
      toast('error', 'Detach failed', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await ec2Api.deleteVolume(deleteTarget.volumeId);
      toast('success', 'Volume deleted', deleteTarget.volumeId);
      setDeleteTarget(null);
      onChanged();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="prop-stack">
      <div className="card card-pad">
        <div className="card-title-row" style={{ marginBottom: 12 }}>
          <h3 className="card-title">EBS volumes</h3>
          <span className="muted" style={{ fontSize: 12.5 }}>{volumes.length} volume{volumes.length === 1 ? '' : 's'}</span>
          <span style={{ flex: 1 }} />
          <Button variant="secondary" size="sm" onClick={() => { setModalError(''); setAttachOpen(true); }} disabled={available.length === 0}>
            <Link2 size={13} /> Attach volume
          </Button>
        </div>
        {volumes.length === 0 ? (
          <EmptyState icon={<HardDrive size={28} />} title="No volumes" description="Attach an available EBS volume to this instance." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Volume ID</th>
                  <th>Name</th>
                  <th>Size</th>
                  <th>Type</th>
                  <th>Device</th>
                  <th>State</th>
                  <th>Encrypted</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {volumes.map((v) => (
                  <tr key={v.volumeId}>
                    <td className="mono">{v.volumeId}</td>
                    <td>{v.tags.Name || <span className="muted">—</span>}</td>
                    <td>{v.size} GiB</td>
                    <td>{v.volumeType || '—'}</td>
                    <td className="mono">{v.device || '—'}</td>
                    <td><Badge tone={v.state === 'in-use' ? 'success' : undefined}>{v.state}</Badge></td>
                    <td>{v.encrypted ? 'Yes' : 'No'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions">
                        {v.instanceId && (
                          <IconButton title="Detach volume" disabled={busy} onClick={() => setDetachTarget(v)}>
                            <Link2 size={15} />
                          </IconButton>
                        )}
                        {!v.instanceId && (
                          <IconButton className="danger" title="Delete volume" disabled={busy} onClick={() => setDeleteTarget(v)}>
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
        <div className="muted" style={{ marginTop: 10, fontSize: 12 }}>
          Tip: create additional volumes from the <Link to="/ec2/volumes" className="text-info">Volumes</Link> page.
        </div>
      </div>

      <Modal
        open={attachOpen}
        title="Attach volume"
        subtitle={`Attach an available EBS volume to ${instanceId}.`}
        onClose={() => setAttachOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAttachOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleAttach()} loading={busy} disabled={!selectedVolume}>Attach</Button>
          </>
        }
      >
        {modalError && <div className="inline-error">{modalError}</div>}
        <Field label="Volume" hint={available.length === 0 ? 'No available volumes in the instance availability zone.' : undefined}>
          <Select value={selectedVolume} onChange={(e) => setSelectedVolume(e.target.value)}>
            <option value="">Select a volume…</option>
            {available.map((v) => (
              <option key={v.volumeId} value={v.volumeId}>
                {v.volumeId} — {v.size} GiB {v.volumeType} ({v.availabilityZone})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Device name" hint="Linux devices start at /dev/sdf.">
          <TextInput value={device} onChange={(e) => setDevice(e.target.value)} placeholder="/dev/sdf" />
        </Field>
      </Modal>

      <ConfirmDialog
        open={!!detachTarget}
        title="Detach volume?"
        message={<>Detach <strong>{detachTarget?.volumeId}</strong> from this instance? Data on the volume is preserved.</>}
        confirmLabel="Detach"
        danger={false}
        loading={busy}
        onConfirm={() => void handleDetach()}
        onClose={() => setDetachTarget(null)}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete volume?"
        message={<>Permanently delete <strong>{deleteTarget?.volumeId}</strong>? All data on the volume is lost.</>}
        confirmLabel="Delete"
        loading={busy}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function InstanceTagsTab({ instance, onChanged }: { instance: Ec2InstanceDetail; onChanged: () => void }) {
  const { toast } = useToast();
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  const addTag = async () => {
    if (!key.trim()) return;
    setBusy(true);
    try {
      await ec2Api.setInstanceTags(instance.instanceId, { [key.trim()]: value });
      setKey('');
      setValue('');
      toast('success', 'Tag added', key.trim());
      onChanged();
    } catch (err) {
      toast('error', 'Failed to add tag', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const removeTag = async (tagKey: string) => {
    setBusy(true);
    try {
      await ec2Api.removeInstanceTags(instance.instanceId, [tagKey]);
      toast('success', 'Tag removed', tagKey);
      onChanged();
    } catch (err) {
      toast('error', 'Failed to remove tag', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const entries = Object.entries(instance.tags);

  return (
    <div className="card card-pad">
      <h3 className="card-title" style={{ marginBottom: 12 }}>Tags</h3>
      <p className="card-subtitle" style={{ marginBottom: 12 }}>Tags help you organize, search and identify this instance.</p>

      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginBottom: 16, flexWrap: 'wrap' }}>
        <Field label="Key" className="tag-key-field">
          <TextInput value={key} onChange={(e) => setKey(e.target.value)} placeholder="environment" spellCheck={false} />
        </Field>
        <Field label="Value">
          <TextInput value={value} onChange={(e) => setValue(e.target.value)} placeholder="production" spellCheck={false} />
        </Field>
        <Button variant="secondary" onClick={() => void addTag()} loading={busy} disabled={!key.trim()}>
          <Plus size={14} /> Add tag
        </Button>
      </div>

      {entries.length === 0 ? (
        <EmptyState title="No tags" description="Add tags to organize this instance." />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Value</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(([k, v]) => (
                <tr key={k}>
                  <td className="mono" style={{ fontWeight: 600 }}>{k}</td>
                  <td>{v || <span className="muted">—</span>}</td>
                  <td>
                    <div className="row-actions">
                      <IconButton className="danger" title="Remove tag" disabled={busy} onClick={() => void removeTag(k)}>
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
