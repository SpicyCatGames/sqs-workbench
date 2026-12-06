import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Plus, RefreshCw, RotateCw, Search, Server, Square, Trash2 } from 'lucide-react';
import { ec2Api, type Ec2InstanceSummary } from '../../lib/ec2Api';
import { errorMessage, useToast } from '../../lib/context';
import { formatIsoDate, useReload } from '../../lib/useReload';
import { Badge, Button, EmptyState, ErrorState, IconButton, SkeletonRows, Stat, TextInput } from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { InstanceStateBadge } from './Ec2Ui';

const STATE_FILTERS = ['all', 'running', 'stopped', 'pending', 'terminated'] as const;
type StateFilter = (typeof STATE_FILTERS)[number];

export function InstancesPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [instances, setInstances] = useState<Ec2InstanceSummary[]>([]);
  const [filter, setFilter] = useState('');
  const [stateFilter, setStateFilter] = useState<StateFilter>('all');
  const [selected, setSelected] = useState<string[]>([]);
  const [terminateIds, setTerminateIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const res = await ec2Api.listInstances();
    setInstances(res.instances);
  });

  const counts = useMemo(() => {
    const out: Record<string, number> = { all: instances.length, running: 0, stopped: 0, pending: 0, terminated: 0 };
    for (const i of instances) {
      out[i.state] = (out[i.state] ?? 0) + 1;
    }
    return out;
  }, [instances]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return instances.filter((i) => {
      if (stateFilter !== 'all' && i.state !== stateFilter) return false;
      if (!q) return true;
      return (
        i.name.toLowerCase().includes(q) ||
        i.instanceId.toLowerCase().includes(q) ||
        i.instanceType.toLowerCase().includes(q) ||
        i.privateIp.includes(q) ||
        i.publicIp.includes(q) ||
        i.vpcId.toLowerCase().includes(q) ||
        i.subnetId.toLowerCase().includes(q) ||
        i.securityGroups.some((g) => g.name.toLowerCase().includes(q) || g.id.toLowerCase().includes(q)) ||
        Object.entries(i.tags).some(([k, v]) => k.toLowerCase().includes(q) || v.toLowerCase().includes(q))
      );
    });
  }, [instances, filter, stateFilter]);

  const toggleSelected = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allFilteredSelected = filtered.length > 0 && filtered.every((i) => selected.includes(i.instanceId));

  const toggleAll = () => {
    if (allFilteredSelected) {
      setSelected((prev) => prev.filter((id) => !filtered.some((i) => i.instanceId === id)));
    } else {
      setSelected((prev) => Array.from(new Set([...prev, ...filtered.map((i) => i.instanceId)])));
    }
  };

  const runAction = async (verb: string, ids: string[], action: (ids: string[]) => Promise<unknown>) => {
    if (ids.length === 0) return;
    setBusy(true);
    try {
      await action(ids);
      toast('success', `Instance${ids.length === 1 ? '' : 's'} ${verb}`, ids.join(', '));
      setSelected((prev) => prev.filter((id) => !ids.includes(id)));
      await load();
    } catch (err) {
      toast('error', `Failed to ${verb.replace(/ed$/, '')}`, errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleTerminate = async () => {
    await runAction('terminated', terminateIds, ec2Api.terminateInstances);
    setTerminateIds([]);
  };

  const actionable = selected.filter((id) => {
    const inst = instances.find((i) => i.instanceId === id);
    return inst && inst.state !== 'terminated';
  });

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Instances</h1>
          <p className="page-description">
            Virtual servers on the configured endpoint. Launch instances, manage their lifecycle, and inspect networking, storage and tags.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            Refresh
          </Button>
          <Button variant="primary" onClick={() => navigate('/ec2/launch')}>
            <Plus size={15} />
            Launch instance
          </Button>
        </div>
      </div>

      <div className="stats-row">
        <Stat label="Total instances" value={counts.all} icon={<Server size={17} />} />
        <Stat label="Running" value={counts.running ?? 0} icon={<Play size={17} />} />
        <Stat label="Stopped" value={counts.stopped ?? 0} icon={<Square size={17} />} />
        <Stat label="Terminated" value={counts.terminated ?? 0} icon={<Trash2 size={17} />} />
      </div>

      <div className="filter-bar" style={{ flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', width: '100%', maxWidth: 320 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by name, ID, IP, type, VPC or tag…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {STATE_FILTERS.map((s) => (
            <button
              key={s}
              type="button"
              className={`chip-btn${stateFilter === s ? ' chip-btn-on' : ''}`}
              onClick={() => setStateFilter(s)}
            >
              {s === 'all' ? 'All states' : s}
              <span className="muted" style={{ marginLeft: 6 }}>{counts[s] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      {selected.length > 0 && (
        <div className="selection-bar">
          <span>
            {selected.length} instance{selected.length === 1 ? '' : 's'} selected
          </span>
          <span style={{ flex: 1 }} />
          <Button
            variant="secondary"
            size="sm"
            disabled={busy || actionable.length === 0}
            onClick={() => void runAction('started', actionable, ec2Api.startInstances)}
          >
            <Play size={13} /> Start
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={busy || actionable.length === 0}
            onClick={() => void runAction('stopped', actionable, ec2Api.stopInstances)}
          >
            <Square size={13} /> Stop
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={busy || actionable.length === 0}
            onClick={() => void runAction('rebooted', actionable, ec2Api.rebootInstances)}
          >
            <RotateCw size={13} /> Reboot
          </Button>
          <Button variant="danger" size="sm" disabled={busy || actionable.length === 0} onClick={() => setTerminateIds(actionable)}>
            <Trash2 size={13} /> Terminate
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSelected([])}>
            Clear
          </Button>
        </div>
      )}

      {loading && (
        <div className="table-wrap">
          <SkeletonRows rows={6} />
        </div>
      )}

      {!loading && error && (
        <div className="card">
          <ErrorState message={error} onRetry={() => void load()} />
        </div>
      )}

      {!loading && !error && instances.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<Server size={28} />}
            title="No instances"
            description="Launch your first virtual server to get started."
            action={
              <Button variant="primary" onClick={() => navigate('/ec2/launch')}>
                <Plus size={15} />
                Launch instance
              </Button>
            }
          />
        </div>
      )}

      {!loading && !error && instances.length > 0 && filtered.length === 0 && (
        <div className="card">
          <EmptyState title="No matching instances" description="Try a different filter or state." />
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 34 }}>
                  <input type="checkbox" className="row-check" checked={allFilteredSelected} onChange={toggleAll} aria-label="Select all" />
                </th>
                <th>Name / Instance ID</th>
                <th>Instance state</th>
                <th>Instance type</th>
                <th>Availability zone</th>
                <th>Public IPv4</th>
                <th>Private IPv4</th>
                <th>Security groups</th>
                <th>Launched</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((i) => (
                <tr key={i.instanceId}>
                  <td onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      className="row-check"
                      checked={selected.includes(i.instanceId)}
                      onChange={() => toggleSelected(i.instanceId)}
                      aria-label={`Select ${i.instanceId}`}
                    />
                  </td>
                  <td className="queue-name-cell" onClick={() => navigate(`/ec2/instances/${encodeURIComponent(i.instanceId)}`)}>
                    <div className="qname">{i.name || <span className="muted">(no name)</span>}</div>
                    <div className="qurl mono">{i.instanceId}</div>
                  </td>
                  <td><InstanceStateBadge state={i.state} /></td>
                  <td className="mono">{i.instanceType}</td>
                  <td>{i.availabilityZone || '—'}</td>
                  <td className="mono">{i.publicIp || <span className="muted">—</span>}</td>
                  <td className="mono">{i.privateIp || <span className="muted">—</span>}</td>
                  <td style={{ maxWidth: 190 }}>
                    {i.securityGroups.length === 0 ? (
                      <span className="muted">—</span>
                    ) : (
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {i.securityGroups.slice(0, 2).map((g) => (
                          <Badge key={g.id}>{g.name || g.id}</Badge>
                        ))}
                        {i.securityGroups.length > 2 && <Badge>+{i.securityGroups.length - 2}</Badge>}
                      </div>
                    )}
                  </td>
                  <td>{formatIsoDate(i.launchTime)}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions">
                      {i.state === 'stopped' && (
                        <IconButton title="Start instance" disabled={busy} onClick={() => void runAction('started', [i.instanceId], ec2Api.startInstances)}>
                          <Play size={15} />
                        </IconButton>
                      )}
                      {i.state === 'running' && (
                        <IconButton title="Stop instance" disabled={busy} onClick={() => void runAction('stopped', [i.instanceId], ec2Api.stopInstances)}>
                          <Square size={15} />
                        </IconButton>
                      )}
                      {i.state === 'running' && (
                        <IconButton title="Reboot instance" disabled={busy} onClick={() => void runAction('rebooted', [i.instanceId], ec2Api.rebootInstances)}>
                          <RotateCw size={15} />
                        </IconButton>
                      )}
                      {i.state !== 'terminated' && (
                        <IconButton className="danger" title="Terminate instance" disabled={busy} onClick={() => setTerminateIds([i.instanceId])}>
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
        Tip: click an instance to open its console — details, security groups, networking, storage and tags.
      </div>

      <ConfirmDialog
        open={terminateIds.length > 0}
        title="Terminate instances?"
        message={
          <>
            Permanently terminate {terminateIds.length === 1 ? <strong>{terminateIds[0]}</strong> : <><strong>{terminateIds.length}</strong> instances</>}? The instance store volumes
            are deleted and the instance cannot be recovered.
          </>
        }
        confirmLabel="Terminate"
        loading={busy}
        onConfirm={() => void handleTerminate()}
        onClose={() => setTerminateIds([])}
      />
    </div>
  );
}
