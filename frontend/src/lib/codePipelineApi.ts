import {
  CodePipelineClient,
  type CodePipelineClientConfig,
  type ActionTypeId,
  type PipelineDeclaration,
  type StageDeclaration,
  CreatePipelineCommand,
  DeletePipelineCommand,
  DisableStageTransitionCommand,
  EnableStageTransitionCommand,
  GetPipelineCommand,
  GetPipelineExecutionCommand,
  GetPipelineStateCommand,
  ListActionExecutionsCommand,
  ListPipelineExecutionsCommand,
  ListPipelinesCommand,
  ListTagsForResourceCommand,
  PutApprovalResultCommand,
  RetryStageExecutionCommand,
  StartPipelineExecutionCommand,
  StopPipelineExecutionCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdatePipelineCommand,
} from '@aws-sdk/client-codepipeline';
import { ApiRequestError, toApiError } from './api';
import { loadSettings } from './settingsStore';

// ------------------------------------------------------------------ types

export interface PipelineAction {
  name: string;
  category: string;
  owner: string;
  provider: string;
  version: string;
  runOrder: number;
  configuration: Record<string, string>;
  inputArtifacts: string[];
  outputArtifacts: string[];
  region?: string;
  roleArn?: string;
}

export interface PipelineStage {
  name: string;
  actions: PipelineAction[];
}

export interface PipelineDefinition {
  name: string;
  roleArn: string;
  artifactStoreType: string;
  artifactStoreLocation: string;
  stages: PipelineStage[];
}

export interface PipelineSummary {
  name: string;
  version: number;
  created: string;
  updated: string;
  arn: string;
  stageCount: number;
  lastExecutionStatus: string;
  lastExecutionId: string;
}

export interface SourceRevision {
  actionName: string;
  revisionId: string;
  revisionSummary: string;
  revisionUrl: string;
}

export interface PipelineExecutionSummary {
  id: string;
  status: string;
  statusSummary: string;
  startTime: string;
  lastUpdateTime: string;
  triggerType: string;
  triggerDetail: string;
  sourceRevisions: SourceRevision[];
  executionMode: string;
}

export interface PipelineActionExecution {
  id: string;
  stageName: string;
  actionName: string;
  status: string;
  startTime: string;
  lastUpdateTime: string;
  summary: string;
  errorCode: string;
  errorMessage: string;
  inputArtifacts: string[];
  outputArtifacts: string[];
}

export interface PipelineExecutionDetail {
  summary: PipelineExecutionSummary;
  actions: PipelineActionExecution[];
}

export interface PipelineActionState {
  name: string;
  status: string;
  summary: string;
  lastStatusChange: string;
  percentComplete?: number;
  token?: string;
  actionExecutionId?: string;
}

export interface PipelineStageState {
  name: string;
  transitionEnabled: boolean;
  transitionReason: string;
  status: string;
  executionId: string;
  actions: PipelineActionState[];
}

export interface PipelineState {
  name: string;
  version: number;
  created: string;
  updated: string;
  stages: PipelineStageState[];
}

export interface PipelineTag {
  key: string;
  value: string;
}

// ---------------------------------------------------------------- client

let cachedClient: CodePipelineClient | null = null;
let cachedClientKey = '';

