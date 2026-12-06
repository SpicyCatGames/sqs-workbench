import {
  IAMClient,
  type IAMClientConfig,
  AddRoleToInstanceProfileCommand,
  AddUserToGroupCommand,
  AttachGroupPolicyCommand,
  AttachRolePolicyCommand,
  AttachUserPolicyCommand,
  CreateAccessKeyCommand,
  CreateAccountAliasCommand,
  CreateGroupCommand,
  CreateInstanceProfileCommand,
  CreateLoginProfileCommand,
  CreatePolicyCommand,
  CreatePolicyVersionCommand,
  CreateRoleCommand,
  CreateUserCommand,
  DeleteAccessKeyCommand,
  DeleteAccountAliasCommand,
  DeleteAccountPasswordPolicyCommand,
  DeleteGroupCommand,
  DeleteGroupPolicyCommand,
  DeleteInstanceProfileCommand,
  DeleteLoginProfileCommand,
  DeletePolicyCommand,
  DeletePolicyVersionCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  DeleteUserCommand,
  DeleteUserPolicyCommand,
  DetachGroupPolicyCommand,
  DetachRolePolicyCommand,
  DetachUserPolicyCommand,
  GenerateCredentialReportCommand,
  GetAccountPasswordPolicyCommand,
  GetAccountSummaryCommand,
  GetCredentialReportCommand,
  GetGroupCommand,
  GetLoginProfileCommand,
  GetPolicyCommand,
  GetPolicyVersionCommand,
  GetRoleCommand,
  GetUserCommand,
  GetUserPolicyCommand,
  GetGroupPolicyCommand,
  GetRolePolicyCommand,
  ListAccessKeysCommand,
  ListAccountAliasesCommand,
  ListAttachedGroupPoliciesCommand,
  ListAttachedRolePoliciesCommand,
  ListAttachedUserPoliciesCommand,
  ListEntitiesForPolicyCommand,
  ListGroupPoliciesCommand,
  ListGroupsCommand,
  ListGroupsForUserCommand,
  ListInstanceProfilesCommand,
  ListInstanceProfilesForRoleCommand,
  ListMFADevicesCommand,
  ListPoliciesCommand,
  ListPolicyTagsCommand,
  ListPolicyVersionsCommand,
  ListRolePoliciesCommand,
  ListRoleTagsCommand,
  ListRolesCommand,
  ListUserPoliciesCommand,
  ListUserTagsCommand,
  ListUsersCommand,
  PutGroupPolicyCommand,
  PutRolePolicyCommand,
  PutUserPolicyCommand,
  RemoveRoleFromInstanceProfileCommand,
  RemoveUserFromGroupCommand,
  SetDefaultPolicyVersionCommand,
  TagPolicyCommand,
  TagRoleCommand,
  TagUserCommand,
  UntagPolicyCommand,
  UntagRoleCommand,
  UntagUserCommand,
  UpdateAccessKeyCommand,
  UpdateAccountPasswordPolicyCommand,
  UpdateAssumeRolePolicyCommand,
  UpdateLoginProfileCommand,
  UpdateRoleCommand,
  type AccessKeyMetadata as AwsAccessKeyMetadata,
  type AttachedPolicy as AwsAttachedPolicy,
  type Group as AwsGroup,
  type InstanceProfile as AwsInstanceProfile,
  type MFADevice as AwsMFADevice,
  type Policy as AwsPolicy,
  type PolicyVersion as AwsPolicyVersion,
  type Role as AwsRole,
  type Tag as AwsTag,
  type User as AwsUser,
} from '@aws-sdk/client-iam';
import { ApiRequestError, toApiError } from './api';
import { loadSettings } from './settingsStore';

// ------------------------------------------------------------------ types

export interface IamAttachedPolicy {
  name: string;
  arn: string;
}

export interface IamAccessKey {
  accessKeyId: string;
  status: string;
  createDate: string;
}

export interface IamMfaDevice {
  userName: string;
  serialNumber: string;
  enableDate: string;
}

export interface IamUserSummary {
  userName: string;
  userId: string;
  arn: string;
  path: string;
  createDate: string;
  passwordLastUsed: string;
}

export interface IamUserDetail extends IamUserSummary {
  groups: string[];
  attachedPolicies: IamAttachedPolicy[];
  inlinePolicyNames: string[];
  accessKeys: IamAccessKey[];
  mfaDevices: IamMfaDevice[];
  hasLoginProfile: boolean;
  loginProfileCreated: string;
  tags: Record<string, string>;
}

export interface IamGroupSummary {
  groupName: string;
  groupId: string;
  arn: string;
  path: string;
  createDate: string;
}

export interface IamGroupDetail extends IamGroupSummary {
  users: IamUserSummary[];
  attachedPolicies: IamAttachedPolicy[];
  inlinePolicyNames: string[];
}

export interface IamRoleSummary {
  roleName: string;
  roleId: string;
  arn: string;
  path: string;
  description: string;
  createDate: string;
  maxSessionDuration: number;
}

export interface IamRoleDetail extends IamRoleSummary {
  assumeRolePolicyDocument: string;
  attachedPolicies: IamAttachedPolicy[];
  inlinePolicyNames: string[];
  instanceProfiles: string[];
  tags: Record<string, string>;
}

