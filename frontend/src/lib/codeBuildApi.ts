import {
  CodeBuildClient,
  type CodeBuildClientConfig,
  type ProjectSource,
  type ProjectArtifacts,
  type ProjectEnvironment,
  type EnvironmentVariable,
  BatchGetBuildsCommand,
  BatchGetProjectsCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  ListBuildsForProjectCommand,
  ListProjectsCommand,
  RetryBuildCommand,
  StartBuildCommand,
  StopBuildCommand,
  UpdateProjectCommand,
} from '@aws-sdk/client-codebuild';
import { ApiRequestError, toApiError } from './api';
import { loadSettings } from './settingsStore';

// ------------------------------------------------------------------ types

export interface BuildEnvironmentVariable {
  name: string;
  value: string;
  type: string;
}

export interface BuildSource {
  type: string;
  location: string;
  buildspec: string;
  gitCloneDepth?: number;
  insecureSsl?: boolean;
  reportBuildStatus?: boolean;
}

export interface BuildArtifacts {
  type: string;
  location: string;
  path: string;
  name: string;
  namespaceType: string;
  packaging: string;
  overrideArtifactName: boolean;
  encryptionDisabled: boolean;
}

export interface BuildEnvironment {
  type: string;
  image: string;
  computeType: string;
  privilegedMode: boolean;
  imagePullCredentialsType: string;
  certificate: string;
  environmentVariables: BuildEnvironmentVariable[];
}

export interface CodeBuildProject {
  name: string;
  arn: string;
  description: string;
  created: string;
  lastModified: string;
  source: BuildSource;
  artifacts: BuildArtifacts;
  environment: BuildEnvironment;
  serviceRole: string;
  timeoutInMinutes: number;
  queuedTimeoutInMinutes: number;
  encryptionKey: string;
  tags: Record<string, string>;
}

export interface BuildPhase {
  phaseType: string;
  phaseStatus: string;
  startTime: string;
  endTime: string;
  durationInSeconds: number;
  messages: string[];
}

export interface CodeBuildBuild {
  id: string;
  arn: string;
  buildNumber: number;
  startTime: string;
  endTime: string;
  currentPhase: string;
  buildStatus: string;
  projectName: string;
  buildComplete: boolean;
  initiator: string;
  sourceVersion: string;
  phases: BuildPhase[];
  logGroup: string;
  logStream: string;
  artifactsLocation: string;
  environmentVariables: BuildEnvironmentVariable[];
  errorMessage: string;
}

export interface CodeBuildProjectPayload {
  name: string;
  description: string;
  source: BuildSource;
  artifacts: BuildArtifacts;
  environment: BuildEnvironment;
  serviceRole: string;
  timeoutInMinutes: number;
  queuedTimeoutInMinutes: number;
  encryptionKey: string;
  tags: Record<string, string>;
}

// ---------------------------------------------------------------- client

let cachedClient: CodeBuildClient | null = null;
let cachedClientKey = '';

