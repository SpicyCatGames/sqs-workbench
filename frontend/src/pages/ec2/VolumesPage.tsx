import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Link2, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import {
  ec2Api,
  type Ec2InstanceSummary,
  type Ec2Subnet,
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
  Modal,
  Select,
  SkeletonRows,
  TextInput,
  Toggle,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';

const VOLUME_TYPES = ['gp3', 'gp2', 'io2', 'io1', 'st1', 'sc1', 'standard'];

export function VolumesPage() {
  const { toast } = useToast();
  const [volumes, setVolumes] = useState<Ec2Volume[]>([]);
  const [instances, setInstances] = useState<Ec2InstanceSummary[]>([]);
  const [subnets, setSubnets] = useState<Ec2Subnet[]>([]);
  const [filter, setFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [attachTarget, setAttachTarget] = useState<Ec2Volume | null>(null);
  const [detachTarget, setDetachTarget] = useState<Ec2Volume | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Ec2Volume | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');

  const [name, setName] = useState('');
  const [az, setAz] = useState('');
  const [size, setSize] = useState(8);
  const [volumeType, setVolumeType] = useState('gp3');
  const [iops, setIops] = useState('');
  const [throughput, setThroughput] = useState('');
  const [encrypted, setEncrypted] = useState(true);
  const [attachInstance, setAttachInstance] = useState('');
  const [device, setDevice] = useState('/dev/sdf');

  const { loading, error, load } = useReload(async () => {
    const [volRes, instRes, subnetRes] = await Promise.all([
      ec2Api.listVolumes(),
      ec2Api.listInstances(),
      ec2Api.listSubnets(),
    ]);
    setVolumes(volRes.volumes);
    setInstances(instRes.instances);
    setSubnets(subnetRes.subnets);
    setAz((prev) => prev || subnetRes.subnets[0]?.availabilityZone || 'us-east-1a');
  });

  const availabilityZones = useMemo(
    () => Array.from(new Set(subnets.map((s) => s.availabilityZone).filter(Boolean))).sort(),
    [subnets],
  );

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return volumes;
    return volumes.filter(
      (v) =>
        v.volumeId.toLowerCase().includes(q) ||
        (v.tags.Name ?? '').toLowerCase().includes(q) ||
        v.state.toLowerCase().includes(q) ||
        v.volumeType.toLowerCase().includes(q) ||
        v.instanceId.toLowerCase().includes(q),
    );
  }, [volumes, filter]);

  const handleCreate = async () => {
    setBusy(true);
    setModalError('');
    try {
      const res = await ec2Api.createVolume({
        availabilityZone: az,
        size,
        volumeType,
        iops: iops ? Number(iops) : undefined,
        throughput: throughput ? Number(throughput) : undefined,
        encrypted,
        tagName: name,
      });
      toast('success', 'Volume created', res.volumeId || name);
      setCreateOpen(false);
      setName('');
      await load();
    } catch (err) {
      setModalError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAttach = async () => {
    if (!attachTarget || !attachInstance) return;
    setBusy(true);
    setModalError('');
    try {
      await ec2Api.attachVolume(attachTarget.volumeId, attachInstance, device);
      toast('success', 'Volume attached', `${attachTarget.volumeId} → ${attachInstance}`);
      setAttachTarget(null);
      setAttachInstance('');
      await load();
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
      await load();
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
      await load();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const attachable = instances.filter((i) => i.state === 'running' || i.state === 'stopped');

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Volumes</h1>
          <p className="page-description">
            Elastic Block Store volumes that provide block-level storage for your instances. Create, attach, detach and delete volumes.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={() => { setModalError(''); setCreateOpen(true); }}>
            <Plus size={15} /> Create volume
          </Button>
        </div>
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 340 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by volume ID, name, state, type or instance…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {volumes.length} volume{volumes.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading && <div className="table-wrap"><SkeletonRows rows={6} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}

      {!loading && !error && volumes.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<Link2 size={28} />}
            title="No volumes"
            description="Create an EBS volume and attach it to an instance."
            action={<Button variant="primary" onClick={() => setCreateOpen(true)}><Plus size={15} /> Create volume</Button>}
          />
        </div>
      )}

      {!loading && !error && volumes.length > 0 && filtered.length === 0 && (
        <div className="card"><EmptyState title="No matching volumes" description={`Nothing matches "${filter}".`} /></div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Volume ID</th>
                <th>Name</th>
                <th>State</th>
                <th>Size</th>
                <th>Type</th>
                <th>IOPS</th>
                <th>Availability zone</th>
                <th>Attached to</th>
                <th>Encrypted</th>
                <th>Created</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((v) => (
                <tr key={v.volumeId}>
                  <td className="mono">{v.volumeId}</td>
                  <td>{v.tags.Name || <span className="muted">—</span>}</td>
                  <td><Badge tone={v.state === 'in-use' ? 'success' : v.state === 'available' ? undefined : 'warn'}>{v.state}</Badge></td>
                  <td>{v.size} GiB</td>
                  <td>{v.volumeType || '—'}</td>
                  <td>{v.iops ?? '—'}</td>
                  <td>{v.availabilityZone || '—'}</td>
                  <td>
                    {v.instanceId ? (
                      <Link to={`/ec2/instances/${encodeURIComponent(v.instanceId)}`} className="text-info mono">
                        {v.instanceId}
                      </Link>
                    ) : (
                      <span className="muted">—</span>
                    )}
                    {v.device && <div className="muted mono" style={{ fontSize: 12 }}>{v.device}</div>}
                  </td>
                  <td>{v.encrypted ? 'Yes' : 'No'}</td>
                  <td>{formatIsoDate(v.createTime)}</td>
                  <td>
                    <div className="row-actions">
                      {!v.instanceId && (
                        <IconButton title="Attach volume" onClick={() => { setModalError(''); setAttachTarget(v); setAttachInstance(''); }}>
                          <Link2 size={15} />
                        </IconButton>
                      )}
                      {v.instanceId && (
                        <IconButton title="Detach volume" onClick={() => setDetachTarget(v)}>
                          <Link2 size={15} />
                        </IconButton>
                      )}
                      {!v.instanceId && (
                        <IconButton className="danger" title="Delete volume" onClick={() => setDeleteTarget(v)}>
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

      <Modal
        open={createOpen}
        title="Create volume"
        subtitle="Volumes live in one availability zone and can be attached to instances in the same zone."
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleCreate()} loading={busy}>Create volume</Button>
          </>
        }
      >
        {modalError && <div className="inline-error">{modalError}</div>}
        <div className="form-grid">
          <Field label="Name tag" hint="Optional.">
            <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="data-volume" />
          </Field>
          <Field label="Availability zone">
            <Select value={az} onChange={(e) => setAz(e.target.value)}>
              {availabilityZones.length === 0 && <option value="us-east-1a">us-east-1a</option>}
              {availabilityZones.map((z) => <option key={z} value={z}>{z}</option>)}
            </Select>
          </Field>
          <Field label="Size (GiB)" hint="1 – 16384 GiB.">
            <TextInput type="number" min={1} value={size} onChange={(e) => setSize(Math.max(1, Number(e.target.value) || 1))} />
          </Field>
          <Field label="Volume type">
            <Select value={volumeType} onChange={(e) => setVolumeType(e.target.value)}>
              {VOLUME_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Field>
          {(volumeType === 'io1' || volumeType === 'io2' || volumeType === 'gp3') && (
            <Field label="IOPS" hint="Provisioned IOPS. Leave blank for the default.">
              <TextInput type="number" min={100} value={iops} onChange={(e) => setIops(e.target.value)} placeholder="3000" />
            </Field>
          )}
          {volumeType === 'gp3' && (
            <Field label="Throughput (MiB/s)" hint="125 – 1000.">
              <TextInput type="number" min={125} max={1000} value={throughput} onChange={(e) => setThroughput(e.target.value)} placeholder="125" />
            </Field>
          )}
          <Field label="Encryption" hint="Encrypt the volume at rest.">
            <Toggle checked={encrypted} onChange={setEncrypted} label="Encrypted" />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!attachTarget}
        title="Attach volume"
        subtitle={attachTarget?.volumeId}
        onClose={() => setAttachTarget(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAttachTarget(null)} disabled={busy}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleAttach()} loading={busy} disabled={!attachInstance}>Attach</Button>
          </>
        }
      >
        {modalError && <div className="inline-error">{modalError}</div>}
        <Field label="Instance" hint="Only running or stopped instances can receive a volume.">
          <Select value={attachInstance} onChange={(e) => setAttachInstance(e.target.value)}>
            <option value="">Select an instance…</option>
            {attachable.map((i) => (
              <option key={i.instanceId} value={i.instanceId}>
                {i.name || i.instanceId} — {i.instanceId} ({i.availabilityZone})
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
        message={<>Detach <strong>{detachTarget?.volumeId}</strong> from its instance? Data is preserved.</>}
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