export interface IamPolicySummary {
  policyName: string;
  policyId: string;
  arn: string;
  path: string;
  defaultVersionId: string;
  attachmentCount: number;
  isAttachable: boolean;
  isAwsManaged: boolean;
  description: string;
  createDate: string;
  updateDate: string;
}

export interface IamPolicyVersion {
  versionId: string;
  isDefault: boolean;
  createDate: string;
  document: string;
}

export interface IamPolicyDetail extends IamPolicySummary {
  versions: IamPolicyVersion[];
  defaultDocument: string;
  attachedUsers: string[];
  attachedGroups: string[];
  attachedRoles: string[];
  tags: Record<string, string>;
}

export interface IamInstanceProfile {
  name: string;
  id: string;
  arn: string;
  path: string;
  roles: string[];
  createDate: string;
}

export interface IamPasswordPolicy {
  minimumPasswordLength?: number;
  requireSymbols?: boolean;
  requireNumbers?: boolean;
  requireUppercaseCharacters?: boolean;
  requireLowercaseCharacters?: boolean;
  allowUsersToChangePassword?: boolean;
  hardExpiry?: boolean;
  maxPasswordAge?: number;
  passwordReusePrevention?: number;
}

export interface IamAccountSummary {
  counts: Record<string, number>;
}

export interface CreateAccessKeyResult {
  accessKeyId: string;
  secretAccessKey: string;
  status: string;
}

// ------------------------------------------------------------------ client

let cachedClient: IAMClient | null = null;
let cachedClientKey = '';

function getIamClient(): IAMClient {
  const s = loadSettings();
  const key = `${s.endpoint}|${s.region}|${s.accessKey}|${s.secretKey}`;
  if (cachedClient && cachedClientKey === key) return cachedClient;

  const config: IAMClientConfig = {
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

  cachedClient = new IAMClient(config);
  cachedClientKey = key;
  return cachedClient;
}

export function resetIamClient(): void {
  cachedClient = null;
  cachedClientKey = '';
}

// ---------------------------------------------------------------- helpers

function iso(date: Date | undefined): string {
  return date ? date.toISOString() : '';
}

function tagMap(tags?: AwsTag[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const tag of tags ?? []) {
    if (tag.Key) out[tag.Key] = tag.Value ?? '';
  }
  return out;
}

function attachedOf(policies?: AwsAttachedPolicy[]): IamAttachedPolicy[] {
  return (policies ?? []).map((p) => ({ name: p.PolicyName ?? '', arn: p.PolicyArn ?? '' }));
}

/** IAM policy documents come back URL-encoded — decode so they can be displayed/edited as JSON. */
export function decodePolicyDocument(doc: string | undefined): string {
  if (!doc) return '';
  try {
    return decodeURIComponent(doc);
  } catch {
    return doc;
  }
}

/** Pretty-print a policy JSON document; returns the original text when it is not valid JSON. */
export function prettyPolicyDocument(doc: string): string {
  try {
    return JSON.stringify(JSON.parse(doc), null, 2);
  } catch {
    return doc;
  }
}

/** Validate that a string is a well-formed IAM policy document object. Returns an error message or ''. */
export function validatePolicyJson(text: string): string {
  if (!text.trim()) return 'A policy document is required.';
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return 'The policy document is not valid JSON.';
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return 'The policy document must be a JSON object with a Statement element.';
  }
  const record = parsed as Record<string, unknown>;
  if (!('Statement' in record)) return 'The policy document must contain a "Statement" element.';
  return '';
}

export function policyNameFromArn(arn: string): string {
  const idx = arn.lastIndexOf('/');
  return idx >= 0 ? arn.slice(idx + 1) : arn;
}

export function isAwsManagedPolicy(arn: string): boolean {
  return arn.includes(':iam::aws:policy');
}

function mapUser(u: AwsUser): IamUserSummary {
  return {
    userName: u.UserName ?? '',
    userId: u.UserId ?? '',
    arn: u.Arn ?? '',
    path: u.Path ?? '/',
    createDate: iso(u.CreateDate),
    passwordLastUsed: iso(u.PasswordLastUsed),
  };
}

function mapGroup(g: AwsGroup): IamGroupSummary {
  return {
    groupName: g.GroupName ?? '',
    groupId: g.GroupId ?? '',
    arn: g.Arn ?? '',
    path: g.Path ?? '/',
    createDate: iso(g.CreateDate),
  };
}

function mapRole(r: AwsRole): IamRoleSummary {
  return {
    roleName: r.RoleName ?? '',
    roleId: r.RoleId ?? '',
    arn: r.Arn ?? '',
    path: r.Path ?? '/',
    description: r.Description ?? '',
    createDate: iso(r.CreateDate),
    maxSessionDuration: r.MaxSessionDuration ?? 3600,
  };
}

function mapPolicy(p: AwsPolicy): IamPolicySummary {
  const arn = p.Arn ?? '';
  return {
    policyName: p.PolicyName ?? policyNameFromArn(arn),
    policyId: p.PolicyId ?? '',
    arn,
    path: p.Path ?? '/',
    defaultVersionId: p.DefaultVersionId ?? '',
    attachmentCount: p.AttachmentCount ?? 0,
    isAttachable: p.IsAttachable !== false,
    isAwsManaged: isAwsManagedPolicy(arn),
    description: p.Description ?? '',
    createDate: iso(p.CreateDate),
    updateDate: iso(p.UpdateDate),
  };
}

