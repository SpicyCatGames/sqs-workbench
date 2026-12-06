import {
  ECSClient,
  type ECSClientConfig,
  type ContainerDefinition,
  type KeyValuePair,
  type TaskDefinition,
  CreateClusterCommand,
  CreateServiceCommand,
  DeleteClusterCommand,
  DeleteServiceCommand,
  DeregisterTaskDefinitionCommand,
  DescribeClustersCommand,
  DescribeContainerInstancesCommand,
  DescribeServicesCommand,
  DescribeTaskDefinitionCommand,
  DescribeTasksCommand,
  ListClustersCommand,
  ListContainerInstancesCommand,
  ListServicesCommand,
  ListTagsForResourceCommand,
  ListTaskDefinitionsCommand,
  ListTasksCommand,
  RegisterTaskDefinitionCommand,
  RunTaskCommand,
  StopTaskCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateServiceCommand,
} from '@aws-sdk/client-ecs';
import { ApiRequestError, toApiError } from './api';
import { loadSettings } from './settingsStore';

// ------------------------------------------------------------------ types

export interface EcsCluster {
  clusterName: string;
  clusterArn: string;
  status: string;
  runningTasksCount: number;
  pendingTasksCount: number;
  activeServicesCount: number;
  registeredContainerInstancesCount: number;
  capacityProviders: string[];
  tags: Record<string, string>;
}

export interface EcsDeployment {
  id: string;
  status: string;
  taskDefinition: string;
  desiredCount: number;
  pendingCount: number;
  runningCount: number;
  failedTasks: number;
  createdAt: string;
  updatedAt: string;
  rolloutState?: string;
  rolloutStateReason?: string;
}

export interface EcsServiceEvent {
  id: string;
  createdAt: string;
  message: string;
}

export interface EcsService {
  serviceName: string;
  serviceArn: string;
  clusterArn: string;
  status: string;
  desiredCount: number;
  runningCount: number;
  pendingCount: number;
  launchType: string;
  schedulingStrategy: string;
  taskDefinition: string;
  platformVersion?: string;
  createdAt: string;
  deployments: EcsDeployment[];
  events: EcsServiceEvent[];
  loadBalancers: string[];
  subnets: string[];
  securityGroups: string[];
  assignPublicIp?: string;
  tags: Record<string, string>;
}

export interface EcsContainerState {
  name: string;
  image: string;
  lastStatus: string;
  healthStatus: string;
  exitCode?: number;
  reason?: string;
}

export interface EcsTask {
  taskArn: string;
  taskDefinitionArn: string;
  lastStatus: string;
  desiredStatus: string;
  healthStatus: string;
  cpu: string;
  memory: string;
  launchType: string;
  createdAt: string;
  startedAt: string;
  stoppedAt: string;
  stoppedReason: string;
  group: string;
  containers: EcsContainerState[];
}

export interface EcsPortMapping {
  containerPort?: number;
  hostPort?: number;
  protocol?: string;
  name?: string;
}

export interface EcsEnvVar {
  name: string;
  value: string;
}

export interface EcsContainerDef {
  name: string;
  image: string;
  cpu: number;
  memory: number;
  memoryReservation: number;
  essential: boolean;
  portMappings: EcsPortMapping[];
  environment: EcsEnvVar[];
  command: string[];
  entryPoint: string[];
  workingDirectory?: string;
  user?: string;
  privileged?: boolean;
  readonlyRootFilesystem?: boolean;
  logDriver?: string;
  logOptions: Record<string, string>;
  healthCheckCommand: string[];
  mountPoints: { sourceVolume: string; containerPath: string; readOnly?: boolean }[];
}

export interface EcsTaskDefinition {
  taskDefinitionArn: string;
  family: string;
  revision: number;
  status: string;
  networkMode?: string;
  requiresCompatibilities: string[];
  cpu?: string;
  memory?: string;
  executionRoleArn?: string;
  taskRoleArn?: string;
  containerDefinitions: EcsContainerDef[];
  volumes: string[];
  registeredAt: string;
  tags: Record<string, string>;
}

