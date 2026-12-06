import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Container, FileCode2, Package, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { ecsApi, type EcsContainerDef, type EcsTaskDefinition } from '../../lib/ecsApi';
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
  TextInput,
  Textarea,
  Toggle,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { formatCpu, formatMemory, taskDefLabel, TaskDefinitionStatusBadge } from './EcsUi';
import { EcrImagePicker } from '../ecr/EcrImagePicker';

interface ContainerForm {
  name: string;
  image: string;
  cpu: string;
  memory: string;
  essential: boolean;
  containerPort: string;
  hostPort: string;
  protocol: string;
  environment: string;
  command: string;
}

function emptyContainer(): ContainerForm {
  return {
    name: '',
    image: '',
    cpu: '',
    memory: '',
    essential: true,
    containerPort: '',
    hostPort: '',
    protocol: 'tcp',
    environment: '',
    command: '',
  };
}

function toContainerDef(form: ContainerForm): EcsContainerDef {
  return {
    name: form.name.trim(),
    image: form.image.trim(),
    cpu: Number(form.cpu) || 0,
    memory: Number(form.memory) || 0,
    memoryReservation: 0,
    essential: form.essential,
    portMappings: form.containerPort
      ? [
          {
            containerPort: Number(form.containerPort) || undefined,
            hostPort: Number(form.hostPort) || undefined,
            protocol: form.protocol,
          },
        ]
      : [],
    environment: form.environment
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const idx = line.indexOf('=');
        return idx === -1
          ? { name: line, value: '' }
          : { name: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
      }),
    command: form.command.trim() ? form.command.trim().split(/\s+/) : [],
    entryPoint: [],
    logOptions: {},
    healthCheckCommand: [],
    mountPoints: [],
  };
}