function getClient(): CodePipelineClient {
  const s = loadSettings();
  const key = `${s.endpoint}|${s.region}|${s.accessKey}|${s.secretKey}`;
  if (cachedClient && cachedClientKey === key) return cachedClient;

  const config: CodePipelineClientConfig = {
    region: s.region.trim() || 'us-east-1',
    credentials: {
      accessKeyId: s.accessKey.trim() || 'test',
      secretAccessKey: s.secretKey,
    },
  };
  const endpoint = s.endpoint.trim().replace(/\/+$/, '');
  if (endpoint) config.endpoint = endpoint;

  cachedClient = new CodePipelineClient(config);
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

function toActionTypeId(a: PipelineAction): ActionTypeId {
  return {
    category: a.category as never,
    owner: a.owner as never,
    provider: a.provider,
    version: a.version || '1',
  };
}

function toStageDeclaration(stage: PipelineStage): StageDeclaration {
  return {
    name: stage.name.trim(),
    actions: stage.actions.map((a) => ({
      name: a.name.trim(),
      actionTypeId: toActionTypeId(a),
      runOrder: a.runOrder || 1,
      configuration: Object.keys(a.configuration).length ? a.configuration : undefined,
      inputArtifacts: a.inputArtifacts.map((name) => ({ name })),
      outputArtifacts: a.outputArtifacts.map((name) => ({ name })),
      region: a.region?.trim() || undefined,
      roleArn: a.roleArn?.trim() || undefined,
    })),
  };
}

function toPipelineDeclaration(def: PipelineDefinition): PipelineDeclaration {
  return {
    name: def.name.trim(),
    roleArn: def.roleArn.trim(),
    artifactStore: { type: def.artifactStoreType as never, location: def.artifactStoreLocation.trim() },
    stages: def.stages.map(toStageDeclaration),
  };
}

function mapDefinition(p: {
  name?: string;
  roleArn?: string;
  artifactStore?: { type?: string; location?: string };
  stages?: { name?: string; actions?: unknown[] }[];
}): PipelineDefinition {
  return {
    name: p.name ?? '',
    roleArn: p.roleArn ?? '',
    artifactStoreType: p.artifactStore?.type ?? 'S3',
    artifactStoreLocation: p.artifactStore?.location ?? '',
    stages: (p.stages ?? []).map((s) => ({
      name: s.name ?? '',
      actions: (s.actions ?? []).map((raw) => {
        const a = raw as {
          name?: string;
          actionTypeId?: { category?: string; owner?: string; provider?: string; version?: string };
          runOrder?: number;
          configuration?: Record<string, string>;
          inputArtifacts?: { name?: string }[];
          outputArtifacts?: { name?: string }[];
          region?: string;
          roleArn?: string;
        };
        return {
          name: a.name ?? '',
          category: a.actionTypeId?.category ?? '',
          owner: a.actionTypeId?.owner ?? 'AWS',
          provider: a.actionTypeId?.provider ?? '',
          version: a.actionTypeId?.version ?? '1',
          runOrder: a.runOrder ?? 1,
          configuration: a.configuration ?? {},
          inputArtifacts: (a.inputArtifacts ?? []).map((i) => i.name ?? '').filter(Boolean),
          outputArtifacts: (a.outputArtifacts ?? []).map((o) => o.name ?? '').filter(Boolean),
          region: a.region,
          roleArn: a.roleArn,
        };
      }),
    })),
  };
}

/** Pretty-printed AWS pipeline declaration, used by the JSON editor. */
export function pipelineDeclarationJson(def: PipelineDefinition): string {
  return JSON.stringify(toPipelineDeclaration(def), null, 2);
}

/** Parse a pipeline declaration (as shown by GetPipeline) back into the editable shape. */
export function parsePipelineDeclaration(raw: unknown, fallbackName: string): PipelineDefinition {
  if (!raw || typeof raw !== 'object') {
    throw new ApiRequestError('The pipeline definition must be a JSON object.', 'BadRequest', 400);
  }
  const obj = raw as Record<string, unknown>;
  const inner = (obj.pipeline ?? obj) as Parameters<typeof mapDefinition>[0];
  const def = mapDefinition(inner);
  return { ...def, name: def.name || fallbackName };
}

function validateDefinition(def: PipelineDefinition): void {
  if (!def.name.trim()) throw new ApiRequestError('Pipeline name is required.', 'BadRequest', 400);
  if (!/^[A-Za-z0-9.@_-]{1,100}$/.test(def.name.trim())) {
    throw new ApiRequestError(
      'Pipeline names can only contain letters, numbers and the characters . @ - _ (up to 100).',
      'BadRequest',
      400,
    );
  }
  if (!def.roleArn.trim()) throw new ApiRequestError('A service role ARN is required.', 'BadRequest', 400);
  if (!def.artifactStoreLocation.trim()) {
    throw new ApiRequestError('An artifact store bucket is required.', 'BadRequest', 400);
  }
  if (def.stages.length < 2) {
    throw new ApiRequestError('A pipeline needs at least two stages.', 'BadRequest', 400);
  }
  const seen = new Set<string>();
  for (const stage of def.stages) {
    if (!stage.name.trim()) throw new ApiRequestError('Every stage needs a name.', 'BadRequest', 400);
    if (seen.has(stage.name.trim().toLowerCase())) {
      throw new ApiRequestError(`Stage names must be unique ("${stage.name}" is repeated).`, 'BadRequest', 400);
    }
    seen.add(stage.name.trim().toLowerCase());
    if (stage.actions.length === 0) {
      throw new ApiRequestError(`Stage "${stage.name}" needs at least one action.`, 'BadRequest', 400);
    }
    const actionNames = new Set<string>();
    for (const action of stage.actions) {
      if (!action.name.trim()) {
        throw new ApiRequestError(`Every action in stage "${stage.name}" needs a name.`, 'BadRequest', 400);
      }
      if (actionNames.has(action.name.trim().toLowerCase())) {
        throw new ApiRequestError(
          `Action names must be unique within stage "${stage.name}".`,
          'BadRequest',
          400,
        );
      }
      actionNames.add(action.name.trim().toLowerCase());
      if (!action.provider.trim()) {
        throw new ApiRequestError(`Action "${action.name}" needs a provider.`, 'BadRequest', 400);
      }
    }
  }
}

async function chunks<T, R>(items: T[], size: number, fn: (chunk: T[]) => Promise<R[]>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await fn(items.slice(i, i + size))));
  }
  return out;
}