export interface EcsContainerInstance {
  containerInstanceArn: string;
  ec2InstanceId: string;
  status: string;
  statusReason: string;
  agentConnected: boolean;
  runningTasksCount: number;
  pendingTasksCount: number;
  registeredAt: string;
  remainingCpu: number;
  remainingMemory: number;
}

export interface EcsRegisterTaskDefinitionPayload {
  family: string;
  networkMode?: string;
  requiresCompatibilities?: string[];
  cpu?: string;
  memory?: string;
  executionRoleArn?: string;
  taskRoleArn?: string;
  containerDefinitions: EcsContainerDef[];
  volumes?: string[];
  tags?: Record<string, string>;
}

export interface EcsCreateServicePayload {
  cluster: string;
  serviceName: string;
  taskDefinition: string;
  desiredCount: number;
  launchType?: string;
  platformVersion?: string;
  subnets?: string[];
  securityGroups?: string[];
  assignPublicIp?: boolean;
  tags?: Record<string, string>;
}

// ---------------------------------------------------------------- client

let cachedClient: ECSClient | null = null;
let cachedClientKey = '';

function getEcsClient(): ECSClient {
  const s = loadSettings();
  const key = `${s.endpoint}|${s.region}|${s.accessKey}|${s.secretKey}`;
  if (cachedClient && cachedClientKey === key) return cachedClient;

  const config: ECSClientConfig = {
    region: s.region.trim() || 'us-east-1',
    credentials: {
      accessKeyId: s.accessKey.trim() || 'test',
      secretAccessKey: s.secretKey,
    },
  };
  const endpoint = s.endpoint.trim().replace(/\/+$/, '');
  if (endpoint) {
    config.endpoint = endpoint;
  }

  cachedClient = new ECSClient(config);
  cachedClientKey = key;
  return cachedClient;
}

// ---------------------------------------------------------------- helpers

function iso(value?: Date | number | string): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'number') {
    // ECS returns epoch seconds for registeredAt.
    return new Date(value < 1e12 ? value * 1000 : value).toISOString();
  }
  if (value instanceof Date) return value.toISOString();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
}

function tagsToRecord(tags?: { key?: string; value?: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of tags ?? []) {
    if (t.key) out[t.key] = t.value ?? '';
  }
  return out;
}

function tagsToList(tags?: Record<string, string>): { key: string; value: string }[] | undefined {
  if (!tags) return undefined;
  const entries = Object.entries(tags).filter(([k]) => k.trim());
  if (entries.length === 0) return undefined;
  return entries.map(([key, value]) => ({ key, value }));
}

async function chunks<T, R>(items: T[], size: number, fn: (chunk: T[]) => Promise<R[]>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await fn(items.slice(i, i + size))));
  }
  return out;
}

async function tagsFor(arn: string): Promise<Record<string, string>> {
  try {
    const resp = await getEcsClient().send(new ListTagsForResourceCommand({ resourceArn: arn }));
    return tagsToRecord(resp.tags);
  } catch {
    return {};
  }
}

// --------------------------------------------------------------- clusters