export function TaskDefinitionsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [taskDefs, setTaskDefs] = useState<EcsTaskDefinition[]>([]);
  const [filter, setFilter] = useState('');
  const [details, setDetails] = useState<EcsTaskDefinition | null>(null);
  const [deregisterTarget, setDeregisterTarget] = useState<EcsTaskDefinition | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const [family, setFamily] = useState('');
  const [networkMode, setNetworkMode] = useState('awsvpc');
  const [fargate, setFargate] = useState(true);
  const [ec2, setEc2] = useState(false);
  const [taskCpu, setTaskCpu] = useState('256');
  const [taskMemory, setTaskMemory] = useState('512');
  const [executionRole, setExecutionRole] = useState('');
  const [taskRole, setTaskRole] = useState('');
  const [containers, setContainers] = useState<ContainerForm[]>([emptyContainer()]);
  const [ecrPickIndex, setEcrPickIndex] = useState<number | null>(null);

  const { loading, error, load } = useReload(async () => {
    const res = await ecsApi.listTaskDefinitions();
    setTaskDefs(res.taskDefinitions);
  });

  const latest = useMemo(() => {
    const byFamily = new Map<string, EcsTaskDefinition>();
    for (const td of taskDefs) {
      const current = byFamily.get(td.family);
      if (!current || td.revision > current.revision) byFamily.set(td.family, td);
    }
    return Array.from(byFamily.values());
  }, [taskDefs]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const sorted = [...taskDefs].sort((a, b) =>
      a.family === b.family ? b.revision - a.revision : a.family.localeCompare(b.family),
    );
    if (!q) return sorted;
    return sorted.filter(
      (td) =>
        td.family.toLowerCase().includes(q) ||
        td.taskDefinitionArn.toLowerCase().includes(q) ||
        td.status.toLowerCase().includes(q) ||
        td.containerDefinitions.some((c) => c.name.toLowerCase().includes(q) || c.image.toLowerCase().includes(q)),
    );
  }, [taskDefs, filter]);

  const openRegister = () => {
    setFormError('');
    setFamily('');
    setNetworkMode('awsvpc');
    setFargate(true);
    setEc2(false);
    setTaskCpu('256');
    setTaskMemory('512');
    setExecutionRole('');
    setTaskRole('');
    setContainers([emptyContainer()]);
    setRegisterOpen(true);
  };

  const patchContainer = (index: number, patch: Partial<ContainerForm>) => {
    setContainers((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  };

  const handleRegister = async () => {
    setBusy(true);
    setFormError('');
    try {
      const compat: string[] = [];
      if (fargate) compat.push('FARGATE');
      if (ec2) compat.push('EC2');
      if (compat.length === 0) throw new Error('Select at least one launch compatibility (FARGATE or EC2).');
      const res = await ecsApi.registerTaskDefinition({
        family,
        networkMode,
        requiresCompatibilities: compat,
        cpu: taskCpu,
        memory: taskMemory,
        executionRoleArn: executionRole || undefined,
        taskRoleArn: taskRole || undefined,
        containerDefinitions: containers.map(toContainerDef),
      });
      toast('success', 'Task definition registered', taskDefLabel(res.taskDefinitionArn));
      setRegisterOpen(false);
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeregister = async () => {
    if (!deregisterTarget) return;
    setBusy(true);
    try {
      await ecsApi.deregisterTaskDefinition(deregisterTarget.taskDefinitionArn);
      toast('success', 'Task definition deregistered', taskDefLabel(deregisterTarget.taskDefinitionArn));
      setDeregisterTarget(null);
      await load();
    } catch (err) {
      toast('error', 'Deregister failed', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Task definitions</h1>
          <p className="page-description">
            A task definition is the blueprint for your application: container images, CPU and memory, ports and
            environment. Services and standalone tasks run a revision of one.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={openRegister}>
            <Plus size={15} /> Create new task definition
          </Button>
        </div>
      </div>

      <div className="stats-row">
        <Stat label="Task definitions" value={taskDefs.length} icon={<FileCode2 size={17} />} />
        <Stat label="Families" value={latest.length} icon={<FileCode2 size={17} />} />
        <Stat label="Active" value={taskDefs.filter((t) => t.status === 'ACTIVE').length} icon={<FileCode2 size={17} />} />
        <Stat
          label="Fargate compatible"
          value={latest.filter((t) => t.requiresCompatibilities.includes('FARGATE')).length}
          icon={<Container size={17} />}
        />
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', width: '100%', maxWidth: 360 }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }}
          />
          <TextInput
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by family, revision, image or status…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <span className="muted" style={{ alignSelf: 'center', fontSize: 12.5 }}>
          {filtered.length} of {taskDefs.length} revision{taskDefs.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading && <div className="table-wrap"><SkeletonRows rows={6} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}

      {!loading && !error && taskDefs.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<FileCode2 size={28} />}
            title="No task definitions"
            description="Create a task definition before running tasks or creating services."
            action={<Button variant="primary" onClick={openRegister}><Plus size={15} /> Create new task definition</Button>}
          />
        </div>
      )}

      {!loading && !error && taskDefs.length > 0 && filtered.length === 0 && (
        <div className="card"><EmptyState title="No matching task definitions" description={`Nothing matches "${filter}".`} /></div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Family : revision</th>
                <th>Status</th>
                <th>Launch compatibility</th>
                <th>Network mode</th>
                <th className="num-cell">CPU</th>
                <th className="num-cell">Memory</th>
                <th>Containers</th>
                <th>Registered</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((td) => (
                <tr key={td.taskDefinitionArn}>
                  <td className="queue-name-cell" onClick={() => setDetails(td)}>
                    <div className="qname mono">{taskDefLabel(td.taskDefinitionArn)}</div>
                    <div className="qurl mono">{td.taskDefinitionArn}</div>
                  </td>
                  <td><TaskDefinitionStatusBadge status={td.status} /></td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {td.requiresCompatibilities.length === 0 && <span className="muted">—</span>}
                      {td.requiresCompatibilities.map((c) => (
                        <Badge key={c} tone={c === 'FARGATE' ? 'success' : undefined}>{c}</Badge>
                      ))}
                    </div>
                  </td>
                  <td>{td.networkMode || '—'}</td>
                  <td className="num-cell">{formatCpu(td.cpu)}</td>
                  <td className="num-cell">{formatMemory(td.memory)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {td.containerDefinitions.slice(0, 2).map((c) => <Badge key={c.name}>{c.name}</Badge>)}
                      {td.containerDefinitions.length > 2 && <Badge>+{td.containerDefinitions.length - 2}</Badge>}
                    </div>
                  </td>
                  <td>{formatIsoDate(td.registeredAt)}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions">
                      <Button variant="ghost" size="sm" onClick={() => setDetails(td)}>Details</Button>
                      {td.status === 'ACTIVE' && (
                        <IconButton className="danger" title="Deregister" onClick={() => setDeregisterTarget(td)}>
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
        Tip: create a <button type="button" className="link-btn" onClick={() => navigate('/ecs')}>cluster</button> first —
        services and tasks run inside one.
      </div>

      {/* --------------------------------------------------- register modal */}
      <Modal
        open={registerOpen}
        title="Create new task definition"
        subtitle="Registers a new revision in the family you name."
        onClose={() => setRegisterOpen(false)}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setRegisterOpen(false)} disabled={busy}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => void handleRegister()}
              loading={busy}
              disabled={!family.trim() || containers.every((c) => !c.name.trim() || !c.image.trim())}
            >
              Create
            </Button>
          </>
        }
      >
        {formError && <div className="inline-error">{formError}</div>}
        <div className="form-grid">
          <Field label="Family" hint="Groups revisions of the same blueprint.">
            <TextInput value={family} onChange={(e) => setFamily(e.target.value)} placeholder="web-app" spellCheck={false} />
          </Field>
          <Field label="Network mode">
            <Select value={networkMode} onChange={(e) => setNetworkMode(e.target.value)}>
              <option value="awsvpc">awsvpc</option>
              <option value="bridge">bridge</option>
              <option value="host">host</option>
              <option value="none">none</option>
            </Select>
          </Field>
          <Field label="Task CPU (units)" hint="1024 units = 1 vCPU.">
            <TextInput value={taskCpu} onChange={(e) => setTaskCpu(e.target.value)} placeholder="256" />
          </Field>
          <Field label="Task memory (MiB)">
            <TextInput value={taskMemory} onChange={(e) => setTaskMemory(e.target.value)} placeholder="512" />
          </Field>
          <Field label="Launch compatibility">
            <div style={{ display: 'flex', gap: 16, paddingTop: 6 }}>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                <input type="checkbox" checked={fargate} onChange={(e) => setFargate(e.target.checked)} /> FARGATE
              </label>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                <input type="checkbox" checked={ec2} onChange={(e) => setEc2(e.target.checked)} /> EC2
              </label>
            </div>
          </Field>
          <Field label="Task role ARN" hint="Optional. IAM role the containers use to call AWS APIs.">
            <TextInput value={taskRole} onChange={(e) => setTaskRole(e.target.value)} placeholder="arn:aws:iam::123456789012:role/task-role" spellCheck={false} />
          </Field>
          <Field label="Execution role ARN" className="span-2" hint="Optional. Needed for Fargate to pull images and write logs.">
            <TextInput value={executionRole} onChange={(e) => setExecutionRole(e.target.value)} placeholder="arn:aws:iam::123456789012:role/ecsTaskExecutionRole" spellCheck={false} />
          </Field>
        </div>

        <div className="card-title-row" style={{ margin: '18px 0 10px' }}>
          <h3 className="card-title">Container definitions</h3>
          <span style={{ flex: 1 }} />
          <Button variant="secondary" size="sm" onClick={() => setContainers((prev) => [...prev, emptyContainer()])}>
            <Plus size={13} /> Add container
          </Button>
        </div>

        <div className="prop-stack">
          {containers.map((c, i) => (
            <div key={i} className="card card-pad" style={{ boxShadow: 'none' }}>
              <div className="card-title-row" style={{ marginBottom: 10 }}>
                <h4 className="card-title">Container {i + 1}</h4>
                <span style={{ flex: 1 }} />
                <IconButton
                  className="danger"
                  title="Remove container"
                  disabled={containers.length === 1}
                  onClick={() => setContainers((prev) => prev.filter((_, idx) => idx !== i))}
                >
                  <Trash2 size={15} />
                </IconButton>
              </div>
              <div className="form-grid">
                <Field label="Name">
                  <TextInput value={c.name} onChange={(e) => patchContainer(i, { name: e.target.value })} placeholder="app" />
                </Field>
                <Field label="Image">
                  <div style={{ display: 'flex', gap: 8 }}>
                    <TextInput
                      value={c.image}
                      onChange={(e) => patchContainer(i, { image: e.target.value })}
                      placeholder="nginx:latest"
                      spellCheck={false}
                    />
                    <Button
                      variant="secondary"
                      title="Choose an image from Amazon ECR"
                      onClick={() => setEcrPickIndex(i)}
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      <Package size={14} /> ECR
                    </Button>
                  </div>
                </Field>
                <Field label="CPU (units)">
                  <TextInput value={c.cpu} onChange={(e) => patchContainer(i, { cpu: e.target.value })} placeholder="128" />
                </Field>
                <Field label="Memory (MiB)">
                  <TextInput value={c.memory} onChange={(e) => patchContainer(i, { memory: e.target.value })} placeholder="256" />
                </Field>
                <Field label="Container port">
                  <TextInput value={c.containerPort} onChange={(e) => patchContainer(i, { containerPort: e.target.value })} placeholder="80" />
                </Field>
                <Field label="Host port" hint="Leave blank to let the scheduler pick one.">
                  <TextInput value={c.hostPort} onChange={(e) => patchContainer(i, { hostPort: e.target.value })} placeholder="80" />
                </Field>
                <Field label="Protocol">
                  <Select value={c.protocol} onChange={(e) => patchContainer(i, { protocol: e.target.value })}>
                    <option value="tcp">tcp</option>
                    <option value="udp">udp</option>
                  </Select>
                </Field>
                <Field label="Essential">
                  <Toggle checked={c.essential} onChange={(v) => patchContainer(i, { essential: v })} label="Stop task if this container fails" />
                </Field>
                <Field label="Environment variables" className="span-2" hint="One KEY=VALUE per line.">
                  <Textarea
                    rows={3}
                    value={c.environment}
                    onChange={(e) => patchContainer(i, { environment: e.target.value })}
                    placeholder={'NODE_ENV=production\nPORT=8080'}
                  />
                </Field>
                <Field label="Command" className="span-2" hint="Optional. Overrides the image's default command; space separated.">
                  <TextInput value={c.command} onChange={(e) => patchContainer(i, { command: e.target.value })} placeholder="npm run start" spellCheck={false} />
                </Field>
              </div>
            </div>
          ))}
        </div>
      </Modal>

      {/* ---------------------------------------------------- details modal */}
      <Modal
        open={!!details}
        title={details ? taskDefLabel(details.taskDefinitionArn) : 'Task definition'}
        onClose={() => setDetails(null)}
        wide
      >
        {details && (
          <div className="prop-stack">
            <dl className="kv-grid">
              <KeyValue label="Family">{details.family}</KeyValue>
              <KeyValue label="Revision">{details.revision}</KeyValue>
              <KeyValue label="Status"><TaskDefinitionStatusBadge status={details.status} /></KeyValue>
              <KeyValue label="Network mode">{details.networkMode || '—'}</KeyValue>
              <KeyValue label="Launch compatibility">
                {details.requiresCompatibilities.length ? details.requiresCompatibilities.join(', ') : '—'}
              </KeyValue>
              <KeyValue label="Task CPU">{formatCpu(details.cpu)}</KeyValue>
              <KeyValue label="Task memory">{formatMemory(details.memory)}</KeyValue>
              <KeyValue label="Registered">{formatIsoDate(details.registeredAt)}</KeyValue>
              <KeyValue label="Task role" mono>{details.taskRoleArn || '—'}</KeyValue>
              <KeyValue label="Execution role" mono>{details.executionRoleArn || '—'}</KeyValue>
              <KeyValue label="Volumes">{details.volumes.length ? details.volumes.join(', ') : '—'}</KeyValue>
              <KeyValue label="ARN" mono>{details.taskDefinitionArn}</KeyValue>
            </dl>
            <div>
              <h3 className="card-title" style={{ marginBottom: 8 }}>Containers</h3>
              {details.containerDefinitions.map((c) => (
                <div key={c.name} className="card card-pad" style={{ boxShadow: 'none', marginBottom: 10 }}>
                  <div className="detail-title-row" style={{ marginBottom: 8 }}>
                    <strong>{c.name}</strong>
                    <Badge tone={c.essential ? 'success' : undefined}>{c.essential ? 'essential' : 'non-essential'}</Badge>
                  </div>
                  <dl className="kv-grid">
                    <KeyValue label="Image" mono>{c.image}</KeyValue>
                    <KeyValue label="CPU / memory">{c.cpu || '—'} units / {c.memory ? `${c.memory} MiB` : '—'}</KeyValue>
                    <KeyValue label="Ports">
                      {c.portMappings.length
                        ? c.portMappings.map((p) => `${p.hostPort ?? p.containerPort ?? '?'}→${p.containerPort ?? '?'}/${p.protocol ?? 'tcp'}`).join(', ')
                        : '—'}
                    </KeyValue>
                    <KeyValue label="Command" mono>{c.command.length ? c.command.join(' ') : '—'}</KeyValue>
                    <KeyValue label="Log driver">{c.logDriver || '—'}</KeyValue>
                    <KeyValue label="Environment">
                      {c.environment.length ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          {c.environment.map((e) => <span key={e.name} className="mono">{e.name}={e.value}</span>)}
                        </div>
                      ) : '—'}
                    </KeyValue>
                  </dl>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <EcrImagePicker
        open={ecrPickIndex !== null}
        onClose={() => setEcrPickIndex(null)}
        onSelect={(image) => {
          if (ecrPickIndex === null) return;
          patchContainer(ecrPickIndex, { image });
        }}
      />

      <ConfirmDialog
        open={!!deregisterTarget}
        title="Deregister task definition?"
        message={
          <>
            Deregister <strong>{deregisterTarget ? taskDefLabel(deregisterTarget.taskDefinitionArn) : ''}</strong>? You
            cannot use it for new tasks. Existing tasks keep running.
          </>
        }
        confirmLabel="Deregister"
        loading={busy}
        onConfirm={() => void handleDeregister()}
        onClose={() => setDeregisterTarget(null)}
      />
    </div>
  );
}