// -------------------------------------------------------------- pipelines

async function listPipelines(): Promise<{ pipelines: PipelineSummary[] }> {
  try {
    const client = getClient();
    const summaries: { name: string; version: number; created: Date; updated: Date }[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(new ListPipelinesCommand({ nextToken }));
      summaries.push(...(resp.pipelines ?? []).map((p) => ({
        name: p.name ?? '',
        version: p.version ?? 0,
        created: p.created ?? new Date(0),
        updated: p.updated ?? new Date(0),
      })));
      nextToken = resp.nextToken;
    } while (nextToken);

    const names = summaries.map((p) => p.name).filter(Boolean);
    const states = await chunks(names, 8, async (chunk) => {
      const results = await Promise.all(
        chunk.map(async (name) => {
          try {
            return { name, state: await getPipelineState(name) };
          } catch {
            return { name, state: null as PipelineState | null };
          }
        }),
      );
      return results;
    });
    const stateByName = new Map(states.map((s) => [s.name, s.state]));

    const pipelines: PipelineSummary[] = summaries.map((p) => {
      const state = stateByName.get(p.name);
      const running = state?.stages.find((s) => s.status === 'InProgress');
      const failed = state?.stages.find((s) => s.status === 'Failed');
      const lastStage = [...(state?.stages ?? [])]
        .reverse()
        .find((s) => s.executionId);
      return {
        name: p.name,
        version: p.version,
        created: iso(p.created),
        updated: iso(p.updated),
        arn: `arn:aws:codepipeline:${loadSettings().region || 'us-east-1'}:000000000000:${p.name}`,
        stageCount: state?.stages.length ?? 0,
        lastExecutionStatus: running ? 'InProgress' : failed ? 'Failed' : lastStage?.status ?? '',
        lastExecutionId: lastStage?.executionId ?? '',
      };
    });

    return { pipelines };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getPipeline(name: string): Promise<{ definition: PipelineDefinition; arn: string; created: string; updated: string; version: number }> {
  try {
    const resp = await getClient().send(new GetPipelineCommand({ name }));
    if (!resp.pipeline) {
      throw new ApiRequestError(`Pipeline ${name} was not found.`, 'PipelineNotFoundException', 404);
    }
    return {
      definition: mapDefinition(resp.pipeline),
      arn: resp.metadata?.pipelineArn ?? '',
      created: iso(resp.metadata?.created),
      updated: iso(resp.metadata?.updated),
      version: 0,
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createPipeline(def: PipelineDefinition): Promise<{ name: string }> {
  validateDefinition(def);
  try {
    const resp = await getClient().send(new CreatePipelineCommand({ pipeline: toPipelineDeclaration(def) }));
    return { name: resp.pipeline?.name ?? def.name.trim() };
  } catch (err) {
    throw toApiError(err);
  }
}

async function updatePipeline(def: PipelineDefinition): Promise<{ name: string; version: number }> {
  validateDefinition(def);
  try {
    const resp = await getClient().send(new UpdatePipelineCommand({ pipeline: toPipelineDeclaration(def) }));
    return { name: resp.pipeline?.name ?? def.name.trim(), version: 0 };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deletePipeline(name: string): Promise<{ ok: boolean }> {
  try {
    await getClient().send(new DeletePipelineCommand({ name }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// -------------------------------------------------------------- execution

async function listExecutions(name: string): Promise<{ executions: PipelineExecutionSummary[] }> {
  try {
    const resp = await getClient().send(new ListPipelineExecutionsCommand({ pipelineName: name, maxResults: 100 }));
    const executions: PipelineExecutionSummary[] = (resp.pipelineExecutionSummaries ?? []).map((e) => ({
      id: e.pipelineExecutionId ?? '',
      status: e.status ?? '',
      statusSummary: e.statusSummary ?? '',
      startTime: iso(e.startTime),
      lastUpdateTime: iso(e.lastUpdateTime),
      triggerType: e.trigger?.triggerType ?? '',
      triggerDetail: e.trigger?.triggerDetail ?? '',
      sourceRevisions: (e.sourceRevisions ?? []).map((r) => ({
        actionName: r.actionName ?? '',
        revisionId: r.revisionId ?? '',
        revisionSummary: r.revisionSummary ?? '',
        revisionUrl: r.revisionUrl ?? '',
      })),
      executionMode: e.executionMode ?? '',
    }));
    return { executions };
  } catch (err) {
    throw toApiError(err);
  }
}

function mapActionExecution(d: {
  actionExecutionId?: string;
  stageName?: string;
  actionName?: string;
  status?: string;
  startTime?: Date;
  lastUpdateTime?: Date;
  input?: { configuration?: Record<string, string>; region?: string; roleArn?: string };
  output?: {
    executionResult?: {
      externalExecutionId?: string;
      externalExecutionSummary?: string;
      errorDetails?: { code?: string; message?: string };
    };
    outputArtifacts?: { name?: string }[];
    inputArtifacts?: { name?: string }[];
  };
}): PipelineActionExecution {
  return {
    id: d.actionExecutionId ?? '',
    stageName: d.stageName ?? '',
    actionName: d.actionName ?? '',
    status: d.status ?? '',
    startTime: iso(d.startTime),
    lastUpdateTime: iso(d.lastUpdateTime),
    summary: d.output?.executionResult?.externalExecutionSummary ?? '',
    errorCode: d.output?.executionResult?.errorDetails?.code ?? '',
    errorMessage: d.output?.executionResult?.errorDetails?.message ?? '',
    inputArtifacts: (d.output?.inputArtifacts ?? []).map((a) => a.name ?? '').filter(Boolean),
    outputArtifacts: (d.output?.outputArtifacts ?? []).map((a) => a.name ?? '').filter(Boolean),
  };
}

async function getExecution(name: string, executionId: string): Promise<PipelineExecutionDetail> {
  try {
    const client = getClient();
    const [execResp, actionsResp] = await Promise.all([
      client.send(new GetPipelineExecutionCommand({ pipelineName: name, pipelineExecutionId: executionId })),
      client
        .send(
          new ListActionExecutionsCommand({
            pipelineName: name,
            filter: { pipelineExecutionId: executionId },
          }),
        )
        .catch(() => ({ actionExecutionDetails: [] })),
    ]);

    const ex = execResp.pipelineExecution;
    if (!ex) {
      throw new ApiRequestError(`Execution ${executionId} was not found.`, 'PipelineExecutionNotFoundException', 404);
    }
    return {
      summary: {
        id: ex.pipelineExecutionId ?? executionId,
        status: ex.status ?? '',
        statusSummary: ex.statusSummary ?? '',
        startTime: '',
        lastUpdateTime: '',
        triggerType: ex.trigger?.triggerType ?? '',
        triggerDetail: ex.trigger?.triggerDetail ?? '',
        sourceRevisions: (ex.artifactRevisions ?? []).map((r) => ({
          actionName: r.name ?? '',
          revisionId: r.revisionId ?? '',
          revisionSummary: r.revisionSummary ?? '',
          revisionUrl: r.revisionUrl ?? '',
        })),
        executionMode: ex.executionMode ?? '',
      },
      actions: (actionsResp.actionExecutionDetails ?? []).map((d) => mapActionExecution(d)),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getPipelineState(name: string): Promise<PipelineState> {
  try {
    const resp = await getClient().send(new GetPipelineStateCommand({ name }));
    return {
      name: resp.pipelineName ?? name,
      version: resp.pipelineVersion ?? 0,
      created: iso(resp.created),
      updated: iso(resp.updated),
      stages: (resp.stageStates ?? []).map((s) => ({
        name: s.stageName ?? '',
        transitionEnabled: s.inboundTransitionState?.enabled !== false,
        transitionReason: s.inboundTransitionState?.disabledReason ?? '',
        status: s.latestExecution?.status ?? '',
        executionId: s.latestExecution?.pipelineExecutionId ?? '',
        actions: (s.actionStates ?? []).map((a) => ({
          name: a.actionName ?? '',
          status: a.latestExecution?.status ?? '',
          summary: a.latestExecution?.summary ?? '',
          lastStatusChange: iso(a.latestExecution?.lastStatusChange),
          percentComplete: a.latestExecution?.percentComplete,
          token: a.latestExecution?.token,
          actionExecutionId: a.latestExecution?.actionExecutionId,
        })),
      })),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function startExecution(name: string): Promise<{ executionId: string }> {
  try {
    const resp = await getClient().send(new StartPipelineExecutionCommand({ name }));
    return { executionId: resp.pipelineExecutionId ?? '' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function stopExecution(name: string, executionId: string, reason?: string): Promise<{ ok: boolean }> {
  try {
    await getClient().send(
      new StopPipelineExecutionCommand({
        pipelineName: name,
        pipelineExecutionId: executionId,
        reason: reason?.trim() || undefined,
      }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function retryStage(
  name: string,
  stageName: string,
  executionId: string,
  mode: 'FAILED_ACTIONS' | 'ALL_ACTIONS' = 'FAILED_ACTIONS',
): Promise<{ executionId: string }> {
  try {
    const resp = await getClient().send(
      new RetryStageExecutionCommand({
        pipelineName: name,
        stageName,
        pipelineExecutionId: executionId,
        retryMode: mode,
      }),
    );
    return { executionId: resp.pipelineExecutionId ?? executionId };
  } catch (err) {
    throw toApiError(err);
  }
}

async function putApproval(
  name: string,
  stageName: string,
  actionName: string,
  token: string,
  status: 'Approved' | 'Rejected',
  summary: string,
): Promise<{ ok: boolean }> {
  try {
    await getClient().send(
      new PutApprovalResultCommand({
        pipelineName: name,
        stageName,
        actionName,
        token,
        result: { status, summary: summary.trim() || (status === 'Approved' ? 'Approved' : 'Rejected') },
      }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function setStageTransition(
  name: string,
  stageName: string,
  enabled: boolean,
  reason?: string,
): Promise<{ ok: boolean }> {
  try {
    const client = getClient();
    if (enabled) {
      await client.send(new EnableStageTransitionCommand({ pipelineName: name, stageName, transitionType: 'Inbound' }));
    } else {
      await client.send(
        new DisableStageTransitionCommand({
          pipelineName: name,
          stageName,
          transitionType: 'Inbound',
          reason: reason?.trim() || 'Disabled from AWS Workbench',
        }),
      );
    }
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ------------------------------------------------------------------- tags

async function listTags(arn: string): Promise<{ tags: PipelineTag[] }> {
  try {
    const resp = await getClient().send(new ListTagsForResourceCommand({ resourceArn: arn }));
    return { tags: (resp.tags ?? []).map((t) => ({ key: t.key ?? '', value: t.value ?? '' })) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function tagResource(arn: string, tags: Record<string, string>): Promise<{ ok: boolean }> {
  const entries = Object.entries(tags).filter(([k]) => k.trim());
  if (entries.length === 0) throw new ApiRequestError('At least one tag is required.', 'BadRequest', 400);
  try {
    await getClient().send(
      new TagResourceCommand({
        resourceArn: arn,
        tags: entries.map(([key, value]) => ({ key, value })),
      }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function untagResource(arn: string, keys: string[]): Promise<{ ok: boolean }> {
  try {
    await getClient().send(new UntagResourceCommand({ resourceArn: arn, tagKeys: keys }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// --------------------------------------------------------------------- api

export const codePipelineApi = {
  listPipelines,
  getPipeline,
  createPipeline,
  updatePipeline,
  deletePipeline,
  listExecutions,
  getExecution,
  getPipelineState,
  startExecution,
  stopExecution,
  retryStage,
  putApproval,
  setStageTransition,
  listTags,
  tagResource,
  untagResource,
};