function getClient(): CodeBuildClient {
  const s = loadSettings();
  const key = `${s.endpoint}|${s.region}|${s.accessKey}|${s.secretKey}`;
  if (cachedClient && cachedClientKey === key) return cachedClient;

  const config: CodeBuildClientConfig = {
    region: s.region.trim() || 'us-east-1',
    credentials: {
      accessKeyId: s.accessKey.trim() || 'test',
      secretAccessKey: s.secretKey,
    },
  };
  const endpoint = s.endpoint.trim().replace(/\/+$/, '');
  if (endpoint) config.endpoint = endpoint;

  cachedClient = new CodeBuildClient(config);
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

function toTags(record: Record<string, string>): { key: string; value: string }[] | undefined {
  const entries = Object.entries(record).filter(([k]) => k.trim());
  if (entries.length === 0) return undefined;
  return entries.map(([key, value]) => ({ key, value }));
}

function mapSource(s?: ProjectSource): BuildSource {
  return {
    type: s?.type ?? '',
    location: s?.location ?? '',
    buildspec: s?.buildspec ?? '',
    gitCloneDepth: s?.gitCloneDepth,
    insecureSsl: s?.insecureSsl,
    reportBuildStatus: s?.reportBuildStatus,
  };
}

function mapArtifacts(a?: ProjectArtifacts): BuildArtifacts {
  return {
    type: a?.type ?? '',
    location: a?.location ?? '',
    path: a?.path ?? '',
    name: a?.name ?? '',
    namespaceType: a?.namespaceType ?? '',
    packaging: a?.packaging ?? '',
    overrideArtifactName: !!a?.overrideArtifactName,
    encryptionDisabled: !!a?.encryptionDisabled,
  };
}

function mapEnvironment(e?: ProjectEnvironment): BuildEnvironment {
  return {
    type: e?.type ?? '',
    image: e?.image ?? '',
    computeType: e?.computeType ?? '',
    privilegedMode: !!e?.privilegedMode,
    imagePullCredentialsType: e?.imagePullCredentialsType ?? '',
    certificate: e?.certificate ?? '',
    environmentVariables: (e?.environmentVariables ?? []).map((v) => ({
      name: v.name ?? '',
      value: v.value ?? '',
      type: v.type ?? 'PLAINTEXT',
    })),
  };
}

function mapProject(p: {
  name?: string;
  arn?: string;
  description?: string;
  created?: Date;
  lastModified?: Date;
  source?: ProjectSource;
  artifacts?: ProjectArtifacts;
  environment?: ProjectEnvironment;
  serviceRole?: string;
  timeoutInMinutes?: number;
  queuedTimeoutInMinutes?: number;
  encryptionKey?: string;
  tags?: { key?: string; value?: string }[];
}): CodeBuildProject {
  const tags: Record<string, string> = {};
  for (const t of p.tags ?? []) {
    if (t.key) tags[t.key] = t.value ?? '';
  }
  return {
    name: p.name ?? '',
    arn: p.arn ?? '',
    description: p.description ?? '',
    created: iso(p.created),
    lastModified: iso(p.lastModified),
    source: mapSource(p.source),
    artifacts: mapArtifacts(p.artifacts),
    environment: mapEnvironment(p.environment),
    serviceRole: p.serviceRole ?? '',
    timeoutInMinutes: p.timeoutInMinutes ?? 0,
    queuedTimeoutInMinutes: p.queuedTimeoutInMinutes ?? 0,
    encryptionKey: p.encryptionKey ?? '',
    tags,
  };
}

function mapBuild(b: {
  id?: string;
  arn?: string;
  buildNumber?: number;
  startTime?: Date;
  endTime?: Date;
  currentPhase?: string;
  buildStatus?: string;
  projectName?: string;
  buildComplete?: boolean;
  initiator?: string;
  sourceVersion?: string;
  phases?: {
    phaseType?: string;
    phaseStatus?: string;
    startTime?: Date;
    endTime?: Date;
    durationInSeconds?: number;
    contexts?: { statusCode?: string; message?: string }[];
  }[];
  logs?: { groupName?: string; streamName?: string };
  artifacts?: { location?: string };
  environment?: { environmentVariables?: EnvironmentVariable[] };
  source?: { buildspec?: string };
}, errorMessage = ''): CodeBuildBuild {
  return {
    id: b.id ?? '',
    arn: b.arn ?? '',
    buildNumber: b.buildNumber ?? 0,
    startTime: iso(b.startTime),
    endTime: iso(b.endTime),
    currentPhase: b.currentPhase ?? '',
    buildStatus: b.buildStatus ?? '',
    projectName: b.projectName ?? '',
    buildComplete: !!b.buildComplete,
    initiator: b.initiator ?? '',
    sourceVersion: b.sourceVersion ?? '',
    phases: (b.phases ?? []).map((p) => ({
      phaseType: p.phaseType ?? '',
      phaseStatus: p.phaseStatus ?? '',
      startTime: iso(p.startTime),
      endTime: iso(p.endTime),
      durationInSeconds: p.durationInSeconds ?? 0,
      messages: (p.contexts ?? []).map((c) => c.message ?? '').filter(Boolean),
    })),
    logGroup: b.logs?.groupName ?? '',
    logStream: b.logs?.streamName ?? '',
    artifactsLocation: b.artifacts?.location ?? '',
    environmentVariables: (b.environment?.environmentVariables ?? []).map((v) => ({
      name: v.name ?? '',
      value: v.value ?? '',
      type: v.type ?? 'PLAINTEXT',
    })),
    errorMessage,
  };
}

function validatePayload(p: CodeBuildProjectPayload): void {
  if (!p.name.trim()) throw new ApiRequestError('Project name is required.', 'BadRequest', 400);
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{1,149}$/.test(p.name.trim())) {
    throw new ApiRequestError(
      'Project names must be 2–150 characters, start with a letter or number, and contain only letters, numbers, hyphens and underscores.',
      'BadRequest',
      400,
    );
  }
  if (!p.source.type) throw new ApiRequestError('A source type is required.', 'BadRequest', 400);
  if (!p.environment.image.trim()) throw new ApiRequestError('An environment image is required.', 'BadRequest', 400);
  if (!p.environment.computeType.trim()) {
    throw new ApiRequestError('A compute type is required.', 'BadRequest', 400);
  }
  if (!p.artifacts.type) throw new ApiRequestError('An artifacts type is required.', 'BadRequest', 400);
  if (!p.serviceRole.trim()) throw new ApiRequestError('A service role ARN is required.', 'BadRequest', 400);
  if (p.timeoutInMinutes < 5 || p.timeoutInMinutes > 2160) {
    throw new ApiRequestError('Build timeout must be between 5 and 2160 minutes.', 'BadRequest', 400);
  }
  for (const v of p.environment.environmentVariables) {
    if (!v.name.trim()) throw new ApiRequestError('Environment variables need a name.', 'BadRequest', 400);
  }
}

