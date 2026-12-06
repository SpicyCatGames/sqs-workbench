import {
  ECRClient,
  type ECRClientConfig,
  type ImageIdentifier,
  type Repository,
  BatchDeleteImageCommand,
  BatchGetImageCommand,
  CreateRepositoryCommand,
  DeleteLifecyclePolicyCommand,
  DeleteRepositoryCommand,
  DeleteRepositoryPolicyCommand,
  DescribeImageScanFindingsCommand,
  DescribeImagesCommand,
  DescribeRepositoriesCommand,
  GetAuthorizationTokenCommand,
  GetLifecyclePolicyCommand,
  GetRepositoryPolicyCommand,
  ListTagsForResourceCommand,
  PutImageScanningConfigurationCommand,
  PutImageTagMutabilityCommand,
  PutLifecyclePolicyCommand,
  SetRepositoryPolicyCommand,
  StartImageScanCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-ecr';
import { ApiRequestError, toApiError } from './api';
import { loadSettings } from './settingsStore';

// ------------------------------------------------------------------ types

export interface EcrRepository {
  repositoryName: string;
  repositoryArn: string;
  registryId: string;
  repositoryUri: string;
  createdAt: string;
  imageTagMutability: string;
  scanOnPush: boolean;
  encryptionType: string;
  kmsKey: string;
  tags: Record<string, string>;
}

export interface EcrImage {
  /** The manifest digest — a repository can hold several tags for one digest. */
  digest: string;
  tags: string[];
  sizeBytes: number;
  pushedAt: string;
  mediaType: string;
  status: string;
  scanStatus: string;
}

export interface EcrScanFinding {
  name: string;
  severity: string;
  description: string;
  uri: string;
  attributes: { key: string; value: string }[];
}

export interface EcrScanResult {
  status: string;
  statusDescription: string;
  completedAt: string;
  findings: EcrScanFinding[];
  severityCounts: Record<string, number>;
}

export interface EcrCreateRepositoryPayload {
  repositoryName: string;
  imageTagMutability: string;
  scanOnPush: boolean;
  encryptionType: string;
  kmsKey?: string;
  tags?: Record<string, string>;
}

export interface EcrAuthorization {
  token: string;
  username: string;
  password: string;
  proxyEndpoint: string;
  registryHost: string;
  expiresAt: string;
}

// ---------------------------------------------------------------- client

let cachedClient: ECRClient | null = null;
let cachedClientKey = '';

function getEcrClient(): ECRClient {
  const s = loadSettings();
  const key = `${s.endpoint}|${s.region}|${s.accessKey}|${s.secretKey}`;
  if (cachedClient && cachedClientKey === key) return cachedClient;

  const config: ECRClientConfig = {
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

  cachedClient = new ECRClient(config);
  cachedClientKey = key;
  return cachedClient;
}

export function resetEcrClient(): void {
  cachedClient = null;
  cachedClientKey = '';
}

// ---------------------------------------------------------------- helpers

function iso(value?: Date | number | string): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'number') {
    // ECR returns epoch seconds for createdAt / imagePushedAt / scan timestamps.
    return new Date(value < 1e12 ? value * 1000 : value).toISOString();
  }
  if (value instanceof Date) return value.toISOString();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
}

function tagsToRecord(tags?: { Key?: string; Value?: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of tags ?? []) {
    if (t.Key) out[t.Key] = t.Value ?? '';
  }
  return out;
}

function tagsToList(tags?: Record<string, string>): { Key: string; Value: string }[] | undefined {
  if (!tags) return undefined;
  const entries = Object.entries(tags).filter(([k]) => k.trim());
  if (entries.length === 0) return undefined;
  return entries.map(([Key, Value]) => ({ Key, Value }));
}

function mapRepository(r: Repository): EcrRepository {
  return {
    repositoryName: r.repositoryName ?? '',
    repositoryArn: r.repositoryArn ?? '',
    registryId: r.registryId ?? '',
    repositoryUri: r.repositoryUri ?? '',
    createdAt: iso(r.createdAt),
    imageTagMutability: r.imageTagMutability ?? 'MUTABLE',
    scanOnPush: !!r.imageScanningConfiguration?.scanOnPush,
    encryptionType: r.encryptionConfiguration?.encryptionType ?? 'AES256',
    kmsKey: r.encryptionConfiguration?.kmsKey ?? '',
    tags: {},
  };
}

