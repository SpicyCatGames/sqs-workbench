import {
  CodeDeployClient,
  type CodeDeployClientConfig,
  type DeploymentInfo as SdkDeploymentInfo,
  CreateApplicationCommand,
  CreateDeploymentCommand,
  CreateDeploymentConfigCommand,
  CreateDeploymentGroupCommand,
  DeleteApplicationCommand,
  DeleteDeploymentConfigCommand,
  DeleteDeploymentGroupCommand,
  BatchGetApplicationsCommand,
  BatchGetDeploymentGroupsCommand,
  BatchGetDeploymentsCommand,
  BatchGetDeploymentTargetsCommand,
  GetApplicationCommand,
  GetDeploymentCommand,
  GetDeploymentConfigCommand,
  ListApplicationsCommand,
  ListDeploymentConfigsCommand,
  ListDeploymentGroupsCommand,
  ListDeploymentTargetsCommand,
  ListDeploymentsCommand,
  StopDeploymentCommand,
  UpdateApplicationCommand,
  UpdateDeploymentGroupCommand,
} from '@aws-sdk/client-codedeploy';
import { ApiRequestError, toApiError } from './api';
import { loadSettings } from './settingsStore';

// ------------------------------------------------------------------ types

export type ComputePlatform = 'Server' | 'Lambda' | 'ECS';

export interface DeployApplication {
  name: string;
  id: string;
  computePlatform: string;
  createTime: string;
  linkedToGitHub: boolean;
}

export interface TagFilter {
  key: string;
  value: string;
  type: string;
}

export interface DeploymentGroup {
  applicationName: string;
  name: string;
  id: string;
  deploymentConfigName: string;
  serviceRoleArn: string;
  computePlatform: string;
  deploymentType: string;
  deploymentOption: string;
  ec2TagFilters: TagFilter[];
  onPremisesTagFilters: TagFilter[];
  autoScalingGroups: string[];
  ecsClusterName: string;
  ecsServiceName: string;
  targetGroupPairName: string;
  listenerArns: string[];
  autoRollbackOnFailure: boolean;
}

export interface DeploymentGroupPayload {
  applicationName: string;
  deploymentGroupName: string;
  deploymentConfigName: string;
  serviceRoleArn: string;
  ec2TagFilters: TagFilter[];
  onPremisesTagFilters: TagFilter[];
  autoScalingGroups: string[];
  deploymentType: string;
  deploymentOption: string;
  ecsClusterName: string;
  ecsServiceName: string;
  targetGroupPairNames: string[];
  listenerArns: string[];
  autoRollbackOnFailure: boolean;
}

export interface DeploymentConfig {
  name: string;
  computePlatform: string;
  minimumHealthyHosts?: { type: string; value: number };
  trafficRoutingType: string;
  custom: boolean;
  createTime: string;
}

export interface DeploymentRevision {
  type: string;
  bucket: string;
  key: string;
  bundleType: string;
  version: string;
  eTag: string;
  repository: string;
  commitId: string;
  appSpecContent: string;
}

export interface DeploymentInfo {
  id: string;
  applicationName: string;
  deploymentGroupName: string;
  deploymentConfigName: string;
  status: string;
  statusMessage: string;
  revision: DeploymentRevision;
  errorCode: string;
  errorMessage: string;
  createTime: string;
  startTime: string;
  completeTime: string;
  description: string;
  creator: string;
  computePlatform: string;
  targetCount: number;
  succeededCount: number;
  failedCount: number;
}

export interface LifecycleEvent {
  name: string;
  status: string;
  startTime: string;
  endTime: string;
  diagnosticsMessage: string;
}

export interface DeploymentTarget {
  targetId: string;
  targetType: string;
  status: string;
  lifecycleEvents: LifecycleEvent[];
  detail: string;
}

// ---------------------------------------------------------------- client

let cachedClient: CodeDeployClient | null = null;
let cachedClientKey = '';