function toCreateInput(p: CodeBuildProjectPayload) {
  return {
    name: p.name.trim(),
    description: p.description.trim() || undefined,
    source: {
      type: p.source.type as never,
      location: p.source.location.trim() || undefined,
      buildspec: p.source.buildspec.trim() || undefined,
      gitCloneDepth: p.source.gitCloneDepth || undefined,
      insecureSsl: p.source.insecureSsl,
      reportBuildStatus: p.source.reportBuildStatus,
    },
    artifacts: {
      type: p.artifacts.type as never,
      location: p.artifacts.location.trim() || undefined,
      path: p.artifacts.path.trim() || undefined,
      name: p.artifacts.name.trim() || undefined,
      namespaceType: p.artifacts.namespaceType
        ? (p.artifacts.namespaceType as never)
        : undefined,
      packaging: p.artifacts.packaging ? (p.artifacts.packaging as never) : undefined,
      overrideArtifactName: p.artifacts.overrideArtifactName || undefined,
      encryptionDisabled: p.artifacts.encryptionDisabled || undefined,
    },
    environment: {
      type: p.environment.type as never,
      image: p.environment.image.trim(),
      computeType: p.environment.computeType as never,
      privilegedMode: p.environment.privilegedMode || undefined,
      imagePullCredentialsType: p.environment.imagePullCredentialsType
        ? (p.environment.imagePullCredentialsType as never)
        : undefined,
      certificate: p.environment.certificate.trim() || undefined,
      environmentVariables: p.environment.environmentVariables.length
        ? p.environment.environmentVariables.map((v) => ({
            name: v.name.trim(),
            value: v.value,
            type: v.type as never,
          }))
        : undefined,
    },
    serviceRole: p.serviceRole.trim(),
    timeoutInMinutes: p.timeoutInMinutes,
    queuedTimeoutInMinutes: p.queuedTimeoutInMinutes || undefined,
    encryptionKey: p.encryptionKey.trim() || undefined,
    tags: toTags(p.tags),
  };
}

function toUpdateInput(p: CodeBuildProjectPayload) {
  const { name, ...rest } = toCreateInput(p);
  return { name, ...rest };
}

async function chunks<T, R>(items: T[], size: number, fn: (chunk: T[]) => Promise<R[]>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await fn(items.slice(i, i + size))));
  }
  return out;
}

// --------------------------------------------------------------- projects