function mapInstanceProfile(p: AwsInstanceProfile): IamInstanceProfile {
  return {
    name: p.InstanceProfileName ?? '',
    id: p.InstanceProfileId ?? '',
    arn: p.Arn ?? '',
    path: p.Path ?? '/',
    roles: (p.Roles ?? []).map((r) => r.RoleName ?? '').filter(Boolean),
    createDate: iso(p.CreateDate),
  };
}

function mapAccessKey(k: AwsAccessKeyMetadata): IamAccessKey {
  return {
    accessKeyId: k.AccessKeyId ?? '',
    status: k.Status ?? '',
    createDate: iso(k.CreateDate),
  };
}

function mapMfa(d: AwsMFADevice): IamMfaDevice {
  return {
    userName: d.UserName ?? '',
    serialNumber: d.SerialNumber ?? '',
    enableDate: iso(d.EnableDate),
  };
}

// ------------------------------------------------------------------- users

async function listUsers(): Promise<{ users: IamUserSummary[] }> {
  try {
    const client = getIamClient();
    const users: IamUserSummary[] = [];
    let marker: string | undefined;
    do {
      const resp = await client.send(new ListUsersCommand({ Marker: marker, MaxItems: 100 }));
      for (const u of resp.Users ?? []) users.push(mapUser(u));
      marker = resp.IsTruncated ? resp.Marker : undefined;
    } while (marker);
    return { users: users.sort((a, b) => a.userName.localeCompare(b.userName)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getUser(userName: string): Promise<IamUserDetail> {
  try {
    const client = getIamClient();
    const resp = await client.send(new GetUserCommand({ UserName: userName }));
    if (!resp.User?.UserName) {
      throw new ApiRequestError(`User ${userName} was not found.`, 'NoSuchEntity', 404);
    }
    const [groups, attached, inline, keys, mfa, tags, login] = await Promise.all([
      client.send(new ListGroupsForUserCommand({ UserName: userName, MaxItems: 100 })),
      client.send(new ListAttachedUserPoliciesCommand({ UserName: userName, MaxItems: 100 })),
      client.send(new ListUserPoliciesCommand({ UserName: userName, MaxItems: 100 })),
      client.send(new ListAccessKeysCommand({ UserName: userName, MaxItems: 100 })),
      client.send(new ListMFADevicesCommand({ UserName: userName, MaxItems: 100 })).catch(() => null),
      client.send(new ListUserTagsCommand({ UserName: userName, MaxItems: 100 })).catch(() => null),
      client.send(new GetLoginProfileCommand({ UserName: userName })).catch(() => null),
    ]);
    const base = mapUser(resp.User);
    return {
      ...base,
      groups: (groups.Groups ?? []).map((g) => g.GroupName ?? '').filter(Boolean),
      attachedPolicies: attachedOf(attached.AttachedPolicies),
      inlinePolicyNames: inline.PolicyNames ?? [],
      accessKeys: (keys.AccessKeyMetadata ?? []).map(mapAccessKey),
      mfaDevices: (mfa?.MFADevices ?? []).map(mapMfa),
      hasLoginProfile: !!login?.LoginProfile,
      loginProfileCreated: login?.LoginProfile?.CreateDate?.toISOString() ?? '',
      tags: tagMap(tags?.Tags),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createUser(payload: {
  userName: string;
  path?: string;
  tags?: Record<string, string>;
}): Promise<{ userName: string }> {
  const userName = payload.userName.trim();
  if (!userName) throw new ApiRequestError('User name is required.', 'BadRequest', 400);
  try {
    const tags = Object.entries(payload.tags ?? {}).filter(([k]) => k.trim());
    await getIamClient().send(
      new CreateUserCommand({
        UserName: userName,
        Path: payload.path?.trim() || undefined,
        Tags: tags.length > 0 ? tags.map(([Key, Value]) => ({ Key, Value })) : undefined,
      }),
    );
    return { userName };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteUser(userName: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeleteUserCommand({ UserName: userName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function addUserToGroup(userName: string, groupName: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new AddUserToGroupCommand({ UserName: userName, GroupName: groupName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function removeUserFromGroup(userName: string, groupName: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new RemoveUserFromGroupCommand({ UserName: userName, GroupName: groupName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function attachUserPolicy(userName: string, policyArn: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new AttachUserPolicyCommand({ UserName: userName, PolicyArn: policyArn }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function detachUserPolicy(userName: string, policyArn: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DetachUserPolicyCommand({ UserName: userName, PolicyArn: policyArn }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function putUserPolicy(userName: string, policyName: string, document: string): Promise<{ ok: boolean }> {
  const errMsg = validatePolicyJson(document);
  if (policyName.trim() === '') throw new ApiRequestError('Policy name is required.', 'BadRequest', 400);
  if (errMsg) throw new ApiRequestError(errMsg, 'MalformedPolicyDocument', 400);
  try {
    await getIamClient().send(
      new PutUserPolicyCommand({ UserName: userName, PolicyName: policyName.trim(), PolicyDocument: document }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getUserPolicy(userName: string, policyName: string): Promise<{ document: string }> {
  try {
    const resp = await getIamClient().send(new GetUserPolicyCommand({ UserName: userName, PolicyName: policyName }));
    return { document: prettyPolicyDocument(decodePolicyDocument(resp.PolicyDocument)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteUserPolicy(userName: string, policyName: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeleteUserPolicyCommand({ UserName: userName, PolicyName: policyName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createAccessKey(userName: string): Promise<CreateAccessKeyResult> {
  try {
    const resp = await getIamClient().send(new CreateAccessKeyCommand({ UserName: userName }));
    return {
      accessKeyId: resp.AccessKey?.AccessKeyId ?? '',
      secretAccessKey: resp.AccessKey?.SecretAccessKey ?? '',
      status: resp.AccessKey?.Status ?? 'Active',
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function updateAccessKey(userName: string, accessKeyId: string, active: boolean): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(
      new UpdateAccessKeyCommand({ UserName: userName, AccessKeyId: accessKeyId, Status: active ? 'Active' : 'Inactive' }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteAccessKey(userName: string, accessKeyId: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeleteAccessKeyCommand({ UserName: userName, AccessKeyId: accessKeyId }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function setLoginProfile(
  userName: string,
  password: string,
  passwordResetRequired: boolean,
): Promise<{ ok: boolean }> {
  if (!password) throw new ApiRequestError('A password is required.', 'BadRequest', 400);
  try {
    const client = getIamClient();
    const existing = await client.send(new GetLoginProfileCommand({ UserName: userName })).catch(() => null);
    if (existing?.LoginProfile) {
      await client.send(
        new UpdateLoginProfileCommand({ UserName: userName, Password: password, PasswordResetRequired: passwordResetRequired }),
      );
    } else {
      await client.send(
        new CreateLoginProfileCommand({ UserName: userName, Password: password, PasswordResetRequired: passwordResetRequired }),
      );
    }
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteLoginProfile(userName: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeleteLoginProfileCommand({ UserName: userName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function tagUserResource(userName: string, tags: Record<string, string>): Promise<{ ok: boolean }> {
  const list = Object.entries(tags).filter(([k]) => k.trim());
  if (list.length === 0) throw new ApiRequestError('At least one tag is required.', 'BadRequest', 400);
  try {
    await getIamClient().send(
      new TagUserCommand({ UserName: userName, Tags: list.map(([Key, Value]) => ({ Key, Value })) }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function untagUserResource(userName: string, tagKeys: string[]): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new UntagUserCommand({ UserName: userName, TagKeys: tagKeys }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ------------------------------------------------------------------ groups

async function listGroups(): Promise<{ groups: IamGroupSummary[] }> {
  try {
    const client = getIamClient();
    const groups: IamGroupSummary[] = [];
    let marker: string | undefined;
    do {
      const resp = await client.send(new ListGroupsCommand({ Marker: marker, MaxItems: 100 }));
      for (const g of resp.Groups ?? []) groups.push(mapGroup(g));
      marker = resp.IsTruncated ? resp.Marker : undefined;
    } while (marker);
    return { groups: groups.sort((a, b) => a.groupName.localeCompare(b.groupName)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getGroup(groupName: string): Promise<IamGroupDetail> {
  try {
    const client = getIamClient();
    const members: IamUserSummary[] = [];
    let marker: string | undefined;
    let group: AwsGroup | undefined;
    do {
      const resp = await client.send(new GetGroupCommand({ GroupName: groupName, Marker: marker, MaxItems: 100 }));
      group = resp.Group ?? group;
      for (const u of resp.Users ?? []) members.push(mapUser(u));
      marker = resp.IsTruncated ? resp.Marker : undefined;
    } while (marker);
    if (!group?.GroupName) {
      throw new ApiRequestError(`Group ${groupName} was not found.`, 'NoSuchEntity', 404);
    }
    const [attached, inline] = await Promise.all([
      client.send(new ListAttachedGroupPoliciesCommand({ GroupName: groupName, MaxItems: 100 })),
      client.send(new ListGroupPoliciesCommand({ GroupName: groupName, MaxItems: 100 })),
    ]);
    return {
      ...mapGroup(group),
      users: members,
      attachedPolicies: attachedOf(attached.AttachedPolicies),
      inlinePolicyNames: inline.PolicyNames ?? [],
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createGroup(payload: { groupName: string; path?: string }): Promise<{ groupName: string }> {
  const groupName = payload.groupName.trim();
  if (!groupName) throw new ApiRequestError('Group name is required.', 'BadRequest', 400);
  try {
    await getIamClient().send(
      new CreateGroupCommand({ GroupName: groupName, Path: payload.path?.trim() || undefined }),
    );
    return { groupName };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteGroup(groupName: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeleteGroupCommand({ GroupName: groupName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function attachGroupPolicy(groupName: string, policyArn: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new AttachGroupPolicyCommand({ GroupName: groupName, PolicyArn: policyArn }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function detachGroupPolicy(groupName: string, policyArn: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DetachGroupPolicyCommand({ GroupName: groupName, PolicyArn: policyArn }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function putGroupPolicy(groupName: string, policyName: string, document: string): Promise<{ ok: boolean }> {
  if (policyName.trim() === '') throw new ApiRequestError('Policy name is required.', 'BadRequest', 400);
  const errMsg = validatePolicyJson(document);
  if (errMsg) throw new ApiRequestError(errMsg, 'MalformedPolicyDocument', 400);
  try {
    await getIamClient().send(
      new PutGroupPolicyCommand({ GroupName: groupName, PolicyName: policyName.trim(), PolicyDocument: document }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getGroupPolicy(groupName: string, policyName: string): Promise<{ document: string }> {
  try {
    const resp = await getIamClient().send(new GetGroupPolicyCommand({ GroupName: groupName, PolicyName: policyName }));
    return { document: prettyPolicyDocument(decodePolicyDocument(resp.PolicyDocument)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteGroupPolicy(groupName: string, policyName: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeleteGroupPolicyCommand({ GroupName: groupName, PolicyName: policyName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ------------------------------------------------------------------- roles

async function listRoles(): Promise<{ roles: IamRoleSummary[] }> {
  try {
    const client = getIamClient();
    const roles: IamRoleSummary[] = [];
    let marker: string | undefined;
    do {
      const resp = await client.send(new ListRolesCommand({ Marker: marker, MaxItems: 100 }));
      for (const r of resp.Roles ?? []) roles.push(mapRole(r));
      marker = resp.IsTruncated ? resp.Marker : undefined;
    } while (marker);
    return { roles: roles.sort((a, b) => a.roleName.localeCompare(b.roleName)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getRole(roleName: string): Promise<IamRoleDetail> {
  try {
    const client = getIamClient();
    const resp = await client.send(new GetRoleCommand({ RoleName: roleName }));
    if (!resp.Role?.RoleName) {
      throw new ApiRequestError(`Role ${roleName} was not found.`, 'NoSuchEntity', 404);
    }
    const [attached, inline, tags, profiles] = await Promise.all([
      client.send(new ListAttachedRolePoliciesCommand({ RoleName: roleName, MaxItems: 100 })),
      client.send(new ListRolePoliciesCommand({ RoleName: roleName, MaxItems: 100 })),
      client.send(new ListRoleTagsCommand({ RoleName: roleName, MaxItems: 100 })).catch(() => null),
      client.send(new ListInstanceProfilesForRoleCommand({ RoleName: roleName, MaxItems: 100 })).catch(() => null),
    ]);
    const base = mapRole(resp.Role);
    return {
      ...base,
      assumeRolePolicyDocument: prettyPolicyDocument(decodePolicyDocument(resp.Role.AssumeRolePolicyDocument)),
      attachedPolicies: attachedOf(attached.AttachedPolicies),
      inlinePolicyNames: inline.PolicyNames ?? [],
      instanceProfiles: (profiles?.InstanceProfiles ?? []).map((p) => p.InstanceProfileName ?? '').filter(Boolean),
      tags: tagMap(tags?.Tags),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createRole(payload: {
  roleName: string;
  path?: string;
  description?: string;
  maxSessionDuration?: number;
  assumeRolePolicyDocument: string;
  tags?: Record<string, string>;
}): Promise<{ roleName: string }> {
  const roleName = payload.roleName.trim();
  if (!roleName) throw new ApiRequestError('Role name is required.', 'BadRequest', 400);
  const errMsg = validatePolicyJson(payload.assumeRolePolicyDocument);
  if (errMsg) throw new ApiRequestError(`Trust policy: ${errMsg}`, 'MalformedPolicyDocument', 400);
  const maxSession = payload.maxSessionDuration ?? 3600;
  if (maxSession < 3600 || maxSession > 43200) {
    throw new ApiRequestError('Maximum session duration must be between 3600 and 43200 seconds.', 'BadRequest', 400);
  }
  try {
    const tags = Object.entries(payload.tags ?? {}).filter(([k]) => k.trim());
    await getIamClient().send(
      new CreateRoleCommand({
        RoleName: roleName,
        Path: payload.path?.trim() || undefined,
        Description: payload.description?.trim() || undefined,
        MaxSessionDuration: maxSession,
        AssumeRolePolicyDocument: payload.assumeRolePolicyDocument,
        Tags: tags.length > 0 ? tags.map(([Key, Value]) => ({ Key, Value })) : undefined,
      }),
    );
    return { roleName };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteRole(roleName: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeleteRoleCommand({ RoleName: roleName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function updateRole(
  roleName: string,
  patch: { description?: string; maxSessionDuration?: number },
): Promise<{ ok: boolean }> {
  if (patch.maxSessionDuration !== undefined && (patch.maxSessionDuration < 3600 || patch.maxSessionDuration > 43200)) {
    throw new ApiRequestError('Maximum session duration must be between 3600 and 43200 seconds.', 'BadRequest', 400);
  }
  try {
    await getIamClient().send(
      new UpdateRoleCommand({
        RoleName: roleName,
        Description: patch.description,
        MaxSessionDuration: patch.maxSessionDuration,
      }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function updateAssumeRolePolicy(roleName: string, document: string): Promise<{ ok: boolean }> {
  const errMsg = validatePolicyJson(document);
  if (errMsg) throw new ApiRequestError(errMsg, 'MalformedPolicyDocument', 400);
  try {
    await getIamClient().send(new UpdateAssumeRolePolicyCommand({ RoleName: roleName, PolicyDocument: document }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function attachRolePolicy(roleName: string, policyArn: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new AttachRolePolicyCommand({ RoleName: roleName, PolicyArn: policyArn }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function detachRolePolicy(roleName: string, policyArn: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DetachRolePolicyCommand({ RoleName: roleName, PolicyArn: policyArn }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function putRolePolicy(roleName: string, policyName: string, document: string): Promise<{ ok: boolean }> {
  if (policyName.trim() === '') throw new ApiRequestError('Policy name is required.', 'BadRequest', 400);
  const errMsg = validatePolicyJson(document);
  if (errMsg) throw new ApiRequestError(errMsg, 'MalformedPolicyDocument', 400);
  try {
    await getIamClient().send(
      new PutRolePolicyCommand({ RoleName: roleName, PolicyName: policyName.trim(), PolicyDocument: document }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getRolePolicy(roleName: string, policyName: string): Promise<{ document: string }> {
  try {
    const resp = await getIamClient().send(new GetRolePolicyCommand({ RoleName: roleName, PolicyName: policyName }));
    return { document: prettyPolicyDocument(decodePolicyDocument(resp.PolicyDocument)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteRolePolicy(roleName: string, policyName: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: policyName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function tagRoleResource(roleName: string, tags: Record<string, string>): Promise<{ ok: boolean }> {
  const list = Object.entries(tags).filter(([k]) => k.trim());
  if (list.length === 0) throw new ApiRequestError('At least one tag is required.', 'BadRequest', 400);
  try {
    await getIamClient().send(
      new TagRoleCommand({ RoleName: roleName, Tags: list.map(([Key, Value]) => ({ Key, Value })) }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function untagRoleResource(roleName: string, tagKeys: string[]): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new UntagRoleCommand({ RoleName: roleName, TagKeys: tagKeys }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ---------------------------------------------------------------- policies

export type PolicyScope = 'All' | 'AWS' | 'Local';

async function listPolicies(scope: PolicyScope, onlyAttached: boolean): Promise<{ policies: IamPolicySummary[] }> {
  try {
    const client = getIamClient();
    const policies: IamPolicySummary[] = [];
    let marker: string | undefined;
    do {
      const resp = await client.send(
        new ListPoliciesCommand({
          Marker: marker,
          MaxItems: 100,
          Scope: scope,
          OnlyAttached: onlyAttached || undefined,
        }),
      );
      for (const p of resp.Policies ?? []) policies.push(mapPolicy(p));
      marker = resp.IsTruncated ? resp.Marker : undefined;
    } while (marker);
    return { policies: policies.sort((a, b) => a.policyName.localeCompare(b.policyName)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getPolicyDetail(policyArn: string): Promise<IamPolicyDetail> {
  try {
    const client = getIamClient();
    const policyResp = await client.send(new GetPolicyCommand({ PolicyArn: policyArn }));
    if (!policyResp.Policy?.Arn) {
      throw new ApiRequestError('Policy was not found.', 'NoSuchEntity', 404);
    }
    const base = mapPolicy(policyResp.Policy);
    const versions: IamPolicyVersion[] = [];
    let marker: string | undefined;
    do {
      const resp = await client.send(new ListPolicyVersionsCommand({ PolicyArn: policyArn, Marker: marker, MaxItems: 20 }));
      for (const v of resp.Versions ?? []) {
        let document = '';
        try {
          const full = await client.send(new GetPolicyVersionCommand({ PolicyArn: policyArn, VersionId: v.VersionId }));
          const pv: AwsPolicyVersion | undefined = full.PolicyVersion;
          document = prettyPolicyDocument(decodePolicyDocument(pv?.Document as string | undefined));
        } catch {
          /* keep the version row visible even when the document cannot be loaded */
        }
        versions.push({
          versionId: v.VersionId ?? '',
          isDefault: !!v.IsDefaultVersion,
          createDate: iso(v.CreateDate),
          document,
        });
      }
      marker = resp.IsTruncated ? resp.Marker : undefined;
    } while (marker);
    versions.sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.createDate.localeCompare(a.createDate));

    const [entities, tags] = await Promise.all([
      client.send(new ListEntitiesForPolicyCommand({ PolicyArn: policyArn, MaxItems: 100 })).catch(() => null),
      client.send(new ListPolicyTagsCommand({ PolicyArn: policyArn, MaxItems: 100 })).catch(() => null),
    ]);
    return {
      ...base,
      versions,
      defaultDocument: versions.find((v) => v.isDefault)?.document ?? '',
      attachedUsers: (entities?.PolicyUsers ?? []).map((u) => u.UserName ?? '').filter(Boolean),
      attachedGroups: (entities?.PolicyGroups ?? []).map((g) => g.GroupName ?? '').filter(Boolean),
      attachedRoles: (entities?.PolicyRoles ?? []).map((r) => r.RoleName ?? '').filter(Boolean),
      tags: tagMap(tags?.Tags),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createPolicy(payload: {
  policyName: string;
  path?: string;
  description?: string;
  document: string;
  tags?: Record<string, string>;
}): Promise<{ arn: string }> {
  const policyName = payload.policyName.trim();
  if (!policyName) throw new ApiRequestError('Policy name is required.', 'BadRequest', 400);
  const errMsg = validatePolicyJson(payload.document);
  if (errMsg) throw new ApiRequestError(errMsg, 'MalformedPolicyDocument', 400);
  try {
    const tags = Object.entries(payload.tags ?? {}).filter(([k]) => k.trim());
    const resp = await getIamClient().send(
      new CreatePolicyCommand({
        PolicyName: policyName,
        Path: payload.path?.trim() || undefined,
        Description: payload.description?.trim() || undefined,
        PolicyDocument: payload.document,
        Tags: tags.length > 0 ? tags.map(([Key, Value]) => ({ Key, Value })) : undefined,
      }),
    );
    return { arn: resp.Policy?.Arn ?? '' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deletePolicy(policyArn: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeletePolicyCommand({ PolicyArn: policyArn }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createPolicyVersion(policyArn: string, document: string, setAsDefault: boolean): Promise<{ versionId: string }> {
  const errMsg = validatePolicyJson(document);
  if (errMsg) throw new ApiRequestError(errMsg, 'MalformedPolicyDocument', 400);
  try {
    const resp = await getIamClient().send(
      new CreatePolicyVersionCommand({ PolicyArn: policyArn, PolicyDocument: document, SetAsDefault: setAsDefault }),
    );
    return { versionId: resp.PolicyVersion?.VersionId ?? '' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function setDefaultPolicyVersion(policyArn: string, versionId: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new SetDefaultPolicyVersionCommand({ PolicyArn: policyArn, VersionId: versionId }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deletePolicyVersion(policyArn: string, versionId: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeletePolicyVersionCommand({ PolicyArn: policyArn, VersionId: versionId }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function tagPolicyResource(policyArn: string, tags: Record<string, string>): Promise<{ ok: boolean }> {
  const list = Object.entries(tags).filter(([k]) => k.trim());
  if (list.length === 0) throw new ApiRequestError('At least one tag is required.', 'BadRequest', 400);
  try {
    await getIamClient().send(
      new TagPolicyCommand({ PolicyArn: policyArn, Tags: list.map(([Key, Value]) => ({ Key, Value })) }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function untagPolicyResource(policyArn: string, tagKeys: string[]): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new UntagPolicyCommand({ PolicyArn: policyArn, TagKeys: tagKeys }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ------------------------------------------------------ instance profiles

async function listInstanceProfiles(): Promise<{ profiles: IamInstanceProfile[] }> {
  try {
    const client = getIamClient();
    const profiles: IamInstanceProfile[] = [];
    let marker: string | undefined;
    do {
      const resp = await client.send(new ListInstanceProfilesCommand({ Marker: marker, MaxItems: 100 }));
      for (const p of resp.InstanceProfiles ?? []) profiles.push(mapInstanceProfile(p));
      marker = resp.IsTruncated ? resp.Marker : undefined;
    } while (marker);
    return { profiles: profiles.sort((a, b) => a.name.localeCompare(b.name)) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createInstanceProfile(name: string, path?: string): Promise<{ name: string }> {
  const profileName = name.trim();
  if (!profileName) throw new ApiRequestError('Instance profile name is required.', 'BadRequest', 400);
  try {
    await getIamClient().send(
      new CreateInstanceProfileCommand({ InstanceProfileName: profileName, Path: path?.trim() || undefined }),
    );
    return { name: profileName };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteInstanceProfile(name: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeleteInstanceProfileCommand({ InstanceProfileName: name }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function addRoleToInstanceProfile(profileName: string, roleName: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new AddRoleToInstanceProfileCommand({ InstanceProfileName: profileName, RoleName: roleName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function removeRoleFromInstanceProfile(profileName: string, roleName: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(
      new RemoveRoleFromInstanceProfileCommand({ InstanceProfileName: profileName, RoleName: roleName }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ----------------------------------------------------------------- account

async function getAccountSummary(): Promise<IamAccountSummary> {
  try {
    const resp = await getIamClient().send(new GetAccountSummaryCommand({}));
    return { counts: { ...(resp.SummaryMap as Record<string, number> | undefined) } };
  } catch (err) {
    throw toApiError(err);
  }
}

async function listAccountAliases(): Promise<{ aliases: string[] }> {
  try {
    const resp = await getIamClient().send(new ListAccountAliasesCommand({ MaxItems: 100 }));
    return { aliases: resp.AccountAliases ?? [] };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createAccountAlias(alias: string): Promise<{ ok: boolean }> {
  const name = alias.trim().toLowerCase();
  if (!name) throw new ApiRequestError('Account alias is required.', 'BadRequest', 400);
  if (!/^[a-z0-9][a-z0-9-]{2,62}$/.test(name)) {
    throw new ApiRequestError(
      'Account aliases must be 3-63 characters, lowercase alphanumeric with hyphens.',
      'BadRequest',
      400,
    );
  }
  try {
    await getIamClient().send(new CreateAccountAliasCommand({ AccountAlias: name }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteAccountAlias(alias: string): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeleteAccountAliasCommand({ AccountAlias: alias }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getAccountPasswordPolicy(): Promise<{ policy: IamPasswordPolicy | null }> {
  try {
    const resp = await getIamClient().send(new GetAccountPasswordPolicyCommand({}));
    const p = resp.PasswordPolicy;
    return {
      policy: {
        minimumPasswordLength: p?.MinimumPasswordLength,
        requireSymbols: p?.RequireSymbols,
        requireNumbers: p?.RequireNumbers,
        requireUppercaseCharacters: p?.RequireUppercaseCharacters,
        requireLowercaseCharacters: p?.RequireLowercaseCharacters,
        allowUsersToChangePassword: p?.AllowUsersToChangePassword,
        hardExpiry: p?.HardExpiry,
        maxPasswordAge: p?.MaxPasswordAge,
        passwordReusePrevention: p?.PasswordReusePrevention,
      },
    };
  } catch (err) {
    const apiErr = toApiError(err);
    // No policy configured yet — surface as empty rather than an error.
    if (apiErr.code === 'NoSuchEntity') return { policy: null };
    throw apiErr;
  }
}

async function updateAccountPasswordPolicy(policy: IamPasswordPolicy): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(
      new UpdateAccountPasswordPolicyCommand({
        MinimumPasswordLength: policy.minimumPasswordLength,
        RequireSymbols: policy.requireSymbols,
        RequireNumbers: policy.requireNumbers,
        RequireUppercaseCharacters: policy.requireUppercaseCharacters,
        RequireLowercaseCharacters: policy.requireLowercaseCharacters,
        AllowUsersToChangePassword: policy.allowUsersToChangePassword,
        HardExpiry: policy.hardExpiry,
        MaxPasswordAge: policy.maxPasswordAge,
        PasswordReusePrevention: policy.passwordReusePrevention,
      }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteAccountPasswordPolicy(): Promise<{ ok: boolean }> {
  try {
    await getIamClient().send(new DeleteAccountPasswordPolicyCommand({}));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function generateCredentialReport(): Promise<{ state: string }> {
  try {
    const resp = await getIamClient().send(new GenerateCredentialReportCommand({}));
    return { state: resp.State ?? 'STARTED' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getCredentialReportCsv(): Promise<{ csv: string; generatedTime: string }> {
  try {
    const client = getIamClient();
    for (let attempt = 0; attempt < 10; attempt++) {
      try {
        const resp = await client.send(new GetCredentialReportCommand({}));
        if (resp.Content && resp.Content.length > 0) {
          const bytes = resp.Content instanceof Uint8Array ? resp.Content : new Uint8Array(resp.Content as ArrayBuffer);
          let binary = '';
          const CHUNK = 0x8000;
          for (let i = 0; i < bytes.length; i += CHUNK) {
            binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
          }
          return { csv: decodeURIComponent(escape(binary)), generatedTime: resp.GeneratedTime?.toISOString() ?? '' };
        }
      } catch {
        /* report not ready yet */
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (attempt === 2) {
        await client.send(new GenerateCredentialReportCommand({})).catch(() => null);
      }
    }
    throw new ApiRequestError('The credential report is not ready yet. Try again in a moment.', 'ReportInProgress', 409);
  } catch (err) {
    throw toApiError(err);
  }
}

// ----------------------------------------------------------------------- api

export const iamApi = {
  // users
  listUsers,
  getUser,
  createUser,
  deleteUser,
  addUserToGroup,
  removeUserFromGroup,
  attachUserPolicy,
  detachUserPolicy,
  putUserPolicy,
  getUserPolicy,
  deleteUserPolicy,
  createAccessKey,
  updateAccessKey,
  deleteAccessKey,
  setLoginProfile,
  deleteLoginProfile,
  tagUserResource,
  untagUserResource,
  // groups
  listGroups,
  getGroup,
  createGroup,
  deleteGroup,
  attachGroupPolicy,
  detachGroupPolicy,
  putGroupPolicy,
  getGroupPolicy,
  deleteGroupPolicy,
  // roles
  listRoles,
  getRole,
  createRole,
  deleteRole,
  updateRole,
  updateAssumeRolePolicy,
  attachRolePolicy,
  detachRolePolicy,
  putRolePolicy,
  getRolePolicy,
  deleteRolePolicy,
  tagRoleResource,
  untagRoleResource,
  // policies
  listPolicies,
  getPolicyDetail,
  createPolicy,
  deletePolicy,
  createPolicyVersion,
  setDefaultPolicyVersion,
  deletePolicyVersion,
  tagPolicyResource,
  untagPolicyResource,
  // instance profiles
  listInstanceProfiles,
  createInstanceProfile,
  deleteInstanceProfile,
  addRoleToInstanceProfile,
  removeRoleFromInstanceProfile,
  // account
  getAccountSummary,
  listAccountAliases,
  createAccountAlias,
  deleteAccountAlias,
  getAccountPasswordPolicy,
  updateAccountPasswordPolicy,
  deleteAccountPasswordPolicy,
  generateCredentialReport,
  getCredentialReportCsv,
};