function getClient(): CodeDeployClient {
  const s = loadSettings();
  const key = `${s.endpoint}|${s.region}|${s.accessKey}|${s.secretKey}`;
  if (cachedClient && cachedClientKey === key) return cachedClient;

  const config: CodeDeployClientConfig = {
    region: s.region.trim() || 'us-east-1',
    credentials: {
      accessKeyId: s.accessKey.trim() || 'test',
      secretAccessKey: s.secretKey,
    },
  };
  const endpoint = s.endpoint.trim().replace(/\/+$/, '');
  if (endpoint) config.endpoint = endpoint;

  cachedClient = new CodeDeployClient(config);
  cachedClientKey = key;
  return cachedClient;
}

// --------------------------------------------------------------- helpers

function iso(value?: Date | string): string {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
}

function mapTagFilters(filters?: { Key?: string; Value?: string; Type?: string }[]): TagFilter[] {
  return (filters ?? []).map((f) => ({
    key: f.Key ?? '',
    value: f.Value ?? '',
    type: f.Type ?? 'KEY_AND_VALUE',
  }));
}

function toTagFilters(filters: TagFilter[]): { Key: string; Value: string; Type: never }[] | undefined {
  const valid = filters.filter((f) => f.key.trim());
  if (valid.length === 0) return undefined;
  return valid.map((f) => ({
    Key: f.key.trim(),
    Value: f.value,
    Type: (f.type || 'KEY_AND_VALUE') as never,
  }));
}

function platformOfConfig(name: string): string {
  if (name.includes('Lambda')) return 'Lambda';
  if (name.includes('ECS')) return 'ECS';
  return 'Server';
}

function mapConfig(name: string, info?: {
  computePlatform?: string;
  minimumHealthyHosts?: { type?: string; value?: number };
  trafficRoutingConfig?: { type?: string };
  createTime?: Date;
}): DeploymentConfig {
  return {
    name,
    computePlatform: info?.computePlatform ?? platformOfConfig(name),
    minimumHealthyHosts: info?.minimumHealthyHosts
      ? { type: info.minimumHealthyHosts.type ?? '', value: info.minimumHealthyHosts.value ?? 0 }
      : undefined,
    trafficRoutingType: info?.trafficRoutingConfig?.type ?? '',
    custom: !name.startsWith('CodeDeployDefault.'),
    createTime: iso(info?.createTime),
  };
}

function mapApplication(a: {
  applicationName?: string;
  applicationId?: string;
  computePlatform?: string;
  createTime?: Date;
  linkedToGitHub?: boolean;
}): DeployApplication {
  return {
    name: a.applicationName ?? '',
    id: a.applicationId ?? '',
    computePlatform: a.computePlatform ?? 'Server',
    createTime: iso(a.createTime),
    linkedToGitHub: !!a.linkedToGitHub,
  };
}

function mapDeploymentGroup(g: {
  applicationName?: string;
  deploymentGroupName?: string;
  deploymentGroupId?: string;
  deploymentConfigName?: string;
  serviceRoleArn?: string;
  computePlatform?: string;
  deploymentStyle?: { deploymentType?: string; deploymentOption?: string };
  ec2TagFilters?: { Key?: string; Value?: string; Type?: string }[];
  onPremisesInstanceTagFilters?: { Key?: string; Value?: string; Type?: string }[];
  autoScalingGroups?: { name?: string }[];
  ecsServices?: { clusterName?: string; serviceName?: string }[];
  loadBalancerInfo?: {
    targetGroupPairInfoList?: {
      targetGroups?: { name?: string }[];
      prodTrafficRoute?: { listenerArns?: string[] };
    }[];
  };
  autoRollbackConfiguration?: { enabled?: boolean };
}): DeploymentGroup {
  const pair = g.loadBalancerInfo?.targetGroupPairInfoList?.[0];
  return {
    applicationName: g.applicationName ?? '',
    name: g.deploymentGroupName ?? '',
    id: g.deploymentGroupId ?? '',
    deploymentConfigName: g.deploymentConfigName ?? '',
    serviceRoleArn: g.serviceRoleArn ?? '',
    computePlatform: g.computePlatform ?? '',
    deploymentType: g.deploymentStyle?.deploymentType ?? '',
    deploymentOption: g.deploymentStyle?.deploymentOption ?? '',
    ec2TagFilters: mapTagFilters(g.ec2TagFilters),
    onPremisesTagFilters: mapTagFilters(g.onPremisesInstanceTagFilters),
    autoScalingGroups: (g.autoScalingGroups ?? []).map((a) => a.name ?? '').filter(Boolean),
    ecsClusterName: g.ecsServices?.[0]?.clusterName ?? '',
    ecsServiceName: g.ecsServices?.[0]?.serviceName ?? '',
    targetGroupPairName: (pair?.targetGroups ?? []).map((t) => t.name ?? '').filter(Boolean).join(', '),
    listenerArns: pair?.prodTrafficRoute?.listenerArns ?? [],
    autoRollbackOnFailure: !!g.autoRollbackConfiguration?.enabled,
  };
}