async function listClusters(): Promise<{ clusters: EcsCluster[] }> {
  try {
    const client = getEcsClient();
    const arns: string[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(new ListClustersCommand({ nextToken }));
      arns.push(...(resp.clusterArns ?? []));
      nextToken = resp.nextToken;
    } while (nextToken);

    if (arns.length === 0) return { clusters: [] };

    const described = await chunks(arns, 100, async (chunk) => {
      const resp = await client.send(new DescribeClustersCommand({ clusters: chunk }));
      return resp.clusters ?? [];
    });

    const clusters: EcsCluster[] = [];
    for (const c of described) {
      const clusterArn = c.clusterArn ?? '';
      clusters.push({
        clusterName: c.clusterName ?? '',
        clusterArn,
        status: c.status ?? '',
        runningTasksCount: c.runningTasksCount ?? 0,
        pendingTasksCount: c.pendingTasksCount ?? 0,
        activeServicesCount: c.activeServicesCount ?? 0,
        registeredContainerInstancesCount: c.registeredContainerInstancesCount ?? 0,
        capacityProviders: c.capacityProviders ?? [],
        tags: clusterArn ? await tagsFor(clusterArn) : {},
      });
    }
    return { clusters };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteCluster(cluster: string): Promise<{ ok: boolean }> {
  try {
    await getEcsClient().send(new DeleteClusterCommand({ cluster }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createCluster(name: string, tags?: Record<string, string>): Promise<{ clusterName: string }> {
  const clusterName = name.trim();
  if (!clusterName) {
    throw new ApiRequestError('Cluster name is required.', 'BadRequest', 400);
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(clusterName)) {
    throw new ApiRequestError('Cluster names can only contain letters, numbers, hyphens and underscores.', 'BadRequest', 400);
  }
  try {
    const resp = await getEcsClient().send(
      new CreateClusterCommand({ clusterName, tags: tagsToList(tags) }),
    );
    return { clusterName: resp.cluster?.clusterName ?? clusterName };
  } catch (err) {
    throw toApiError(err);
  }
}

async function tagResource(arn: string, tags: Record<string, string>): Promise<{ ok: boolean }> {
  const list = tagsToList(tags);
  if (!list) throw new ApiRequestError('At least one tag is required.', 'BadRequest', 400);
  try {
    await getEcsClient().send(new TagResourceCommand({ resourceArn: arn, tags: list }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function untagResource(arn: string, keys: string[]): Promise<{ ok: boolean }> {
  try {
    await getEcsClient().send(new UntagResourceCommand({ resourceArn: arn, tagKeys: keys }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// --------------------------------------------------------------- services

function mapService(s: {
  serviceName?: string;
  serviceArn?: string;
  clusterArn?: string;
  status?: string;
  desiredCount?: number;
  runningCount?: number;
  pendingCount?: number;
  launchType?: string;
  schedulingStrategy?: string;
  taskDefinition?: string;
  platformVersion?: string;
  createdAt?: Date;
  deployments?: {
    id?: string;
    status?: string;
    taskDefinition?: string;
    desiredCount?: number;
    pendingCount?: number;
    runningCount?: number;
    failedTasks?: number;
    createdAt?: Date;
    updatedAt?: Date;
    rolloutState?: string;
    rolloutStateReason?: string;
  }[];
  events?: { id?: string; createdAt?: Date; message?: string }[];
  loadBalancers?: { targetGroupArn?: string; loadBalancerName?: string; containerName?: string; containerPort?: number }[];
  networkConfiguration?: {
    awsvpcConfiguration?: { subnets?: string[]; securityGroups?: string[]; assignPublicIp?: string };
  };
}): EcsService {
  return {
    serviceName: s.serviceName ?? '',
    serviceArn: s.serviceArn ?? '',
    clusterArn: s.clusterArn ?? '',
    status: s.status ?? '',
    desiredCount: s.desiredCount ?? 0,
    runningCount: s.runningCount ?? 0,
    pendingCount: s.pendingCount ?? 0,
    launchType: s.launchType ?? '',
    schedulingStrategy: s.schedulingStrategy ?? '',
    taskDefinition: s.taskDefinition ?? '',
    platformVersion: s.platformVersion,
    createdAt: iso(s.createdAt),
    deployments: (s.deployments ?? []).map((d) => ({
      id: d.id ?? '',
      status: d.status ?? '',
      taskDefinition: d.taskDefinition ?? '',
      desiredCount: d.desiredCount ?? 0,
      pendingCount: d.pendingCount ?? 0,
      runningCount: d.runningCount ?? 0,
      failedTasks: d.failedTasks ?? 0,
      createdAt: iso(d.createdAt),
      updatedAt: iso(d.updatedAt),
      rolloutState: d.rolloutState,
      rolloutStateReason: d.rolloutStateReason,
    })),
    events: (s.events ?? []).map((e) => ({
      id: e.id ?? '',
      createdAt: iso(e.createdAt),
      message: e.message ?? '',
    })),
    loadBalancers: (s.loadBalancers ?? []).map(
      (l) => l.targetGroupArn || l.loadBalancerName || [l.containerName, l.containerPort].filter(Boolean).join(':'),
    ),
    subnets: s.networkConfiguration?.awsvpcConfiguration?.subnets ?? [],
    securityGroups: s.networkConfiguration?.awsvpcConfiguration?.securityGroups ?? [],
    assignPublicIp: s.networkConfiguration?.awsvpcConfiguration?.assignPublicIp,
    tags: {},
  };
}

async function listServices(cluster: string): Promise<{ services: EcsService[] }> {
  try {
    const client = getEcsClient();
    const arns: string[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(new ListServicesCommand({ cluster, nextToken }));
      arns.push(...(resp.serviceArns ?? []));
      nextToken = resp.nextToken;
    } while (nextToken);

    if (arns.length === 0) return { services: [] };

    const described = await chunks(arns, 10, async (chunk) => {
      const resp = await client.send(new DescribeServicesCommand({ cluster, services: chunk }));
      return resp.services ?? [];
    });

    const services = described.map((s) => mapService(s));
    for (const svc of services) {
      svc.tags = svc.serviceArn ? await tagsFor(svc.serviceArn) : {};
    }
    return { services };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getService(cluster: string, serviceName: string): Promise<EcsService> {
  try {
    const resp = await getEcsClient().send(
      new DescribeServicesCommand({ cluster, services: [serviceName] }),
    );
    const service = resp.services?.[0];
    if (!service) {
      throw new ApiRequestError(
        `Service ${serviceName} was not found in cluster ${cluster}.`,
        'ServiceNotFound',
        404,
      );
    }
    const mapped = mapService(service);
    if (mapped.serviceArn) mapped.tags = await tagsFor(mapped.serviceArn);
    return mapped;
  } catch (err) {
    throw toApiError(err);
  }
}

async function createService(payload: EcsCreateServicePayload): Promise<{ serviceName: string }> {
  if (!payload.cluster.trim()) throw new ApiRequestError('A cluster is required.', 'BadRequest', 400);
  if (!payload.serviceName.trim()) throw new ApiRequestError('Service name is required.', 'BadRequest', 400);
  if (!payload.taskDefinition.trim()) throw new ApiRequestError('A task definition is required.', 'BadRequest', 400);
  if (payload.desiredCount < 0) throw new ApiRequestError('Desired count cannot be negative.', 'BadRequest', 400);

  const launchType = payload.launchType || 'FARGATE';
  try {
    const resp = await getEcsClient().send(
      new CreateServiceCommand({
        cluster: payload.cluster,
        serviceName: payload.serviceName.trim(),
        taskDefinition: payload.taskDefinition,
        desiredCount: payload.desiredCount,
        launchType: launchType as never,
        platformVersion: launchType === 'FARGATE' ? payload.platformVersion || undefined : undefined,
        networkConfiguration:
          launchType === 'FARGATE' && payload.subnets?.length
            ? {
                awsvpcConfiguration: {
                  subnets: payload.subnets,
                  securityGroups: payload.securityGroups?.length ? payload.securityGroups : undefined,
                  assignPublicIp: payload.assignPublicIp ? 'ENABLED' : 'DISABLED',
                },
              }
            : undefined,
        tags: tagsToList(payload.tags),
      }),
    );
    return { serviceName: resp.service?.serviceName ?? payload.serviceName.trim() };
  } catch (err) {
    throw toApiError(err);
  }
}

async function updateService(
  cluster: string,
  service: string,
  patch: { desiredCount?: number; taskDefinition?: string; forceNewDeployment?: boolean },
): Promise<{ ok: boolean }> {
  try {
    await getEcsClient().send(
      new UpdateServiceCommand({
        cluster,
        service,
        desiredCount: patch.desiredCount,
        taskDefinition: patch.taskDefinition,
        forceNewDeployment: patch.forceNewDeployment,
      }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteService(cluster: string, service: string): Promise<{ ok: boolean }> {
  try {
    await getEcsClient().send(new DeleteServiceCommand({ cluster, service, force: true }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ------------------------------------------------------------------ tasks

function mapTask(t: {
  taskArn?: string;
  taskDefinitionArn?: string;
  lastStatus?: string;
  desiredStatus?: string;
  healthStatus?: string;
  cpu?: string;
  memory?: string;
  launchType?: string;
  createdAt?: Date;
  startedAt?: Date;
  stoppedAt?: Date;
  stoppedReason?: string;
  group?: string;
  containers?: {
    name?: string;
    image?: string;
    lastStatus?: string;
    healthStatus?: string;
    exitCode?: number;
    reason?: string;
  }[];
}): EcsTask {
  return {
    taskArn: t.taskArn ?? '',
    taskDefinitionArn: t.taskDefinitionArn ?? '',
    lastStatus: t.lastStatus ?? '',
    desiredStatus: t.desiredStatus ?? '',
    healthStatus: t.healthStatus ?? '',
    cpu: t.cpu ?? '',
    memory: t.memory ?? '',
    launchType: t.launchType ?? '',
    createdAt: iso(t.createdAt),
    startedAt: iso(t.startedAt),
    stoppedAt: iso(t.stoppedAt),
    stoppedReason: t.stoppedReason ?? '',
    group: t.group ?? '',
    containers: (t.containers ?? []).map((c) => ({
      name: c.name ?? '',
      image: c.image ?? '',
      lastStatus: c.lastStatus ?? '',
      healthStatus: c.healthStatus ?? '',
      exitCode: c.exitCode,
      reason: c.reason,
    })),
  };
}

async function listTasks(cluster: string, serviceName?: string): Promise<{ tasks: EcsTask[] }> {
  try {
    const client = getEcsClient();
    const arns: string[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(
        new ListTasksCommand({ cluster, serviceName: serviceName || undefined, nextToken }),
      );
      arns.push(...(resp.taskArns ?? []));
      nextToken = resp.nextToken;
    } while (nextToken);

    if (arns.length === 0) return { tasks: [] };

    const described = await chunks(arns, 100, async (chunk) => {
      const resp = await client.send(new DescribeTasksCommand({ cluster, tasks: chunk }));
      return resp.tasks ?? [];
    });
    return { tasks: described.map((t) => mapTask(t)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function runTask(payload: {
  cluster: string;
  taskDefinition: string;
  count: number;
  launchType?: string;
  subnets?: string[];
  securityGroups?: string[];
  assignPublicIp?: boolean;
}): Promise<{ taskArns: string[] }> {
  if (!payload.taskDefinition.trim()) throw new ApiRequestError('A task definition is required.', 'BadRequest', 400);
  const launchType = payload.launchType || 'FARGATE';
  try {
    const resp = await getEcsClient().send(
      new RunTaskCommand({
        cluster: payload.cluster,
        taskDefinition: payload.taskDefinition,
        count: payload.count,
        launchType: launchType as never,
        networkConfiguration:
          launchType === 'FARGATE' && payload.subnets?.length
            ? {
                awsvpcConfiguration: {
                  subnets: payload.subnets,
                  securityGroups: payload.securityGroups?.length ? payload.securityGroups : undefined,
                  assignPublicIp: payload.assignPublicIp ? 'ENABLED' : 'DISABLED',
                },
              }
            : undefined,
      }),
    );
    if (resp.failures?.length) {
      throw new ApiRequestError(resp.failures.map((f) => f.reason ?? 'Task failed to start').join('; '), 'TaskFailed', 400);
    }
    return { taskArns: (resp.tasks ?? []).map((t) => t.taskArn ?? '').filter(Boolean) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function stopTask(cluster: string, task: string, reason?: string): Promise<{ ok: boolean }> {
  try {
    await getEcsClient().send(new StopTaskCommand({ cluster, task, reason: reason?.trim() || undefined }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// --------------------------------------------------------- task definitions

function mapContainer(c: ContainerDefinition): EcsContainerDef {
  return {
    name: c.name ?? '',
    image: c.image ?? '',
    cpu: c.cpu ?? 0,
    memory: c.memory ?? 0,
    memoryReservation: c.memoryReservation ?? 0,
    essential: c.essential !== false,
    portMappings: (c.portMappings ?? []).map((p) => ({
      containerPort: p.containerPort,
      hostPort: p.hostPort,
      protocol: p.protocol,
      name: p.name,
    })),
    environment: (c.environment ?? []).map((e) => ({ name: e.name ?? '', value: e.value ?? '' })),
    command: c.command ?? [],
    entryPoint: c.entryPoint ?? [],
    workingDirectory: c.workingDirectory,
    user: c.user,
    privileged: c.privileged,
    readonlyRootFilesystem: c.readonlyRootFilesystem,
    logDriver: c.logConfiguration?.logDriver,
    logOptions: c.logConfiguration?.options ?? {},
    healthCheckCommand: c.healthCheck?.command ?? [],
    mountPoints: (c.mountPoints ?? []).map((m) => ({
      sourceVolume: m.sourceVolume ?? '',
      containerPath: m.containerPath ?? '',
      readOnly: m.readOnly,
    })),
  };
}

function toContainerDefinition(c: EcsContainerDef): ContainerDefinition {
  return {
    name: c.name.trim(),
    image: c.image.trim(),
    cpu: c.cpu || undefined,
    memory: c.memory || undefined,
    memoryReservation: c.memoryReservation || undefined,
    essential: c.essential,
    portMappings: c.portMappings.length
      ? c.portMappings.map((p) => ({
          containerPort: p.containerPort,
          hostPort: p.hostPort,
          protocol: p.protocol as never,
          name: p.name?.trim() || undefined,
        }))
      : undefined,
    environment: c.environment.length
      ? (c.environment.map((e) => ({ name: e.name, value: e.value })) as KeyValuePair[])
      : undefined,
    command: c.command.length ? c.command : undefined,
    entryPoint: c.entryPoint.length ? c.entryPoint : undefined,
    workingDirectory: c.workingDirectory?.trim() || undefined,
    user: c.user?.trim() || undefined,
    privileged: c.privileged,
    readonlyRootFilesystem: c.readonlyRootFilesystem,
    logConfiguration: c.logDriver
      ? { logDriver: c.logDriver as never, options: Object.keys(c.logOptions).length ? c.logOptions : undefined }
      : undefined,
    healthCheck: c.healthCheckCommand.length ? { command: c.healthCheckCommand } : undefined,
    mountPoints: c.mountPoints.length
      ? c.mountPoints.map((m) => ({
          sourceVolume: m.sourceVolume,
          containerPath: m.containerPath,
          readOnly: m.readOnly,
        }))
      : undefined,
  };
}

function mapTaskDefinition(t: TaskDefinition): EcsTaskDefinition {
  return {
    taskDefinitionArn: t.taskDefinitionArn ?? '',
    family: t.family ?? '',
    revision: t.revision ?? 0,
    status: t.status ?? '',
    networkMode: t.networkMode,
    requiresCompatibilities: (t.requiresCompatibilities ?? []) as string[],
    cpu: t.cpu,
    memory: t.memory,
    executionRoleArn: t.executionRoleArn,
    taskRoleArn: t.taskRoleArn,
    containerDefinitions: (t.containerDefinitions ?? []).map((c) => mapContainer(c)),
    volumes: (t.volumes ?? []).map((v) => v.name ?? '').filter(Boolean),
    registeredAt: iso(t.registeredAt),
    tags: {},
  };
}

async function listTaskDefinitions(): Promise<{ taskDefinitions: EcsTaskDefinition[] }> {
  try {
    const client = getEcsClient();
    const arns: string[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(new ListTaskDefinitionsCommand({ nextToken }));
      arns.push(...(resp.taskDefinitionArns ?? []));
      nextToken = resp.nextToken;
    } while (nextToken);

    if (arns.length === 0) return { taskDefinitions: [] };

    const described = await chunks(arns, 10, async (chunk) => {
      const resp = await Promise.all(
        chunk.map(async (arn) => {
          try {
            return (await client.send(new DescribeTaskDefinitionCommand({ taskDefinition: arn }))).taskDefinition;
          } catch {
            return undefined;
          }
        }),
      );
      return resp.filter((t): t is TaskDefinition => !!t);
    });

    return { taskDefinitions: described.map((t) => mapTaskDefinition(t)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getTaskDefinition(taskDefinition: string): Promise<EcsTaskDefinition> {
  try {
    const resp = await getEcsClient().send(new DescribeTaskDefinitionCommand({ taskDefinition }));
    const td = resp.taskDefinition;
    if (!td) {
      throw new ApiRequestError(`Task definition ${taskDefinition} was not found.`, 'ClientException', 404);
    }
    const mapped = mapTaskDefinition(td);
    const arn = resp.taskDefinition?.taskDefinitionArn;
    if (arn) mapped.tags = await tagsFor(arn);
    return mapped;
  } catch (err) {
    throw toApiError(err);
  }
}

async function registerTaskDefinition(payload: EcsRegisterTaskDefinitionPayload): Promise<{ taskDefinitionArn: string }> {
  if (!payload.family.trim()) throw new ApiRequestError('Task definition family is required.', 'BadRequest', 400);
  if (!/^[a-zA-Z0-9_-]+$/.test(payload.family.trim())) {
    throw new ApiRequestError('Family names can only contain letters, numbers, hyphens and underscores.', 'BadRequest', 400);
  }
  if (payload.containerDefinitions.length === 0) {
    throw new ApiRequestError('At least one container definition is required.', 'BadRequest', 400);
  }
  for (const c of payload.containerDefinitions) {
    if (!c.name.trim()) throw new ApiRequestError('Every container needs a name.', 'BadRequest', 400);
    if (!c.image.trim()) throw new ApiRequestError(`Container "${c.name}" needs an image.`, 'BadRequest', 400);
  }
  try {
    const resp = await getEcsClient().send(
      new RegisterTaskDefinitionCommand({
        family: payload.family.trim(),
        networkMode: payload.networkMode as never,
        requiresCompatibilities: payload.requiresCompatibilities as never,
        cpu: payload.cpu?.trim() || undefined,
        memory: payload.memory?.trim() || undefined,
        executionRoleArn: payload.executionRoleArn?.trim() || undefined,
        taskRoleArn: payload.taskRoleArn?.trim() || undefined,
        containerDefinitions: payload.containerDefinitions.map(toContainerDefinition),
        volumes: payload.volumes?.length
          ? payload.volumes.filter(Boolean).map((name) => ({ name }))
          : undefined,
        tags: tagsToList(payload.tags),
      }),
    );
    return { taskDefinitionArn: resp.taskDefinition?.taskDefinitionArn ?? '' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deregisterTaskDefinition(taskDefinition: string): Promise<{ ok: boolean }> {
  try {
    await getEcsClient().send(new DeregisterTaskDefinitionCommand({ taskDefinition }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ------------------------------------------------------ container instances

async function listContainerInstances(cluster: string): Promise<{ containerInstances: EcsContainerInstance[] }> {
  try {
    const client = getEcsClient();
    const arns: string[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(new ListContainerInstancesCommand({ cluster, nextToken }));
      arns.push(...(resp.containerInstanceArns ?? []));
      nextToken = resp.nextToken;
    } while (nextToken);

    if (arns.length === 0) return { containerInstances: [] };

    const described = await chunks(arns, 100, async (chunk) => {
      const resp = await client.send(new DescribeContainerInstancesCommand({ cluster, containerInstances: chunk }));
      return resp.containerInstances ?? [];
    });

    return {
      containerInstances: described.map((ci) => ({
        containerInstanceArn: ci.containerInstanceArn ?? '',
        ec2InstanceId: ci.ec2InstanceId ?? '',
        status: ci.status ?? '',
        statusReason: ci.statusReason ?? '',
        agentConnected: !!ci.agentConnected,
        runningTasksCount: ci.runningTasksCount ?? 0,
        pendingTasksCount: ci.pendingTasksCount ?? 0,
        registeredAt: iso(ci.registeredAt),
        remainingCpu: ci.remainingResources?.find((r) => r.name === 'CPU')?.integerValue ?? 0,
        remainingMemory: ci.remainingResources?.find((r) => r.name === 'MEMORY')?.integerValue ?? 0,
      })),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

// -------------------------------------------------------------------- api

export const ecsApi = {
  listClusters,
  createCluster,
  deleteCluster,
  listServices,
  getService,
  createService,
  updateService,
  deleteService,
  listTasks,
  runTask,
  stopTask,
  listTaskDefinitions,
  getTaskDefinition,
  registerTaskDefinition,
  deregisterTaskDefinition,
  listContainerInstances,
  tagResource,
  untagResource,
};
