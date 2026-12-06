import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Boxes,
  Container,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Server,
  Tags as TagsIcon,
  Trash2,
} from 'lucide-react';
import {
  ecsApi,
  type EcsCluster,
  type EcsContainerInstance,
  type EcsService,
  type EcsTask,
  type EcsTaskDefinition,
} from '../../lib/ecsApi';
import { ec2Api, type Ec2SecurityGroup, type Ec2Subnet } from '../../lib/ec2Api';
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
  Toggle,
  type TabDef,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ArnText } from '../sns/SnsUi';
import {
  ClusterStatusBadge,
  ServiceStatusBadge,
  TaskDefinitionStatusBadge,
  TaskStatusBadge,
  shortArn,
  taskDefLabel,
} from './EcsUi';

const TABS: TabDef[] = [
  { id: 'services', label: 'Services', icon: <Layers size={14} /> },
  { id: 'tasks', label: 'Tasks', icon: <Container size={14} /> },
  { id: 'instances', label: 'Container instances', icon: <Server size={14} /> },
  { id: 'details', label: 'Details', icon: <Boxes size={14} /> },
  { id: 'tags', label: 'Tags', icon: <TagsIcon size={14} /> },
];

export function ClusterDetailPage() {
  const { name } = useParams<{ name: string }>();
  const clusterName = name ?? '';
  const navigate = useNavigate();
  const { toast } = useToast();

  const [clusters, setClusters] = useState<EcsCluster[]>([]);
  const [services, setServices] = useState<EcsService[]>([]);
  const [tasks, setTasks] = useState<EcsTask[]>([]);
  const [instances, setInstances] = useState<EcsContainerInstance[]>([]);
  const [taskDefs, setTaskDefs] = useState<EcsTaskDefinition[]>([]);
  const [subnets, setSubnets] = useState<Ec2Subnet[]>([]);
  const [securityGroups, setSecurityGroups] = useState<Ec2SecurityGroup[]>([]);
  const [tab, setTab] = useState('services');

  const [createServiceOpen, setCreateServiceOpen] = useState(false);
  const [runTaskOpen, setRunTaskOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [taskDetail, setTaskDetail] = useState<EcsTask | null>(null);
  const [stopTarget, setStopTarget] = useState<EcsTask | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');

  const [serviceName, setServiceName] = useState('');
  const [serviceTaskDef, setServiceTaskDef] = useState('');
  const [serviceLaunchType, setServiceLaunchType] = useState('FARGATE');
  const [serviceDesired, setServiceDesired] = useState(1);
  const [platformVersion, setPlatformVersion] = useState('LATEST');
  const [subnetIds, setSubnetIds] = useState<string[]>([]);
  const [sgIds, setSgIds] = useState<string[]>([]);
  const [assignPublicIp, setAssignPublicIp] = useState(false);

  const [runTaskDef, setRunTaskDef] = useState('');
  const [runCount, setRunCount] = useState(1);
  const [runLaunchType, setRunLaunchType] = useState('FARGATE');
  const [runSubnetIds, setRunSubnetIds] = useState<string[]>([]);
  const [runSgIds, setRunSgIds] = useState<string[]>([]);
  const [runAssignPublicIp, setRunAssignPublicIp] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const [clusterRes, svcRes, taskRes, instRes, tdRes, subnetRes, sgRes] = await Promise.all([
      ecsApi.listClusters(),
      ecsApi.listServices(clusterName),
      ecsApi.listTasks(clusterName),
      ecsApi.listContainerInstances(clusterName),
      ecsApi.listTaskDefinitions(),
      ec2Api.listSubnets(),
      ec2Api.listSecurityGroups(),
    ]);
    setClusters(clusterRes.clusters);
    setServices(svcRes.services);
    setTasks(taskRes.tasks);
    setInstances(instRes.containerInstances);
    setTaskDefs(tdRes.taskDefinitions);
    setSubnets(subnetRes.subnets);
    setSecurityGroups(sgRes.securityGroups);
  }, [clusterName]);

  const cluster = useMemo(
    () => clusters.find((c) => c.clusterName === clusterName || c.clusterArn === clusterName),
    [clusters, clusterName],
  );

  const latestTaskDefs = useMemo(() => {
    const byFamily = new Map<string, EcsTaskDefinition>();
    for (const td of taskDefs) {
      const current = byFamily.get(td.family);
      if (!current || td.revision > current.revision) byFamily.set(td.family, td);
    }
    return Array.from(byFamily.values()).sort((a, b) => a.family.localeCompare(b.family));
  }, [taskDefs]);

  const defaultSubnets = useMemo(() => {
    const preferred = subnets.find((s) => s.defaultForAz) ?? subnets[0];
    return preferred ? [preferred.subnetId] : [];
  }, [subnets]);

  const defaultSgIds = useMemo(() => {
    const preferred = securityGroups.find((g) => g.groupName === 'default');
    return preferred ? [preferred.groupId] : [];
  }, [securityGroups]);

  const openCreateService = () => {
    const first = latestTaskDefs[0];
    setModalError('');
    setServiceName('');
    setServiceTaskDef(first?.taskDefinitionArn ?? '');
    setServiceLaunchType(first?.requiresCompatibilities.includes('EC2') && !first?.requiresCompatibilities.includes('FARGATE') ? 'EC2' : 'FARGATE');
    setServiceDesired(1);
    setPlatformVersion('LATEST');
    setSubnetIds(defaultSubnets);
    setSgIds(defaultSgIds);
    setAssignPublicIp(false);
    setCreateServiceOpen(true);
  };

  const openRunTask = () => {
    const first = latestTaskDefs[0];
    setModalError('');
    setRunTaskDef(first?.taskDefinitionArn ?? '');
    setRunLaunchType(first?.requiresCompatibilities.includes('EC2') && !first?.requiresCompatibilities.includes('FARGATE') ? 'EC2' : 'FARGATE');
    setRunCount(1);
    setRunSubnetIds(defaultSubnets);
    setRunSgIds(defaultSgIds);
    setRunAssignPublicIp(false);
    setRunTaskOpen(true);
  };

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const handleCreateService = async () => {
    setBusy(true);
    setModalError('');
    try {
      if (serviceLaunchType === 'FARGATE' && subnetIds.length === 0) {
        throw new Error('Fargate services need at least one subnet.');
      }
      const res = await ecsApi.createService({
        cluster: clusterName,
        serviceName,
        taskDefinition: serviceTaskDef,
        desiredCount: serviceDesired,
        launchType: serviceLaunchType,
        platformVersion: serviceLaunchType === 'FARGATE' ? platformVersion : undefined,
        subnets: serviceLaunchType === 'FARGATE' ? subnetIds : undefined,
        securityGroups: serviceLaunchType === 'FARGATE' ? sgIds : undefined,
        assignPublicIp: serviceLaunchType === 'FARGATE' ? assignPublicIp : undefined,
      });
      toast('success', 'Service created', res.serviceName);
      setCreateServiceOpen(false);
      await load();
      navigate(`/ecs/clusters/${encodeURIComponent(clusterName)}/services/${encodeURIComponent(res.serviceName)}`);
    } catch (err) {
      setModalError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRunTask = async () => {
    setBusy(true);
    setModalError('');
    try {
      if (runLaunchType === 'FARGATE' && runSubnetIds.length === 0) {
        throw new Error('Fargate tasks need at least one subnet.');
      }
      const res = await ecsApi.runTask({
        cluster: clusterName,
        taskDefinition: runTaskDef,
        count: runCount,
        launchType: runLaunchType,
        subnets: runLaunchType === 'FARGATE' ? runSubnetIds : undefined,
        securityGroups: runLaunchType === 'FARGATE' ? runSgIds : undefined,
        assignPublicIp: runLaunchType === 'FARGATE' ? runAssignPublicIp : undefined,
      });
      toast('success', 'Task started', `${res.taskArns.length} task(s) launched.`);
      setRunTaskOpen(false);
      setTab('tasks');
      await load();
    } catch (err) {
      setModalError(errorMessage(err));
    } finally {
      setBusy(false);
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

  const handleDeleteCluster = async () => {
    setBusy(true);
    try {
      await ecsApi.deleteCluster(cluster?.clusterName || clusterName);
      toast('success', 'Cluster deleted', clusterName);
      navigate('/ecs');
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
        <Link to="/ecs">ECS</Link>
        <span className="sep">/</span>
        <Link to="/ecs">Clusters</Link>
        <span className="sep">/</span>
        <span>{clusterName}</span>
      </div>

      <div className="detail-header-card">
        <div style={{ minWidth: 0 }}>
          <div className="detail-title-row">
            <h1 className="detail-name">{clusterName}</h1>
            {cluster && <ClusterStatusBadge status={cluster.status} />}
            <Badge>{services.length} service{services.length === 1 ? '' : 's'}</Badge>
          </div>
          <div className="detail-meta">
            <span><ArnText arn={cluster?.clusterArn} /></span>
          </div>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" onClick={openCreateService} disabled={latestTaskDefs.length === 0}>
            <Plus size={14} /> Create service
          </Button>
          <Button variant="secondary" onClick={openRunTask} disabled={latestTaskDefs.length === 0}>
            <Play size={14} /> Run task
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={14} /> Delete
          </Button>
        </div>
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {loading && <div className="table-wrap"><SkeletonRows rows={7} /></div>}
      {!loading && error && <div className="card"><ErrorState message={error} onRetry={() => void load()} /></div>}

      {!loading && !error && tab === 'services' && (
        <div className="prop-stack">
          <div className="stats-row">
            <Stat label="Services" value={services.length} icon={<Layers size={17} />} />
            <Stat label="Running tasks" value={tasks.filter((t) => t.lastStatus === 'RUNNING').length} icon={<Play size={17} />} />
            <Stat label="Pending tasks" value={tasks.filter((t) => t.lastStatus === 'PENDING').length} icon={<Container size={17} />} />
            <Stat label="Container instances" value={instances.length} icon={<Server size={17} />} />
          </div>

          <div className="card card-pad">
            <div className="card-title-row" style={{ marginBottom: 12 }}>
              <h3 className="card-title">Services</h3>
              <span style={{ flex: 1 }} />
              <Button variant="secondary" size="sm" onClick={openCreateService} disabled={latestTaskDefs.length === 0}>
                <Plus size={13} /> Create
              </Button>
            </div>
            {latestTaskDefs.length === 0 && (
              <div className="inline-info" style={{ marginBottom: 12 }}>
                Register a task definition first — services and tasks need one. Go to <Link to="/ecs/task-definitions" className="text-info">Task definitions</Link>.
              </div>
            )}
            {services.length === 0 ? (
              <EmptyState
                icon={<Layers size={28} />}
                title="No services"
                description="A service keeps a specified number of tasks running in this cluster."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Service name</th>
                      <th>Status</th>
                      <th className="num-cell">Desired</th>
                      <th className="num-cell">Running</th>
                      <th className="num-cell">Pending</th>
                      <th>Launch type</th>
                      <th>Task definition</th>
                      <th>Deployments</th>
                    </tr>
                  </thead>
                  <tbody>
                    {services.map((s) => (
                      <tr key={s.serviceArn}>
                        <td
                          className="queue-name-cell"
                          onClick={() => navigate(`/ecs/clusters/${encodeURIComponent(clusterName)}/services/${encodeURIComponent(s.serviceName)}`)}
                        >
                          <div className="qname">{s.serviceName}</div>
                          <div className="qurl mono">{shortArn(s.serviceArn)}</div>
                        </td>
                        <td><ServiceStatusBadge status={s.status} /></td>
                        <td className="num-cell">{s.desiredCount}</td>
                        <td className="num-cell">{s.runningCount}</td>
                        <td className="num-cell">{s.pendingCount}</td>
                        <td>{s.launchType || '—'}</td>
                        <td className="mono">{taskDefLabel(s.taskDefinition)}</td>
                        <td>
                          {s.deployments.slice(0, 2).map((d) => (
                            <Badge key={d.id} tone={d.status === 'PRIMARY' ? 'success' : undefined}>
                              {d.status} · {d.runningCount}/{d.desiredCount}
                            </Badge>
                          ))}
                          {s.deployments.length === 0 && <span className="muted">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {!loading && !error && tab === 'tasks' && (
        <div className="card card-pad">
          <div className="card-title-row" style={{ marginBottom: 12 }}>
            <h3 className="card-title">Tasks</h3>
            <span className="muted" style={{ fontSize: 12.5 }}>{tasks.length} task{tasks.length === 1 ? '' : 's'}</span>
            <span style={{ flex: 1 }} />
            <Button variant="secondary" size="sm" onClick={openRunTask} disabled={latestTaskDefs.length === 0}>
              <Play size={13} /> Run task
            </Button>
          </div>
          {tasks.length === 0 ? (
            <EmptyState icon={<Container size={28} />} title="No tasks" description="Run a task to start a container in this cluster." />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Task ID</th>
                    <th>Task definition</th>
                    <th>Last status</th>
                    <th>Health</th>
                    <th>Launch type</th>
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
                      <td>{t.healthStatus ? <Badge tone={t.healthStatus === 'HEALTHY' ? 'success' : 'warn'}>{t.healthStatus}</Badge> : <span className="muted">—</span>}</td>
                      <td>{t.launchType || '—'}</td>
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

      {!loading && !error && tab === 'instances' && (
        <div className="card card-pad">
          <h3 className="card-title" style={{ marginBottom: 12 }}>Container instances</h3>
          {instances.length === 0 ? (
            <EmptyState
              icon={<Server size={28} />}
              title="No container instances"
              description="Register EC2 instances with the cluster agent to run EC2-launch-type tasks. Fargate tasks do not need container instances."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>EC2 instance ID</th>
                    <th>Status</th>
                    <th>Agent connected</th>
                    <th className="num-cell">Running tasks</th>
                    <th className="num-cell">Pending tasks</th>
                    <th className="num-cell">CPU remaining</th>
                    <th className="num-cell">Memory remaining</th>
                    <th>Registered</th>
                  </tr>
                </thead>
                <tbody>
                  {instances.map((ci) => (
                    <tr key={ci.containerInstanceArn}>
                      <td className="mono">{ci.ec2InstanceId || shortArn(ci.containerInstanceArn)}</td>
                      <td><Badge tone={ci.status === 'ACTIVE' ? 'success' : undefined}>{ci.status}</Badge></td>
                      <td>{ci.agentConnected ? <Badge tone="success">Yes</Badge> : <Badge tone="dlq">No</Badge>}</td>
                      <td className="num-cell">{ci.runningTasksCount}</td>
                      <td className="num-cell">{ci.pendingTasksCount}</td>
                      <td className="num-cell">{ci.remainingCpu}</td>
                      <td className="num-cell">{ci.remainingMemory} MiB</td>
                      <td>{formatIsoDate(ci.registeredAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {!loading && !error && tab === 'details' && cluster && (
        <div className="prop-stack">
          <div className="stats-row">
            <Stat label="Active services" value={cluster.activeServicesCount} icon={<Layers size={17} />} />
            <Stat label="Running tasks" value={cluster.runningTasksCount} icon={<Play size={17} />} />
            <Stat label="Pending tasks" value={cluster.pendingTasksCount} icon={<Container size={17} />} />
            <Stat label="Container instances" value={cluster.registeredContainerInstancesCount} icon={<Server size={17} />} />
          </div>
          <div className="card card-pad">
            <h3 className="card-title" style={{ marginBottom: 14 }}>Cluster configuration</h3>
            <dl className="kv-grid">
              <KeyValue label="Cluster name">{cluster.clusterName}</KeyValue>
              <KeyValue label="Cluster ARN" mono><ArnText arn={cluster.clusterArn} /></KeyValue>
              <KeyValue label="Status"><ClusterStatusBadge status={cluster.status} /></KeyValue>
              <KeyValue label="Active services">{cluster.activeServicesCount}</KeyValue>
              <KeyValue label="Running tasks">{cluster.runningTasksCount}</KeyValue>
              <KeyValue label="Pending tasks">{cluster.pendingTasksCount}</KeyValue>
              <KeyValue label="Container instances">{cluster.registeredContainerInstancesCount}</KeyValue>
              <KeyValue label="Capacity providers">{cluster.capacityProviders.length ? cluster.capacityProviders.join(', ') : '—'}</KeyValue>
            </dl>
          </div>
        </div>
      )}

      {!loading && !error && tab === 'tags' && cluster && (
        <ClusterTags cluster={cluster} onChanged={() => void load()} />
      )}

      {/* ---------------------------------------------------- create service */}
      <Modal
        open={createServiceOpen}
        title="Create service"
        subtitle={`Deploy and keep tasks running in ${clusterName}.`}
        onClose={() => setCreateServiceOpen(false)}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateServiceOpen(false)} disabled={busy}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => void handleCreateService()}
              loading={busy}
              disabled={!serviceName.trim() || !serviceTaskDef}
            >
              Create service
            </Button>
          </>
        }
      >
        {modalError && <div className="inline-error">{modalError}</div>}
        <div className="form-grid">
          <Field label="Service name" hint="Unique within this cluster.">
            <TextInput value={serviceName} onChange={(e) => setServiceName(e.target.value)} placeholder="web-service" />
          </Field>
          <Field label="Desired tasks" hint="Number of tasks the service keeps running.">
            <TextInput type="number" min={0} value={serviceDesired} onChange={(e) => setServiceDesired(Math.max(0, Number(e.target.value) || 0))} />
          </Field>
          <Field label="Task definition" className="span-2">
            <Select value={serviceTaskDef} onChange={(e) => setServiceTaskDef(e.target.value)}>
              {latestTaskDefs.length === 0 && <option value="">No task definitions</option>}
              {latestTaskDefs.map((td) => (
                <option key={td.taskDefinitionArn} value={td.taskDefinitionArn}>
                  {td.family}:{td.revision} — {td.containerDefinitions.length} container(s) [{td.requiresCompatibilities.join(', ') || 'no compatibility'}]
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Launch type">
            <Select value={serviceLaunchType} onChange={(e) => setServiceLaunchType(e.target.value)}>
              <option value="FARGATE">FARGATE</option>
              <option value="EC2">EC2</option>
            </Select>
          </Field>
          {serviceLaunchType === 'FARGATE' && (
            <Field label="Platform version">
              <Select value={platformVersion} onChange={(e) => setPlatformVersion(e.target.value)}>
                <option value="LATEST">LATEST</option>
                <option value="1.4.0">1.4.0</option>
                <option value="1.3.0">1.3.0</option>
              </Select>
            </Field>
          )}
        </div>

        {serviceLaunchType === 'FARGATE' && (
          <>
            <Field label="Subnets" hint="At least one subnet in the cluster's VPC.">
              <CheckList
                items={subnets.map((s) => ({ id: s.subnetId, label: s.subnetId, sub: `${s.availabilityZone} · ${s.cidrBlock}` }))}
                selected={subnetIds}
                onToggle={(id) => setSubnetIds((prev) => toggle(prev, id))}
                empty="No subnets found."
              />
            </Field>
            <Field label="Security groups" hint="Optional. Controls traffic to the service's tasks.">
              <CheckList
                items={securityGroups.map((g) => ({ id: g.groupId, label: g.groupName, sub: g.groupId }))}
                selected={sgIds}
                onToggle={(id) => setSgIds((prev) => toggle(prev, id))}
                empty="No security groups found."
              />
            </Field>
            <Field label="Public IP" hint="Assign a public IP to the tasks' network interfaces.">
              <Toggle checked={assignPublicIp} onChange={setAssignPublicIp} label="Assign public IP" />
            </Field>
          </>
        )}
      </Modal>

      {/* --------------------------------------------------------- run task */}
      <Modal
        open={runTaskOpen}
        title="Run task"
        subtitle={`Start a one-off task in ${clusterName}.`}
        onClose={() => setRunTaskOpen(false)}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setRunTaskOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleRunTask()} loading={busy} disabled={!runTaskDef}>Run task</Button>
          </>
        }
      >
        {modalError && <div className="inline-error">{modalError}</div>}
        <div className="form-grid">
          <Field label="Task definition" className="span-2">
            <Select value={runTaskDef} onChange={(e) => setRunTaskDef(e.target.value)}>
              {latestTaskDefs.length === 0 && <option value="">No task definitions</option>}
              {latestTaskDefs.map((td) => (
                <option key={td.taskDefinitionArn} value={td.taskDefinitionArn}>
                  {td.family}:{td.revision} — {td.containerDefinitions.map((c) => c.image).join(', ')}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Number of tasks">
            <TextInput type="number" min={1} value={runCount} onChange={(e) => setRunCount(Math.max(1, Number(e.target.value) || 1))} />
          </Field>
          <Field label="Launch type">
            <Select value={runLaunchType} onChange={(e) => setRunLaunchType(e.target.value)}>
              <option value="FARGATE">FARGATE</option>
              <option value="EC2">EC2</option>
            </Select>
          </Field>
        </div>
        {runLaunchType === 'FARGATE' && (
          <>
            <Field label="Subnets">
              <CheckList
                items={subnets.map((s) => ({ id: s.subnetId, label: s.subnetId, sub: `${s.availabilityZone} · ${s.cidrBlock}` }))}
                selected={runSubnetIds}
                onToggle={(id) => setRunSubnetIds((prev) => toggle(prev, id))}
                empty="No subnets found."
              />
            </Field>
            <Field label="Security groups">
              <CheckList
                items={securityGroups.map((g) => ({ id: g.groupId, label: g.groupName, sub: g.groupId }))}
                selected={runSgIds}
                onToggle={(id) => setRunSgIds((prev) => toggle(prev, id))}
                empty="No security groups found."
              />
            </Field>
            <Field label="Public IP">
              <Toggle checked={runAssignPublicIp} onChange={setRunAssignPublicIp} label="Assign public IP" />
            </Field>
          </>
        )}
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
                      <tr>
                        <th>Name</th>
                        <th>Image</th>
                        <th>Last status</th>
                        <th>Health</th>
                        <th>Exit code</th>
                      </tr>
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
        message={<>Stop task <strong>{stopTarget ? shortArn(stopTarget.taskArn) : ''}</strong>? The container is stopped and the task cannot be restarted.</>}
        confirmLabel="Stop task"
        loading={busy}
        onConfirm={() => void handleStopTask()}
        onClose={() => setStopTarget(null)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete cluster?"
        message={<>Delete cluster <strong>{clusterName}</strong>? All services and tasks must be removed first.</>}
        confirmLabel="Delete cluster"
        loading={busy}
        onConfirm={() => void handleDeleteCluster()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}

// ------------------------------------------------------------ sub-components

function CheckList({
  items,
  selected,
  onToggle,
  empty,
}: {
  items: { id: string; label: string; sub?: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  empty: string;
}) {
  if (items.length === 0) return <span className="muted" style={{ fontSize: 13 }}>{empty}</span>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 180, overflowY: 'auto' }}>
      {items.map((item) => (
        <label key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <input type="checkbox" checked={selected.includes(item.id)} onChange={() => onToggle(item.id)} />
          <span className="mono">{item.label}</span>
          {item.sub && <span className="muted">{item.sub}</span>}
        </label>
      ))}
    </div>
  );
}

function ClusterTags({ cluster, onChanged }: { cluster: EcsCluster; onChanged: () => void }) {
  const { toast } = useToast();
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const entries = Object.entries(cluster.tags);

  const addTag = async () => {
    if (!key.trim() || !cluster.clusterArn) return;
    setBusy(true);
    try {
      await ecsApi.tagResource(cluster.clusterArn, { [key.trim()]: value });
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
    if (!cluster.clusterArn) return;
    setBusy(true);
    try {
      await ecsApi.untagResource(cluster.clusterArn, [tagKey]);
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
      <h3 className="card-title" style={{ marginBottom: 12 }}>Tags</h3>
      <p className="card-subtitle" style={{ marginBottom: 12 }}>Tags help you organize and identify this cluster.</p>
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
        <EmptyState title="No tags" description="Add tags to organize this cluster." />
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
      <div className="muted" style={{ marginTop: 10, fontSize: 12 }}>
        Task definition statuses use <TaskDefinitionStatusBadge status="ACTIVE" /> when active.
      </div>
    </div>
  );
}