function mapRevision(r?: {
  revisionType?: string;
  s3Location?: { bucket?: string; key?: string; bundleType?: string; version?: string; eTag?: string };
  gitHubLocation?: { repository?: string; commitId?: string };
  appSpecContent?: { content?: string };
}): DeploymentRevision {
  return {
    type: r?.revisionType ?? '',
    bucket: r?.s3Location?.bucket ?? '',
    key: r?.s3Location?.key ?? '',
    bundleType: r?.s3Location?.bundleType ?? '',
    version: r?.s3Location?.version ?? '',
    eTag: r?.s3Location?.eTag ?? '',
    repository: r?.gitHubLocation?.repository ?? '',
    commitId: r?.gitHubLocation?.commitId ?? '',
    appSpecContent: r?.appSpecContent?.content ?? '',
  };
}

function mapDeployment(d: SdkDeploymentInfo): DeploymentInfo {
  const overview = d.deploymentOverview ?? {};
  return {
    id: d.deploymentId ?? '',
    applicationName: d.applicationName ?? '',
    deploymentGroupName: d.deploymentGroupName ?? '',
    deploymentConfigName: d.deploymentConfigName ?? '',
    status: d.status ?? '',
    statusMessage: d.errorInformation?.message ?? '',
    revision: mapRevision(d.revision),
    errorCode: d.errorInformation?.code ?? '',
    errorMessage: d.errorInformation?.message ?? '',
    createTime: iso(d.createTime),
    startTime: iso(d.startTime),
    completeTime: iso(d.completeTime),
    description: d.description ?? '',
    creator: d.creator ?? '',
    computePlatform: d.computePlatform ?? '',
    targetCount:
      (overview.Ready ?? 0) +
      (overview.Pending ?? 0) +
      (overview.InProgress ?? 0) +
      (overview.Succeeded ?? 0) +
      (overview.Failed ?? 0) +
      (overview.Skipped ?? 0),
    succeededCount: overview.Succeeded ?? 0,
    failedCount: overview.Failed ?? 0,
  };
}

async function chunks<T, R>(items: T[], size: number, fn: (chunk: T[]) => Promise<R[]>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await fn(items.slice(i, i + size))));
  }
  return out;
}

// ------------------------------------------------------------ applications