async function listProjects(): Promise<{ projects: CodeBuildProject[] }> {
  try {
    const client = getClient();
    const names: string[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(new ListProjectsCommand({ nextToken }));
      names.push(...(resp.projects ?? []));
      nextToken = resp.nextToken;
    } while (nextToken);

    if (names.length === 0) return { projects: [] };

    const described = await chunks(names, 25, async (chunk) => {
      const resp = await client.send(new BatchGetProjectsCommand({ names: chunk }));
      return resp.projects ?? [];
    });

    return { projects: described.map((p) => mapProject(p)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getProject(name: string): Promise<CodeBuildProject> {
  try {
    const resp = await getClient().send(new BatchGetProjectsCommand({ names: [name] }));
    const project = resp.projects?.[0];
    if (!project) {
      throw new ApiRequestError(`Project ${name} was not found.`, 'ResourceNotFoundException', 404);
    }
    return mapProject(project);
  } catch (err) {
    throw toApiError(err);
  }
}

async function createProject(payload: CodeBuildProjectPayload): Promise<{ name: string }> {
  validatePayload(payload);
  try {
    const resp = await getClient().send(new CreateProjectCommand(toCreateInput(payload)));
    return { name: resp.project?.name ?? payload.name.trim() };
  } catch (err) {
    throw toApiError(err);
  }
}

async function updateProject(payload: CodeBuildProjectPayload): Promise<{ name: string }> {
  validatePayload(payload);
  try {
    const resp = await getClient().send(new UpdateProjectCommand(toUpdateInput(payload)));
    return { name: resp.project?.name ?? payload.name.trim() };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteProject(name: string): Promise<{ ok: boolean }> {
  try {
    await getClient().send(new DeleteProjectCommand({ name }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ----------------------------------------------------------------- builds

async function listBuildsForProject(projectName: string): Promise<{ ids: string[] }> {
  try {
    const resp = await getClient().send(new ListBuildsForProjectCommand({ projectName, sortOrder: 'DESCENDING' }));
    return { ids: resp.ids ?? [] };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getBuilds(ids: string[]): Promise<{ builds: CodeBuildBuild[] }> {
  if (ids.length === 0) return { builds: [] };
  try {
    const described = await chunks(ids, 100, async (chunk) => {
      const resp = await getClient().send(new BatchGetBuildsCommand({ ids: chunk }));
      return resp.builds ?? [];
    });
    return { builds: described.map((b) => mapBuild(b)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getBuild(id: string): Promise<CodeBuildBuild> {
  try {
    const resp = await getClient().send(new BatchGetBuildsCommand({ ids: [id] }));
    const build = resp.builds?.[0];
    if (!build) {
      throw new ApiRequestError(`Build ${id} was not found.`, 'ResourceNotFoundException', 404);
    }
    return mapBuild(build);
  } catch (err) {
    throw toApiError(err);
  }
}

async function startBuild(payload: {
  projectName: string;
  buildspecOverride?: string;
  environmentVariables?: BuildEnvironmentVariable[];
  sourceVersion?: string;
}): Promise<{ buildId: string }> {
  if (!payload.projectName.trim()) throw new ApiRequestError('A project is required.', 'BadRequest', 400);
  try {
    const resp = await getClient().send(
      new StartBuildCommand({
        projectName: payload.projectName,
        buildspecOverride: payload.buildspecOverride?.trim() || undefined,
        sourceVersion: payload.sourceVersion?.trim() || undefined,
        environmentVariablesOverride: payload.environmentVariables?.length
          ? payload.environmentVariables
              .filter((v) => v.name.trim())
              .map((v) => ({ name: v.name.trim(), value: v.value, type: v.type as never }))
          : undefined,
      }),
    );
    return { buildId: resp.build?.id ?? '' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function stopBuild(id: string): Promise<{ ok: boolean }> {
  try {
    await getClient().send(new StopBuildCommand({ id }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function retryBuild(id: string): Promise<{ buildId: string }> {
  try {
    const resp = await getClient().send(new RetryBuildCommand({ id }));
    return { buildId: resp.build?.id ?? '' };
  } catch (err) {
    throw toApiError(err);
  }
}

// --------------------------------------------------------------------- api

export const codeBuildApi = {
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
  listBuildsForProject,
  getBuilds,
  getBuild,
  startBuild,
  stopBuild,
  retryBuild,
};
