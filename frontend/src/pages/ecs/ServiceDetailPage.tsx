import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Container,
  FileCode2,
  History,
  Layers,
  Plus,
  RefreshCw,
  Server,
  Tags as TagsIcon,
  Trash2,
} from 'lucide-react';
import {
  ecsApi,
  type EcsService,
  type EcsTask,
  type EcsTaskDefinition,
} from '../../lib/ecsApi';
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
import { ArnText } from '../sns/SnsUi';
import { ServiceStatusBadge, TaskStatusBadge, shortArn, taskDefLabel } from './EcsUi';

const TABS: TabDef[] = [
  { id: 'details', label: 'Details', icon: <Layers size={14} /> },
  { id: 'deployments', label: 'Deployments', icon: <History size={14} /> },
  { id: 'events', label: 'Events', icon: <History size={14} /> },
  { id: 'tasks', label: 'Tasks', icon: <Container size={14} /> },
  { id: 'tags', label: 'Tags', icon: <TagsIcon size={14} /> },
];

export function ServiceDetailPage() {
  const { name, serviceName } = useParams<{ name: string; serviceName: string }>();
  const clusterName = name ?? '';
  const svcName = serviceName ?? '';
  const navigate = useNavigate();
  const { toast } = useToast();

  const [service, setService] = useState<EcsService | null>(null);
  const [tasks, setTasks] = useState<EcsTask[]>([]);
  const [taskDefs, setTaskDefs] = useState<EcsTaskDefinition[]>([]);
  const [tab, setTab] = useState('details');
  const [updateOpen, setUpdateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [stopTarget, setStopTarget] = useState<EcsTask | null>(null);
  const [taskDetail, setTaskDetail] = useState<EcsTask | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');

  const [desiredCount, setDesiredCount] = useState(0);
  const [updateTaskDef, setUpdateTaskDef] = useState('');
  const [forceNewDeployment, setForceNewDeployment] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const [svcRes, taskRes, tdRes] = await Promise.all([
      ecsApi.getService(clusterName, svcName),
      ecsApi.listTasks(clusterName, svcName),
      ecsApi.listTaskDefinitions(),
    ]);
    setService(svcRes);
    setTasks(taskRes.tasks);
    setTaskDefs(tdRes.taskDefinitions);
  }, [clusterName, svcName]);

  const latestTaskDefs = useMemo(() => {
    const byFamily = new Map<string, EcsTaskDefinition>();
    for (const td of taskDefs) {
      const current = byFamily.get(td.family);
      if (!current || td.revision > current.revision) byFamily.set(td.family, td);
    }
    return Array.from(byFamily.values()).sort((a, b) => a.family.localeCompare(b.family));
  }, [taskDefs]);

  const primaryDeployment = useMemo(
    () => service?.deployments.find((d) => d.status === 'PRIMARY') ?? service?.deployments[0],
    [service],
  );

  const openUpdate = () => {
    if (!service) return;
    setModalError('');
    setDesiredCount(service.desiredCount);
    setUpdateTaskDef(service.taskDefinition || latestTaskDefs[0]?.taskDefinitionArn || '');
    setForceNewDeployment(false);
    setUpdateOpen(true);
  };

  const handleUpdate = async () => {
    setBusy(true);
    setModalError('');
    try {
      await ecsApi.updateService(clusterName, svcName, {
        desiredCount,
        taskDefinition: updateTaskDef || undefined,
        forceNewDeployment: forceNewDeployment || undefined,
      });
      toast('success', 'Service updated', `${svcName} now keeps ${desiredCount} task(s) running.`);
      setUpdateOpen(false);
      await load();
    } catch (err) {
      setModalError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await ecsApi.deleteService(clusterName, svcName);
      toast('success', 'Service deleted', svcName);
      navigate(`/ecs/clusters/${encodeURIComponent(clusterName)}`);
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setBusy(false);
      setDeleteOpen(false);
    }
  };

  const handleStopTask = async () => {
    if (!stopTarget) return;
    setBusy(true);
    try {
      await ecsApi.stopTask(clusterName, stopTarget.taskArn, 'Stopped from the console');
      toast('success', 'Task stopping', shortArn(stopTarget.taskArn));
      setStopTarget(null);
      await load();
    } catch (err) {
      toast('error', 'Stop failed', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <div className="breadcrumbs">
        <Link to="/ecs">ECS</Link>
        <span className="sep">/</span>
        <Link to={`/ecs/clusters/${encodeURIComponent(clusterName)}`}>{clusterName}</Link>
        <span className="sep">/</span>
        <span>{svcName}</span>
      </div>

      <div className="detail-header-card">
        <div style={{ minWidth: 0 }}>
          <div className="detail-title-row">
            <h1 className="detail-name">{svcName}</h1>
            {service && <ServiceStatusBadge status={service.status} />}
            {service && <Badge>{service.launchType || 'launch type n/a'}</Badge>}
            {primaryDeployment && (
              <Badge tone={primaryDeployment.rolloutState === 'COMPLETED' ? 'success' : 'warn'}>
                {primaryDeployment.rolloutState || primaryDeployment.status}
              </Badge>
            )}
          </div>
          <div className="detail-meta">
            <span><ArnText arn={service?.serviceArn} /></span>
          </div>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={openUpdate} disabled={!service}>
            <Plus size={14} /> Update service
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)} disabled={!service}>
            <Trash2 size={14} /> Delete
          </Button>
        </div>
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {loading && <div className="table-wrap"><SkeletonRows rows={7} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}

      {!loading && !error && service && tab === 'details' && (
        <div className="prop-stack">
          <div className="stats-row">
            <Stat label="Desired tasks" value={service.desiredCount} icon={<Layers size={17} />} />
            <Stat label="Running tasks" value={service.runningCount} icon={<Container size={17} />} />
            <Stat label="Pending tasks" value={service.pendingCount} icon={<Server size={17} />} />
            <Stat label="Active deployments" value={service.deployments.length} icon={<History size={17} />} />
          </div>

          <div className="card card-pad">
            <h3 className="card-title" style={{ marginBottom: 14 }}>Service configuration</h3>
            <dl className="kv-grid">
              <KeyValue label="Service name">{service.serviceName}</KeyValue>
              <KeyValue label="Cluster">{clusterName}</KeyValue>
              <KeyValue label="Status"><ServiceStatusBadge status={service.status} /></KeyValue>
              <KeyValue label="Launch type">{service.launchType || '—'}</KeyValue>
              <KeyValue label="Scheduling strategy">{service.schedulingStrategy || '—'}</KeyValue>
              <KeyValue label="Task definition" mono>{taskDefLabel(service.taskDefinition)}</KeyValue>
              <KeyValue label="Platform version">{service.platformVersion || '—'}</KeyValue>
              <KeyValue label="Created">{formatIsoDate(service.createdAt)}</KeyValue>
              <KeyValue label="Assign public IP">{service.assignPublicIp || '—'}</KeyValue>
              <KeyValue label="Subnets" mono>
                {service.subnets.length ? service.subnets.join(', ') : '—'}
              </KeyValue>
              <KeyValue label="Security groups" mono>
                {service.securityGroups.length ? service.securityGroups.join(', ') : '—'}
              </KeyValue>
              <KeyValue label="Load balancers" mono>
                {service.loadBalancers.length ? service.loadBalancers.join(', ') : '—'}
              </KeyValue>
              <KeyValue label="Service ARN" mono>{service.serviceArn}</KeyValue>
            </dl>
          </div>
        </div>
      )}

      {!loading && !error && service && tab === 'deployments' && (
        <div className="card card-pad">
          <h3 className="card-title" style={{ marginBottom: 12 }}>Deployments</h3>
          {service.deployments.length === 0 ? (
            <EmptyState title="No deployments" description="Deployments appear once tasks start rolling out." />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Deployment ID</th>
                    <th>Status</th>
                    <th>Rollout state</th>
                    <th>Task definition</th>
                    <th className="num-cell">Desired</th>
                    <th className="num-cell">Running</th>
                    <th className="num-cell">Pending</th>
                    <th className="num-cell">Failed</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {service.deployments.map((d) => (
                    <tr key={d.id}>
                      <td className="mono">{d.id}</td>
                      <td><Badge tone={d.status === 'PRIMARY' ? 'success' : undefined}>{d.status}</Badge></td>
                      <td>
                        {d.rolloutState ? (
                          <Badge tone={d.rolloutState === 'COMPLETED' ? 'success' : 'warn'}>{d.rolloutState}</Badge>
                        ) : (
                          <span className="muted">—</span>
                        )}
                        {d.rolloutStateReason && (
                          <div className="muted" style={{ fontSize: 12 }}>{d.rolloutStateReason}</div>
                        )}
                      </td>
                      <td className="mono">{taskDefLabel(d.taskDefinition)}</td>
                      <td className="num-cell">{d.desiredCount}</td>
                      <td className="num-cell">{d.runningCount}</td>
                      <td className="num-cell">{d.pendingCount}</td>
                      <td className="num-cell">{d.failedTasks}</td>
                      <td>{formatIsoDate(d.updatedAt || d.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {!loading && !error && service && tab === 'events' && (
        <div className="card card-pad">
          <h3 className="card-title" style={{ marginBottom: 12 }}>Events</h3>
          {service.events.length === 0 ? (
            <EmptyState title="No events" description="Service events record scheduling and deployment activity." />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th style={{ width: 190 }}>Time</th><th>Message</th></tr>
                </thead>
                <tbody>
                  {service.events.map((e) => (
                    <tr key={e.id}>
                      <td>{formatIsoDate(e.createdAt)}</td>
                      <td className="mono" style={{ whiteSpace: 'pre-wrap' }}>{e.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {!loading && !error && service && tab === 'tasks' && (
        <div className="card card-pad">
          <div className="card-title-row" style={{ marginBottom: 12 }}>
            <h3 className="card-title">Tasks</h3>
            <span className="muted" style={{ fontSize: 12.5 }}>{tasks.length} task{tasks.length === 1 ? '' : 's'}</span>
          </div>
          {tasks.length === 0 ? (
            <EmptyState icon={<Container size={28} />} title="No tasks" description="The service has no tasks in this cluster." />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Task ID</th>
                    <th>Task definition</th>
                    <th>Last status</th>
                    <th>Health</th>
                    <th>Started</th>
                    <th>Containers</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((t) => (
                    <tr key={t.taskArn}>
                      <td className="mono">{shortArn(t.taskArn)}</td>
                      <td className="mono">{taskDefLabel(t.taskDefinitionArn)}</td>
                      <td><TaskStatusBadge status={t.lastStatus} /></td>
                      <td>
                        {t.healthStatus ? (
                          <Badge tone={t.healthStatus === 'HEALTHY' ? 'success' : 'warn'}>{t.healthStatus}</Badge>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>{formatIsoDate(t.startedAt || t.createdAt)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {t.containers.map((c) => <Badge key={c.name}>{c.name}</Badge>)}
                          {t.containers.length === 0 && <span className="muted">—</span>}
                        </div>
                      </td>
                      <td>
                        <div className="row-actions">
                          <Button variant="ghost" size="sm" onClick={() => setTaskDetail(t)}>Details</Button>
                          {(t.lastStatus === 'RUNNING' || t.lastStatus === 'PENDING') && (
                            <IconButton className="danger" title="Stop task" onClick={() => setStopTarget(t)}>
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
        </div>
      )}

      {!loading && !error && service && tab === 'tags' && (
        <ServiceTags service={service} onChanged={() => void load()} />
      )}

      {/* ---------------------------------------------------- update modal */}
      <Modal
        open={updateOpen}
        title="Update service"
        subtitle={`Adjust how ${svcName} runs in ${clusterName}.`}
        onClose={() => setUpdateOpen(false)}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setUpdateOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleUpdate()} loading={busy} disabled={desiredCount < 0}>
              Update service
            </Button>
          </>
        }
      >
        {modalError && <div className="inline-error">{modalError}</div>}
        <div className="form-grid">
          <Field label="Desired tasks" hint="Number of tasks the service keeps running.">
            <TextInput
              type="number"
              min={0}
              value={desiredCount}
              onChange={(e) => setDesiredCount(Math.max(0, Number(e.target.value) || 0))}
            />
          </Field>
          <Field label="Task definition" hint="New revisions roll out and replace the current tasks.">
            <Select value={updateTaskDef} onChange={(e) => setUpdateTaskDef(e.target.value)}>
              {latestTaskDefs.length === 0 && <option value="">No task definitions</option>}
              {latestTaskDefs.map((td) => (
                <option key={td.taskDefinitionArn} value={td.taskDefinitionArn}>
                  {td.family}:{td.revision} — {td.containerDefinitions.map((c) => c.image).join(', ')}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Force new deployment" className="span-2" hint="Restarts tasks even if nothing changed.">
            <Select
              value={forceNewDeployment ? 'yes' : 'no'}
              onChange={(e) => setForceNewDeployment(e.target.value === 'yes')}
            >
              <option value="no">No</option>
              <option value="yes">Yes</option>
            </Select>
          </Field>
        </div>
      </Modal>

      {/* ------------------------------------------------------ task details */}
      <Modal
        open={!!taskDetail}
        title={taskDetail ? `Task ${shortArn(taskDetail.taskArn)}` : 'Task details'}
        onClose={() => setTaskDetail(null)}
        wide
      >
        {taskDetail && (
          <div className="prop-stack">
            <dl className="kv-grid">
              <KeyValue label="Task ARN" mono>{taskDetail.taskArn}</KeyValue>
              <KeyValue label="Task definition" mono>{taskDetail.taskDefinitionArn}</KeyValue>
              <KeyValue label="Last status"><TaskStatusBadge status={taskDetail.lastStatus} /></KeyValue>
              <KeyValue label="Desired status">{taskDetail.desiredStatus || '—'}</KeyValue>
              <KeyValue label="Launch type">{taskDetail.launchType || '—'}</KeyValue>
              <KeyValue label="CPU / memory">{taskDetail.cpu || '—'} / {taskDetail.memory || '—'} MiB</KeyValue>
              <KeyValue label="Started">{formatIsoDate(taskDetail.startedAt)}</KeyValue>
              <KeyValue label="Stopped">{taskDetail.stoppedAt ? formatIsoDate(taskDetail.stoppedAt) : '—'}</KeyValue>
              <KeyValue label="Stopped reason">{taskDetail.stoppedReason || '—'}</KeyValue>
              <KeyValue label="Group" mono>{taskDetail.group || '—'}</KeyValue>
            </dl>
            <div>
              <h3 className="card-title" style={{ marginBottom: 8 }}>Containers</h3>
              {taskDetail.containers.length === 0 ? (
                <div className="muted" style={{ fontSize: 13 }}>No container details reported.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr><th>Name</th><th>Image</th><th>Last status</th><th>Health</th><th>Exit code</th></tr>
                    </thead>
                    <tbody>
                      {taskDetail.containers.map((c) => (
                        <tr key={c.name}>
                          <td>{c.name}</td>
                          <td className="mono">{c.image}</td>
                          <td><Badge>{c.lastStatus || '—'}</Badge></td>
                          <td>{c.healthStatus || '—'}</td>
                          <td>{c.exitCode ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!stopTarget}
        title="Stop task?"
        message={<>Stop task <strong>{stopTarget ? shortArn(stopTarget.taskArn) : ''}</strong>? The service starts a replacement task to keep its desired count.</>}
        confirmLabel="Stop task"
        loading={busy}
        onConfirm={() => void handleStopTask()}
        onClose={() => setStopTarget(null)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete service?"
        message={<>Delete service <strong>{svcName}</strong>? Its tasks are stopped and the service cannot be recovered.</>}
        confirmLabel="Delete service"
        loading={busy}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}

function ServiceTags({ service, onChanged }: { service: EcsService; onChanged: () => void }) {
  const { toast } = useToast();
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const entries = Object.entries(service.tags);

  const addTag = async () => {
    if (!key.trim() || !service.serviceArn) return;
    setBusy(true);
    try {
      await ecsApi.tagResource(service.serviceArn, { [key.trim()]: value });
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
    if (!service.serviceArn) return;
    setBusy(true);
    try {
      await ecsApi.untagResource(service.serviceArn, [tagKey]);
      toast('success', 'Tag removed', tagKey);
      onChanged();
    } catch (err) {
      toast('error', 'Failed to remove tag', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card card-pad">
      <h3 className="card-title" style={{ marginBottom: 6 }}>Tags</h3>
      <p className="card-subtitle" style={{ marginBottom: 12 }}>Tags help you organize and identify this service.</p>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginBottom: 16, flexWrap: 'wrap' }}>
        <Field label="Key">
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
        <EmptyState title="No tags" description="Add tags to organize this service." />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Key</th><th>Value</th><th style={{ textAlign: 'right' }}>Actions</th></tr>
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