async function listApplications(): Promise<{ applications: DeployApplication[] }> {
  try {
    const client = getClient();
    const names: string[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(new ListApplicationsCommand({ nextToken }));
      names.push(...(resp.applications ?? []));
      nextToken = resp.nextToken;
    } while (nextToken);

    if (names.length === 0) return { applications: [] };

    const infos = await chunks(names, 25, async (chunk) => {
      const resp = await client.send(new BatchGetApplicationsCommand({ applicationNames: chunk }));
      return resp.applicationsInfo ?? [];
    });

    return { applications: infos.map((a) => mapApplication(a)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getApplication(name: string): Promise<DeployApplication> {
  try {
    const resp = await getClient().send(new GetApplicationCommand({ applicationName: name }));
    if (!resp.application) {
      throw new ApiRequestError(`Application ${name} was not found.`, 'ApplicationDoesNotExistException', 404);
    }
    return mapApplication(resp.application);
  } catch (err) {
    throw toApiError(err);
  }
}

async function createApplication(name: string, computePlatform: ComputePlatform): Promise<{ name: string }> {
  const applicationName = name.trim();
  if (!applicationName) throw new ApiRequestError('Application name is required.', 'BadRequest', 400);
  if (!/^[A-Za-z0-9._+-]{1,100}$/.test(applicationName)) {
    throw new ApiRequestError(
      'Application names can only contain letters, numbers and the characters . _ + - (up to 100).',
      'BadRequest',
      400,
    );
  }
  try {
    await getClient().send(
      new CreateApplicationCommand({ applicationName, computePlatform: computePlatform as never }),
    );
    return { name: applicationName };
  } catch (err) {
    throw toApiError(err);
  }
}

async function renameApplication(name: string, newName: string): Promise<{ ok: boolean }> {
  if (!newName.trim()) throw new ApiRequestError('A new name is required.', 'BadRequest', 400);
  try {
    await getClient().send(
      new UpdateApplicationCommand({ applicationName: name, newApplicationName: newName.trim() }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteApplication(name: string): Promise<{ ok: boolean }> {
  try {
    await getClient().send(new DeleteApplicationCommand({ applicationName: name }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// --------------------------------------------------------- deployment groups

async function listDeploymentGroups(applicationName: string): Promise<{ groups: DeploymentGroup[] }> {
  try {
    const client = getClient();
    const resp = await client.send(new ListDeploymentGroupsCommand({ applicationName }));
    const names = resp.deploymentGroups ?? [];
    if (names.length === 0) return { groups: [] };

    const infos = await chunks(names, 25, async (chunk) => {
      const res = await client.send(
        new BatchGetDeploymentGroupsCommand({ applicationName, deploymentGroupNames: chunk }),
      );
      return res.deploymentGroupsInfo ?? [];
    });
    return { groups: infos.map((g) => mapDeploymentGroup(g)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteDeploymentGroup(applicationName: string, deploymentGroupName: string): Promise<{ ok: boolean }> {
  try {
    await getClient().send(new DeleteDeploymentGroupCommand({ applicationName, deploymentGroupName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

function groupPayloadToInput(p: DeploymentGroupPayload) {
  const isEcs = !!p.ecsClusterName.trim() && !!p.ecsServiceName.trim();
  const targetGroups = p.targetGroupPairNames.map((n) => n.trim()).filter(Boolean);
  const listeners = p.listenerArns.map((n) => n.trim()).filter(Boolean);
  return {
    applicationName: p.applicationName,
    deploymentGroupName: p.deploymentGroupName.trim(),
    deploymentConfigName: p.deploymentConfigName || undefined,
    serviceRoleArn: p.serviceRoleArn.trim() || undefined,
    ec2TagFilters: toTagFilters(p.ec2TagFilters),
    onPremisesInstanceTagFilters: toTagFilters(p.onPremisesTagFilters),
    autoScalingGroups: p.autoScalingGroups.filter((n) => n.trim()).length
      ? p.autoScalingGroups.filter((n) => n.trim())
      : undefined,
    deploymentStyle: p.deploymentType
      ? {
          deploymentType: p.deploymentType as never,
          deploymentOption: (p.deploymentOption || undefined) as never,
        }
      : undefined,
    autoRollbackConfiguration: p.autoRollbackOnFailure
      ? { enabled: true, events: ['DEPLOYMENT_FAILURE'] as never }
      : undefined,
    ecsServices: isEcs
      ? [{ clusterName: p.ecsClusterName.trim(), serviceName: p.ecsServiceName.trim() }]
      : undefined,
    loadBalancerInfo:
      isEcs && targetGroups.length === 2
        ? {
            targetGroupPairInfoList: [
              {
                targetGroups: targetGroups.map((name) => ({ name })),
                prodTrafficRoute: listeners.length ? { listenerArns: listeners } : undefined,
              },
            ],
          }
        : undefined,
  };
}

function validateGroupPayload(p: DeploymentGroupPayload): void {
  if (!p.deploymentGroupName.trim()) {
    throw new ApiRequestError('Deployment group name is required.', 'BadRequest', 400);
  }
  if (!/^[A-Za-z0-9._+-]{1,100}$/.test(p.deploymentGroupName.trim())) {
    throw new ApiRequestError(
      'Deployment group names can only contain letters, numbers and the characters . _ + - (up to 100).',
      'BadRequest',
      400,
    );
  }
  if (!p.deploymentConfigName) {
    throw new ApiRequestError('A deployment configuration is required.', 'BadRequest', 400);
  }
  if (!p.serviceRoleArn.trim()) {
    throw new ApiRequestError('A service role ARN is required.', 'BadRequest', 400);
  }
  for (const f of [...p.ec2TagFilters, ...p.onPremisesTagFilters]) {
    if (!f.key.trim()) throw new ApiRequestError('Tag filters need a key.', 'BadRequest', 400);
  }
}

async function createDeploymentGroup(payload: DeploymentGroupPayload): Promise<{ name: string }> {
  validateGroupPayload(payload);
  try {
    await getClient().send(new CreateDeploymentGroupCommand(groupPayloadToInput(payload)));
    return { name: payload.deploymentGroupName.trim() };
  } catch (err) {
    throw toApiError(err);
  }
}

async function updateDeploymentGroup(
  payload: DeploymentGroupPayload,
  currentName: string,
): Promise<{ ok: boolean }> {
  validateGroupPayload(payload);
  try {
    const input = groupPayloadToInput(payload);
    await getClient().send(
      new UpdateDeploymentGroupCommand({
        ...input,
        currentDeploymentGroupName: currentName,
        newDeploymentGroupName:
          payload.deploymentGroupName.trim() !== currentName ? payload.deploymentGroupName.trim() : undefined,
      }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ------------------------------------------------------- deployment configs

async function listDeploymentConfigs(): Promise<{ configs: DeploymentConfig[] }> {
  try {
    const client = getClient();
    const resp = await client.send(new ListDeploymentConfigsCommand({}));
    const names = resp.deploymentConfigsList ?? [];
    const details = await chunks(names, 25, async (chunk) => {
      const results = await Promise.all(
        chunk.map(async (name) => {
          try {
            const res = await client.send(new GetDeploymentConfigCommand({ deploymentConfigName: name }));
            return mapConfig(name, res.deploymentConfigInfo);
          } catch {
            return mapConfig(name);
          }
        }),
      );
      return results;
    });
    return { configs: details };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createDeploymentConfig(payload: {
  name: string;
  computePlatform: ComputePlatform;
  minimumHealthyType?: string;
  minimumHealthyValue?: number;
  trafficRoutingType?: string;
  canaryPercentage?: number;
  canaryInterval?: number;
  timeBasedLinearPercentage?: number;
  timeBasedLinearInterval?: number;
}): Promise<{ name: string }> {
  const deploymentConfigName = payload.name.trim();
  if (!deploymentConfigName) throw new ApiRequestError('Configuration name is required.', 'BadRequest', 400);
  if (deploymentConfigName.startsWith('CodeDeployDefault.')) {
    throw new ApiRequestError(
      'Names starting with "CodeDeployDefault." are reserved for AWS managed configurations.',
      'BadRequest',
      400,
    );
  }
  try {
    await getClient().send(
      new CreateDeploymentConfigCommand({
        deploymentConfigName,
        computePlatform: payload.computePlatform as never,
        minimumHealthyHosts:
          payload.computePlatform === 'Server' && payload.minimumHealthyType
            ? { type: payload.minimumHealthyType as never, value: payload.minimumHealthyValue ?? 100 }
            : undefined,
        trafficRoutingConfig:
          payload.computePlatform !== 'Server' && payload.trafficRoutingType
            ? {
                type: payload.trafficRoutingType as never,
                timeBasedCanary:
                  payload.trafficRoutingType === 'TimeBasedCanary'
                    ? {
                        canaryPercentage: payload.canaryPercentage ?? 10,
                        canaryInterval: payload.canaryInterval ?? 5,
                      }
                    : undefined,
                timeBasedLinear:
                  payload.trafficRoutingType === 'TimeBasedLinear'
                    ? {
                        linearPercentage: payload.timeBasedLinearPercentage ?? 10,
                        linearInterval: payload.timeBasedLinearInterval ?? 5,
                      }
                    : undefined,
              }
            : undefined,
      }),
    );
    return { name: deploymentConfigName };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteDeploymentConfig(name: string): Promise<{ ok: boolean }> {
  try {
    await getClient().send(new DeleteDeploymentConfigCommand({ deploymentConfigName: name }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

interface TargetShape {
  status?: string;
  instanceLabel?: string;
  instanceType?: string;
  lifecycleEvents?: {
    lifecycleEventName?: string;
    status?: string;
    startTime?: Date;
    endTime?: Date;
    diagnostics?: { message?: string };
  }[];
}

// -------------------------------------------------------------- deployments

async function listDeployments(payload: {
  applicationName?: string;
  deploymentGroupName?: string;
  statuses?: string[];
}): Promise<{ deployments: DeploymentInfo[] }> {
  try {
    const client = getClient();
    const ids: string[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(
        new ListDeploymentsCommand({
          applicationName: payload.applicationName || undefined,
          deploymentGroupName: payload.deploymentGroupName || undefined,
          includeOnlyStatuses: payload.statuses?.length ? (payload.statuses as never) : undefined,
          nextToken,
        }),
      );
      ids.push(...(resp.deployments ?? []));
      nextToken = resp.nextToken;
    } while (nextToken);

    if (ids.length === 0) return { deployments: [] };

    const infos = await chunks(ids, 25, async (chunk) => {
      const resp = await client.send(new BatchGetDeploymentsCommand({ deploymentIds: chunk }));
      return resp.deploymentsInfo ?? [];
    });
    return { deployments: infos.map((d) => mapDeployment(d)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getDeployment(id: string): Promise<DeploymentInfo> {
  try {
    const resp = await getClient().send(new GetDeploymentCommand({ deploymentId: id }));
    if (!resp.deploymentInfo) {
      throw new ApiRequestError(`Deployment ${id} was not found.`, 'DeploymentDoesNotExistException', 404);
    }
    return mapDeployment(resp.deploymentInfo);
  } catch (err) {
    throw toApiError(err);
  }
}

async function createDeployment(payload: {
  applicationName: string;
  deploymentGroupName?: string;
  description?: string;
  revision: DeploymentRevision;
  ignoreApplicationStopFailures?: boolean;
}): Promise<{ deploymentId: string }> {
  const r = payload.revision;
  let revision: Record<string, unknown>;
  switch (r.type) {
    case 'S3':
      if (!r.bucket.trim() || !r.key.trim()) {
        throw new ApiRequestError('An S3 revision needs a bucket and an object key.', 'BadRequest', 400);
      }
      revision = {
        revisionType: 'S3',
        s3Location: {
          bucket: r.bucket.trim(),
          key: r.key.trim(),
          bundleType: r.bundleType || undefined,
          version: r.version.trim() || undefined,
          eTag: r.eTag.trim() || undefined,
        },
      };
      break;
    case 'GitHub':
      if (!r.repository.trim() || !r.commitId.trim()) {
        throw new ApiRequestError('A GitHub revision needs a repository and a commit ID.', 'BadRequest', 400);
      }
      revision = {
        revisionType: 'GitHub',
        gitHubLocation: { repository: r.repository.trim(), commitId: r.commitId.trim() },
      };
      break;
    case 'AppSpecContent':
      if (!r.appSpecContent.trim()) {
        throw new ApiRequestError('The AppSpec content is required.', 'BadRequest', 400);
      }
      revision = { revisionType: 'AppSpecContent', appSpecContent: { content: r.appSpecContent } };
      break;
    default:
      throw new ApiRequestError('Choose a revision type.', 'BadRequest', 400);
  }

  try {
    const resp = await getClient().send(
      new CreateDeploymentCommand({
        applicationName: payload.applicationName,
        deploymentGroupName: payload.deploymentGroupName || undefined,
        description: payload.description?.trim() || undefined,
        ignoreApplicationStopFailures: payload.ignoreApplicationStopFailures || undefined,
        revision: revision as never,
      }),
    );
    return { deploymentId: resp.deploymentId ?? '' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function stopDeployment(id: string): Promise<{ status: string; message: string }> {
  try {
    const resp = await getClient().send(new StopDeploymentCommand({ deploymentId: id }));
    return { status: resp.status ?? '', message: resp.statusMessage ?? '' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function listDeploymentTargets(deploymentId: string): Promise<{ targets: DeploymentTarget[] }> {
  try {
    const client = getClient();
    const idsResp = await client.send(new ListDeploymentTargetsCommand({ deploymentId }));
    const ids = idsResp.targetIds ?? [];
    if (ids.length === 0) return { targets: [] };

    const infos = await chunks(ids, 25, async (chunk) => {
      const resp = await client.send(
        new BatchGetDeploymentTargetsCommand({ deploymentId, targetIds: chunk }),
      );
      return resp.deploymentTargets ?? [];
    });

    const targets: DeploymentTarget[] = infos.map((raw) => {
      // The SDK models one of instanceTarget/lambdaTarget/ecsTarget per target.
      const t = raw as unknown as {
        targetId?: string;
        targetType?: string;
        instanceTarget?: TargetShape;
        lambdaTarget?: TargetShape & { lambdaFunctionInfo?: { functionName?: string; targetVersion?: string } };
        ecsTarget?: TargetShape & { taskSetLabel?: string };
      };
      const instance = t.instanceTarget;
      const lambda = t.lambdaTarget;
      const ecs = t.ecsTarget;
      const source = instance ?? lambda ?? ecs;
      const lifecycleEvents = (source?.lifecycleEvents ?? []).map((e) => ({
        name: e.lifecycleEventName ?? '',
        status: e.status ?? '',
        startTime: iso(e.startTime),
        endTime: iso(e.endTime),
        diagnosticsMessage: e.diagnostics?.message ?? '',
      }));
      let detail = '';
      if (instance) {
        detail = [instance.instanceLabel, instance.instanceType].filter(Boolean).join(' · ');
      } else if (lambda) {
        detail = [lambda.lambdaFunctionInfo?.functionName, lambda.lambdaFunctionInfo?.targetVersion]
          .filter(Boolean)
          .join(' · ');
      } else if (ecs) {
        detail = [ecs.taskSetLabel, ecs.status].filter(Boolean).join(' · ');
      }
      return {
        targetId: t.targetId ?? '',
        targetType: t.targetType ?? '',
        status: source?.status ?? '',
        lifecycleEvents,
        detail,
      };
    });
    return { targets };
  } catch (err) {
    throw toApiError(err);
  }
}

// --------------------------------------------------------------------- api

export const codeDeployApi = {
  listApplications,
  getApplication,
  createApplication,
  renameApplication,
  deleteApplication,
  listDeploymentGroups,
  createDeploymentGroup,
  updateDeploymentGroup,
  deleteDeploymentGroup,
  listDeploymentConfigs,
  createDeploymentConfig,
  deleteDeploymentConfig,
  listDeployments,
  getDeployment,
  createDeployment,
  stopDeployment,
  listDeploymentTargets,
};