async function tagsFor(arn: string): Promise<Record<string, string>> {
  try {
    const resp = await getEcrClient().send(new ListTagsForResourceCommand({ resourceArn: arn }));
    return tagsToRecord(resp.tags);
  } catch {
    return {};
  }
}

// ----------------------------------------------------------- repositories

async function listRepositories(): Promise<{ repositories: EcrRepository[] }> {
  try {
    const client = getEcrClient();
    const repositories: EcrRepository[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(new DescribeRepositoriesCommand({ nextToken, maxResults: 100 }));
      for (const repo of resp.repositories ?? []) {
        repositories.push(mapRepository(repo));
      }
      nextToken = resp.nextToken;
    } while (nextToken);

    // Tags require one extra call per repository; keep it best-effort.
    for (const repo of repositories) {
      if (repo.repositoryArn) repo.tags = await tagsFor(repo.repositoryArn);
    }
    return { repositories };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getRepository(name: string): Promise<EcrRepository> {
  try {
    const resp = await getEcrClient().send(
      new DescribeRepositoriesCommand({ repositoryNames: [name] }),
    );
    const repo = resp.repositories?.[0];
    if (!repo) {
      throw new ApiRequestError(`Repository ${name} was not found.`, 'RepositoryNotFoundException', 404);
    }
    const mapped = mapRepository(repo);
    if (mapped.repositoryArn) mapped.tags = await tagsFor(mapped.repositoryArn);
    return mapped;
  } catch (err) {
    throw toApiError(err);
  }
}

async function createRepository(payload: EcrCreateRepositoryPayload): Promise<{ repositoryName: string }> {
  const name = payload.repositoryName.trim();
  if (!name) {
    throw new ApiRequestError('Repository name is required.', 'BadRequest', 400);
  }
  if (!/^[a-z0-9]+(?:[._/-][a-z0-9]+)*$/.test(name)) {
    throw new ApiRequestError(
      'Repository names must be lowercase, start with a letter or number, and may contain letters, numbers, hyphens, underscores, periods and slashes.',
      'BadRequest',
      400,
    );
  }
  if (payload.encryptionType === 'KMS' && !payload.kmsKey?.trim()) {
    throw new ApiRequestError('A KMS key ARN is required for KMS encryption.', 'BadRequest', 400);
  }
  try {
    const resp = await getEcrClient().send(
      new CreateRepositoryCommand({
        repositoryName: name,
        imageTagMutability: payload.imageTagMutability as never,
        imageScanningConfiguration: { scanOnPush: payload.scanOnPush },
        encryptionConfiguration:
          payload.encryptionType === 'KMS'
            ? { encryptionType: 'KMS', kmsKey: payload.kmsKey?.trim() }
            : { encryptionType: 'AES256' },
        tags: tagsToList(payload.tags),
      }),
    );
    return { repositoryName: resp.repository?.repositoryName ?? name };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteRepository(name: string, force: boolean): Promise<{ ok: boolean }> {
  try {
    await getEcrClient().send(new DeleteRepositoryCommand({ repositoryName: name, force }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ------------------------------------------------------------------ images

function mapImage(image: {
  imageDigest?: string;
  imageTags?: string[];
  imageSizeInBytes?: number;
  imagePushedAt?: Date | number;
  imageManifestMediaType?: string;
  imageStatus?: string;
  imageScanStatus?: { status?: string };
}): EcrImage {
  return {
    digest: image.imageDigest ?? '',
    tags: image.imageTags ?? [],
    sizeBytes: image.imageSizeInBytes ?? 0,
    pushedAt: iso(image.imagePushedAt),
    mediaType: image.imageManifestMediaType ?? '',
    status: image.imageStatus ?? 'ACTIVE',
    scanStatus: image.imageScanStatus?.status ?? '',
  };
}

async function listImages(
  repositoryName: string,
  tagStatus: 'ALL' | 'TAGGED' | 'UNTAGGED' = 'ALL',
): Promise<{ images: EcrImage[] }> {
  try {
    const client = getEcrClient();
    const images: EcrImage[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(
        new DescribeImagesCommand({
          repositoryName,
          nextToken,
          maxResults: 100,
          filter: tagStatus === 'ALL' ? undefined : { tagStatus },
        }),
      );
      for (const detail of resp.imageDetails ?? []) {
        images.push(mapImage(detail));
      }
      nextToken = resp.nextToken;
    } while (nextToken);
    images.sort((a, b) => (b.pushedAt || '').localeCompare(a.pushedAt || ''));
    return { images };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getImageManifest(
  repositoryName: string,
  imageId: ImageIdentifier,
): Promise<{ digest: string; manifest: string; mediaType: string }> {
  try {
    const resp = await getEcrClient().send(
      new BatchGetImageCommand({ repositoryName, imageIds: [imageId], acceptedMediaTypes: ['*/*'] }),
    );
    const image = resp.images?.[0];
    if (!image) {
      const reason = resp.failures?.[0]?.failureReason ?? 'Image not found.';
      throw new ApiRequestError(reason, resp.failures?.[0]?.failureCode ?? 'ImageNotFound', 404);
    }
    return {
      digest: image.imageId?.imageDigest ?? '',
      manifest: image.imageManifest ?? '',
      mediaType: image.imageManifestMediaType ?? '',
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteImages(repositoryName: string, imageIds: ImageIdentifier[]): Promise<{ deleted: number; failures: string[] }> {
  if (imageIds.length === 0) {
    throw new ApiRequestError('Select at least one image to delete.', 'BadRequest', 400);
  }
  try {
    const resp = await getEcrClient().send(
      new BatchDeleteImageCommand({ repositoryName, imageIds }),
    );
    return {
      deleted: resp.imageIds?.length ?? 0,
      failures: (resp.failures ?? []).map(
        (f) => `${f.imageId?.imageTag || f.imageId?.imageDigest || 'image'}: ${f.failureReason ?? f.failureCode ?? 'failed'}`,
      ),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function startImageScan(repositoryName: string, imageId: ImageIdentifier): Promise<{ status: string }> {
  try {
    const resp = await getEcrClient().send(
      new StartImageScanCommand({ repositoryName, imageId }),
    );
    return { status: resp.imageScanStatus?.status ?? 'IN_PROGRESS' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getScanFindings(repositoryName: string, imageId: ImageIdentifier): Promise<EcrScanResult> {
  try {
    const resp = await getEcrClient().send(
      new DescribeImageScanFindingsCommand({ repositoryName, imageId }),
    );
    return {
      status: resp.imageScanStatus?.status ?? '',
      statusDescription: resp.imageScanStatus?.description ?? '',
      completedAt: iso(resp.imageScanFindings?.imageScanCompletedAt),
      findings: (resp.imageScanFindings?.findings ?? []).map((f) => ({
        name: f.name ?? '',
        severity: f.severity ?? '',
        description: f.description ?? '',
        uri: f.uri ?? '',
        attributes: (f.attributes ?? []).map((a) => ({ key: a.key ?? '', value: a.value ?? '' })),
      })),
      severityCounts: (resp.imageScanFindings?.findingSeverityCounts ?? {}) as Record<string, number>,
    };
  } catch (err) {
    throw toApiError(err);
  }
}

// ------------------------------------------------------ scanning/mutability

async function putImageScanningConfiguration(
  repositoryName: string,
  scanOnPush: boolean,
): Promise<{ ok: boolean }> {
  try {
    await getEcrClient().send(
      new PutImageScanningConfigurationCommand({
        repositoryName,
        imageScanningConfiguration: { scanOnPush },
      }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function putImageTagMutability(
  repositoryName: string,
  imageTagMutability: string,
): Promise<{ ok: boolean }> {
  try {
    await getEcrClient().send(
      new PutImageTagMutabilityCommand({ repositoryName, imageTagMutability: imageTagMutability as never }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ------------------------------------------------------- repository policy

async function getRepositoryPolicy(repositoryName: string): Promise<{ policyText: string }> {
  try {
    const resp = await getEcrClient().send(new GetRepositoryPolicyCommand({ repositoryName }));
    return { policyText: resp.policyText ?? '' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function setRepositoryPolicy(repositoryName: string, policyText: string): Promise<{ ok: boolean }> {
  const text = policyText.trim();
  if (!text) {
    throw new ApiRequestError('Repository policy text is required.', 'BadRequest', 400);
  }
  try {
    JSON.parse(text);
  } catch {
    throw new ApiRequestError('Repository policy must be valid JSON.', 'InvalidParameterException', 400);
  }
  try {
    await getEcrClient().send(new SetRepositoryPolicyCommand({ repositoryName, policyText: text }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteRepositoryPolicy(repositoryName: string): Promise<{ ok: boolean }> {
  try {
    await getEcrClient().send(new DeleteRepositoryPolicyCommand({ repositoryName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// -------------------------------------------------------- lifecycle policy

async function getLifecyclePolicy(repositoryName: string): Promise<{ policyText: string; lastEvaluatedAt: string }> {
  try {
    const resp = await getEcrClient().send(new GetLifecyclePolicyCommand({ repositoryName }));
    return {
      policyText: resp.lifecyclePolicyText ?? '',
      lastEvaluatedAt: iso(resp.lastEvaluatedAt),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function putLifecyclePolicy(repositoryName: string, policyText: string): Promise<{ ok: boolean }> {
  const text = policyText.trim();
  if (!text) {
    throw new ApiRequestError('Lifecycle policy text is required.', 'BadRequest', 400);
  }
  try {
    const parsed = JSON.parse(text) as { rules?: unknown[] };
    if (!Array.isArray(parsed.rules) || parsed.rules.length === 0) {
      throw new Error('missing rules');
    }
  } catch {
    throw new ApiRequestError(
      'Lifecycle policy must be JSON with a non-empty "rules" array, for example { "rules": [ ... ] }.',
      'InvalidParameterException',
      400,
    );
  }
  try {
    await getEcrClient().send(
      new PutLifecyclePolicyCommand({ repositoryName, lifecyclePolicyText: text }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteLifecyclePolicy(repositoryName: string): Promise<{ ok: boolean }> {
  try {
    await getEcrClient().send(new DeleteLifecyclePolicyCommand({ repositoryName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// -------------------------------------------------------------------- tags

async function listTags(repositoryArn: string): Promise<{ tags: Record<string, string> }> {
  try {
    const resp = await getEcrClient().send(new ListTagsForResourceCommand({ resourceArn: repositoryArn }));
    return { tags: tagsToRecord(resp.tags) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function tagResource(repositoryArn: string, tags: Record<string, string>): Promise<{ ok: boolean }> {
  const list = tagsToList(tags);
  if (!list) throw new ApiRequestError('At least one tag is required.', 'BadRequest', 400);
  try {
    await getEcrClient().send(new TagResourceCommand({ resourceArn: repositoryArn, tags: list }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function untagResource(repositoryArn: string, tagKeys: string[]): Promise<{ ok: boolean }> {
  if (tagKeys.length === 0) throw new ApiRequestError('Select at least one tag to remove.', 'BadRequest', 400);
  try {
    await getEcrClient().send(new UntagResourceCommand({ resourceArn: repositoryArn, tagKeys }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ------------------------------------------------------------ authorization

/** Decode the registry auth token: "AWS:<password>" base64 encoded. */
async function getAuthorizationToken(): Promise<EcrAuthorization> {
  try {
    const resp = await getEcrClient().send(new GetAuthorizationTokenCommand({}));
    const data = resp.authorizationData?.[0];
    if (!data?.authorizationToken) {
      throw new ApiRequestError('The endpoint did not return an authorization token.', 'BadRequest', 502);
    }
    const decoded = atob(data.authorizationToken);
    const idx = decoded.indexOf(':');
    const proxyEndpoint = data.proxyEndpoint ?? '';
    return {
      token: data.authorizationToken,
      username: idx === -1 ? decoded : decoded.slice(0, idx),
      password: idx === -1 ? '' : decoded.slice(idx + 1),
      proxyEndpoint,
      registryHost: proxyEndpoint.replace(/^https?:\/\//, '').replace(/\/+$/, ''),
      expiresAt: iso(data.expiresAt),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

// -------------------------------------------------------------------- api

export const ecrApi = {
  listRepositories,
  getRepository,
  createRepository,
  deleteRepository,
  listImages,
  getImageManifest,
  deleteImages,
  startImageScan,
  getScanFindings,
  putImageScanningConfiguration,
  putImageTagMutability,
  getRepositoryPolicy,
  setRepositoryPolicy,
  deleteRepositoryPolicy,
  getLifecyclePolicy,
  putLifecyclePolicy,
  deleteLifecyclePolicy,
  listTags,
  tagResource,
  untagResource,
  getAuthorizationToken,
};
