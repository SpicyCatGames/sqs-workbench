import {
  EC2Client,
  type EC2ClientConfig,
  type Instance,
  type SecurityGroup as AwsSecurityGroup,
  type IpPermission,
  type Tag,
  AttachVolumeCommand,
  AuthorizeSecurityGroupEgressCommand,
  AuthorizeSecurityGroupIngressCommand,
  CreateKeyPairCommand,
  CreateSecurityGroupCommand,
  CreateTagsCommand,
  CreateVolumeCommand,
  DeleteKeyPairCommand,
  DeleteSecurityGroupCommand,
  DeleteTagsCommand,
  DeleteVolumeCommand,
  DescribeImagesCommand,
  DescribeInstanceAttributeCommand,
  DescribeInstanceTypesCommand,
  DescribeInstancesCommand,
  DescribeKeyPairsCommand,
  DescribeSecurityGroupsCommand,
  DescribeSubnetsCommand,
  DescribeVolumesCommand,
  DescribeVpcsCommand,
  DetachVolumeCommand,
  RebootInstancesCommand,
  RevokeSecurityGroupEgressCommand,
  RevokeSecurityGroupIngressCommand,
  RunInstancesCommand,
  StartInstancesCommand,
  StopInstancesCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import { ApiRequestError, toApiError } from './api';
import { loadSettings } from './settingsStore';

// ------------------------------------------------------------------ types

export interface Ec2InstanceSummary {
  instanceId: string;
  name: string;
  state: string;
  stateCode: number;
  instanceType: string;
  imageId: string;
  keyName: string;
  launchTime: string;
  privateIp: string;
  publicIp: string;
  privateDns: string;
  publicDns: string;
  vpcId: string;
  subnetId: string;
  availabilityZone: string;
  securityGroups: { id: string; name: string }[];
  platform: string;
  architecture: string;
  iamInstanceProfile: string;
  tags: Record<string, string>;
}

export interface InstanceBlockDevice {
  deviceName: string;
  volumeId: string;
  status: string;
  deleteOnTermination: boolean;
  size?: number;
  volumeType?: string;
  encrypted?: boolean;
}

export interface Ec2InstanceDetail extends Ec2InstanceSummary {
  stateReason: string;
  stateTransitionReason: string;
  launchTime: string;
  tenancy: string;
  ebsOptimized: boolean;
  monitoring: string;
  rootDeviceName: string;
  rootDeviceType: string;
  virtualizationType: string;
  hypervisor: string;
  cpuOptions: string;
  userData: string;
  blockDevices: InstanceBlockDevice[];
  securityGroups: { id: string; name: string }[];
}

export interface Ec2Ami {
  imageId: string;
  name: string;
  description: string;
  state: string;
  ownerId: string;
  ownerAlias: string;
  creationDate: string;
  architecture: string;
  platform: string;
  rootDeviceType: string;
  rootDeviceName: string;
  virtualizationType: string;
  public: boolean;
  tags: Record<string, string>;
}

export interface Ec2InstanceType {
  instanceType: string;
  vcpus: number;
  memoryMiB: number;
  architecture: string;
  currentGeneration: boolean;
  networkPerformance?: string;
}

export interface IpRange {
  cidr: string;
  description: string;
}

export interface GroupRef {
  groupId: string;
  groupName: string;
  userId?: string;
}

export interface RulePermission {
  protocol: string;
  fromPort?: number;
  toPort?: number;
  ipRanges: IpRange[];
  ipv6Ranges: IpRange[];
  groupRefs: GroupRef[];
}

export interface Ec2SecurityGroup {
  groupId: string;
  groupName: string;
  description: string;
  vpcId: string;
  ownerId: string;
  ingress: RulePermission[];
  egress: RulePermission[];
  tags: Record<string, string>;
}

export interface Ec2KeyPair {
  keyName: string;
  keyPairId: string;
  keyType: string;
  fingerprint: string;
  createTime: string;
  tags: Record<string, string>;
}

export interface Ec2Vpc {
  vpcId: string;
  cidrBlock: string;
  isDefault: boolean;
  state: string;
  tags: Record<string, string>;
}

export interface Ec2Subnet {
  subnetId: string;
  vpcId: string;
  cidrBlock: string;
  availabilityZone: string;
  availableIpAddressCount: number;
  defaultForAz: boolean;
  mapPublicIpOnLaunch: boolean;
  tags: Record<string, string>;
}

export interface Ec2Volume {
  volumeId: string;
  size: number;
  state: string;
  volumeType: string;
  availabilityZone: string;
  instanceId: string;
  device: string;
  encrypted: boolean;
  createTime: string;
  iops?: number;
  throughput?: number;
  tags: Record<string, string>;
}

export interface RunInstancesPayload {
  imageId: string;
  instanceType: string;
  minCount: number;
  maxCount: number;
  keyName?: string;
  subnetId?: string;
  securityGroupIds?: string[];
  userData?: string;
  name?: string;
  iamInstanceProfile?: string;
  ebsOptimized?: boolean;
  tags?: Record<string, string>;
}

export interface CreateVolumePayload {
  availabilityZone: string;
  size: number;
  volumeType: string;
  iops?: number;
  throughput?: number;
  encrypted?: boolean;
  tagName?: string;
}

export interface AddRulePayload {
  protocol: string;
  fromPort?: number;
  toPort?: number;
  cidr?: string;
  description?: string;
}

// ------------------------------------------------------------------ client

let cachedClient: EC2Client | null = null;
let cachedClientKey = '';

function getEc2Client(): EC2Client {
  const s = loadSettings();
  const key = `${s.endpoint}|${s.region}|${s.accessKey}|${s.secretKey}`;
  if (cachedClient && cachedClientKey === key) return cachedClient;

  const config: EC2ClientConfig = {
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

  cachedClient = new EC2Client(config);
  cachedClientKey = key;
  return cachedClient;
}

export function resetEc2Client(): void {
  cachedClient = null;
  cachedClientKey = '';
}

// ---------------------------------------------------------------- helpers

function tagMap(tags?: Tag[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const tag of tags ?? []) {
    if (tag.Key) out[tag.Key] = tag.Value ?? '';
  }
  return out;
}

function tagList(tags?: Record<string, string>): Tag[] | undefined {
  if (!tags) return undefined;
  const entries = Object.entries(tags).filter(([k]) => k.trim());
  if (entries.length === 0) return undefined;
  return entries.map(([Key, Value]) => ({ Key, Value }));
}

function portLabel(protocol: string, fromPort?: number, toPort?: number): string {
  if (protocol === '-1' || protocol === 'all') return 'All traffic';
  if (protocol === 'icmp' || protocol === '-1') {
    return fromPort !== undefined ? `ICMP ${fromPort}${toPort !== undefined && toPort !== fromPort ? `-${toPort}` : ''}` : 'ICMP';
  }
  if (fromPort === undefined) return protocol.toUpperCase();
  return toPort !== undefined && toPort !== fromPort ? `${fromPort}-${toPort}` : String(fromPort);
}

export { portLabel };

function mapPermission(p: IpPermission): RulePermission {
  return {
    protocol: p.IpProtocol ?? '-1',
    fromPort: p.FromPort,
    toPort: p.ToPort,
    ipRanges: (p.IpRanges ?? []).map((r) => ({ cidr: r.CidrIp ?? '', description: r.Description ?? '' })),
    ipv6Ranges: (p.Ipv6Ranges ?? []).map((r) => ({ cidr: r.CidrIpv6 ?? '', description: r.Description ?? '' })),
    groupRefs: (p.UserIdGroupPairs ?? []).map((g) => ({
      groupId: g.GroupId ?? '',
      groupName: g.GroupName ?? '',
      userId: g.UserId,
    })),
  };
}

function mapSecurityGroup(g: AwsSecurityGroup): Ec2SecurityGroup {
  return {
    groupId: g.GroupId ?? '',
    groupName: g.GroupName ?? '',
    description: g.Description ?? '',
    vpcId: g.VpcId ?? '',
    ownerId: g.OwnerId ?? '',
    ingress: (g.IpPermissions ?? []).map(mapPermission),
    egress: (g.IpPermissionsEgress ?? []).map(mapPermission),
    tags: tagMap(g.Tags),
  };
}

function mapInstance(i: Instance): Ec2InstanceSummary {
  const tags = tagMap(i.Tags);
  return {
    instanceId: i.InstanceId ?? '',
    name: tags.Name ?? '',
    state: i.State?.Name ?? 'unknown',
    stateCode: i.State?.Code ?? 0,
    instanceType: i.InstanceType ?? '',
    imageId: i.ImageId ?? '',
    keyName: i.KeyName ?? '',
    launchTime: i.LaunchTime?.toISOString() ?? '',
    privateIp: i.PrivateIpAddress ?? '',
    publicIp: i.PublicIpAddress ?? '',
    privateDns: i.PrivateDnsName ?? '',
    publicDns: i.PublicDnsName ?? '',
    vpcId: i.VpcId ?? '',
    subnetId: i.SubnetId ?? '',
    availabilityZone: i.Placement?.AvailabilityZone ?? '',
    securityGroups: (i.SecurityGroups ?? []).map((s) => ({ id: s.GroupId ?? '', name: s.GroupName ?? '' })),
    platform: i.PlatformDetails ?? i.Platform ?? 'Linux/UNIX',
    architecture: i.Architecture ?? '',
    iamInstanceProfile: i.IamInstanceProfile?.Arn ?? '',
    tags,
  };
}

// -------------------------------------------------------------- instances

async function listInstances(): Promise<{ instances: Ec2InstanceSummary[] }> {
  try {
    const client = getEc2Client();
    const instances: Ec2InstanceSummary[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(new DescribeInstancesCommand({ NextToken: nextToken, MaxResults: 1000 }));
      for (const reservation of resp.Reservations ?? []) {
        for (const instance of reservation.Instances ?? []) {
          instances.push(mapInstance(instance));
        }
      }
      nextToken = resp.NextToken;
    } while (nextToken);
    return { instances };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getInstance(instanceId: string): Promise<Ec2InstanceDetail> {
  try {
    const client = getEc2Client();
    const resp = await client.send(new DescribeInstancesCommand({ InstanceIds: [instanceId] }));
    const instance = resp.Reservations?.[0]?.Instances?.[0];
    if (!instance) {
      throw new ApiRequestError(`Instance ${instanceId} was not found.`, 'InvalidInstanceID.NotFound', 404);
    }
    let userData = '';
    try {
      const attr = await client.send(
        new DescribeInstanceAttributeCommand({ InstanceId: instanceId, Attribute: 'userData' }),
      );
      if (attr.UserData?.Value) {
        userData = atob(attr.UserData.Value);
      }
    } catch {
      /* attribute may be unsupported by the endpoint */
    }

    const base = mapInstance(instance);
    return {
      ...base,
      stateReason: instance.StateReason?.Message ?? '',
      stateTransitionReason: instance.StateTransitionReason ?? '',
      tenancy: instance.Placement?.Tenancy ?? '',
      ebsOptimized: !!instance.EbsOptimized,
      monitoring: instance.Monitoring?.State ?? '',
      rootDeviceName: instance.RootDeviceName ?? '',
      rootDeviceType: instance.RootDeviceType ?? '',
      virtualizationType: instance.VirtualizationType ?? '',
      hypervisor: instance.Hypervisor ?? '',
      cpuOptions: instance.CpuOptions
        ? `${instance.CpuOptions.CoreCount ?? '?'} core(s), ${instance.CpuOptions.ThreadsPerCore ?? '?'} thread(s) per core`
        : '',
      userData,
      blockDevices: (instance.BlockDeviceMappings ?? []).map((b) => ({
        deviceName: b.DeviceName ?? '',
        volumeId: b.Ebs?.VolumeId ?? '',
        status: b.Ebs?.Status ?? '',
        deleteOnTermination: !!b.Ebs?.DeleteOnTermination,
      })),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function runInstances(payload: RunInstancesPayload): Promise<{ instanceIds: string[] }> {
  if (!payload.imageId.trim()) {
    throw new ApiRequestError('An AMI is required.', 'BadRequest', 400);
  }
  if (!payload.instanceType.trim()) {
    throw new ApiRequestError('An instance type is required.', 'BadRequest', 400);
  }
  if (payload.minCount < 1 || payload.maxCount < payload.minCount) {
    throw new ApiRequestError('Instance count must be at least 1 and the maximum cannot be lower than the minimum.', 'BadRequest', 400);
  }
  const tags: Record<string, string> = { ...(payload.tags ?? {}) };
  if (payload.name?.trim()) tags.Name = payload.name.trim();

  try {
    const resp = await getEc2Client().send(
      new RunInstancesCommand({
        ImageId: payload.imageId.trim(),
        InstanceType: payload.instanceType.trim() as never,
        MinCount: payload.minCount,
        MaxCount: payload.maxCount,
        KeyName: payload.keyName?.trim() || undefined,
        SubnetId: payload.subnetId?.trim() || undefined,
        SecurityGroupIds: payload.securityGroupIds?.length ? payload.securityGroupIds : undefined,
        UserData: payload.userData?.trim() ? btoa(unescape(encodeURIComponent(payload.userData))) : undefined,
        IamInstanceProfile: payload.iamInstanceProfile?.trim()
          ? { Arn: payload.iamInstanceProfile.trim() }
          : undefined,
        EbsOptimized: payload.ebsOptimized,
        TagSpecifications: tagList(tags)
          ? [{ ResourceType: 'instance', Tags: tagList(tags) }]
          : undefined,
      }),
    );
    return { instanceIds: (resp.Instances ?? []).map((i) => i.InstanceId ?? '').filter(Boolean) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function startInstances(instanceIds: string[]): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(new StartInstancesCommand({ InstanceIds: instanceIds }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function stopInstances(instanceIds: string[]): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(new StopInstancesCommand({ InstanceIds: instanceIds }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function rebootInstances(instanceIds: string[]): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(new RebootInstancesCommand({ InstanceIds: instanceIds }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function terminateInstances(instanceIds: string[]): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(new TerminateInstancesCommand({ InstanceIds: instanceIds }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function setInstanceTags(instanceId: string, tags: Record<string, string>): Promise<{ ok: boolean }> {
  const resources = [instanceId];
  const list = tagList(tags);
  if (!list) {
    throw new ApiRequestError('At least one tag is required.', 'BadRequest', 400);
  }
  try {
    await getEc2Client().send(new CreateTagsCommand({ Resources: resources, Tags: list }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function removeInstanceTags(instanceId: string, tagKeys: string[]): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(
      new DeleteTagsCommand({ Resources: [instanceId], Tags: tagKeys.map((Key) => ({ Key })) }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ------------------------------------------------------------------ images

async function listImages(): Promise<{ images: Ec2Ami[] }> {
  try {
    const client = getEc2Client();
    const images: Ec2Ami[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(new DescribeImagesCommand({ NextToken: nextToken, MaxResults: 1000 }));
      for (const image of resp.Images ?? []) {
        images.push({
          imageId: image.ImageId ?? '',
          name: image.Name ?? '',
          description: image.Description ?? '',
          state: image.State ?? '',
          ownerId: image.OwnerId ?? '',
          ownerAlias: image.ImageOwnerAlias ?? '',
          creationDate: image.CreationDate ?? '',
          architecture: image.Architecture ?? '',
          platform: image.PlatformDetails ?? image.Platform ?? '',
          rootDeviceType: image.RootDeviceType ?? '',
          rootDeviceName: image.RootDeviceName ?? '',
          virtualizationType: image.VirtualizationType ?? '',
          public: !!image.Public,
          tags: tagMap(image.Tags),
        });
      }
      nextToken = resp.NextToken;
    } while (nextToken);
    return { images };
  } catch (err) {
    throw toApiError(err);
  }
}

async function listInstanceTypes(): Promise<{ instanceTypes: Ec2InstanceType[] }> {
  try {
    const client = getEc2Client();
    const instanceTypes: Ec2InstanceType[] = [];
    let nextToken: string | undefined;
    do {
      const resp = await client.send(
        new DescribeInstanceTypesCommand({ NextToken: nextToken, MaxResults: 1000 }),
      );
      for (const t of resp.InstanceTypes ?? []) {
        instanceTypes.push({
          instanceType: t.InstanceType ?? '',
          vcpus: t.VCpuInfo?.DefaultVCpus ?? 0,
          memoryMiB: t.MemoryInfo?.SizeInMiB ?? 0,
          architecture: t.ProcessorInfo?.SupportedArchitectures?.[0] ?? '',
          currentGeneration: !!t.CurrentGeneration,
          networkPerformance: t.NetworkInfo?.NetworkPerformance,
        });
      }
      nextToken = resp.NextToken;
    } while (nextToken);
    return { instanceTypes: instanceTypes.sort((a, b) => a.instanceType.localeCompare(b.instanceType)) };
  } catch (err) {
    throw toApiError(err);
  }
}

// ---------------------------------------------------------------- networks

async function listVpcs(): Promise<{ vpcs: Ec2Vpc[] }> {
  try {
    const resp = await getEc2Client().send(new DescribeVpcsCommand({}));
    return {
      vpcs: (resp.Vpcs ?? []).map((v) => ({
        vpcId: v.VpcId ?? '',
        cidrBlock: v.CidrBlock ?? '',
        isDefault: !!v.IsDefault,
        state: v.State ?? '',
        tags: tagMap(v.Tags),
      })),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function listSubnets(): Promise<{ subnets: Ec2Subnet[] }> {
  try {
    const resp = await getEc2Client().send(new DescribeSubnetsCommand({}));
    return {
      subnets: (resp.Subnets ?? []).map((s) => ({
        subnetId: s.SubnetId ?? '',
        vpcId: s.VpcId ?? '',
        cidrBlock: s.CidrBlock ?? '',
        availabilityZone: s.AvailabilityZone ?? '',
        availableIpAddressCount: s.AvailableIpAddressCount ?? 0,
        defaultForAz: !!s.DefaultForAz,
        mapPublicIpOnLaunch: !!s.MapPublicIpOnLaunch,
        tags: tagMap(s.Tags),
      })),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

// --------------------------------------------------------- security groups

async function listSecurityGroups(): Promise<{ securityGroups: Ec2SecurityGroup[] }> {
  try {
    const resp = await getEc2Client().send(new DescribeSecurityGroupsCommand({}));
    return { securityGroups: (resp.SecurityGroups ?? []).map(mapSecurityGroup) };
  } catch (err) {
    throw toApiError(err);
  }
}

async function getSecurityGroup(groupId: string): Promise<Ec2SecurityGroup> {
  try {
    const resp = await getEc2Client().send(new DescribeSecurityGroupsCommand({ GroupIds: [groupId] }));
    const group = resp.SecurityGroups?.[0];
    if (!group) {
      throw new ApiRequestError(`Security group ${groupId} was not found.`, 'InvalidGroup.NotFound', 404);
    }
    return mapSecurityGroup(group);
  } catch (err) {
    throw toApiError(err);
  }
}

async function createSecurityGroup(payload: {
  name: string;
  description: string;
  vpcId?: string;
  tags?: Record<string, string>;
}): Promise<{ groupId: string }> {
  if (!payload.name.trim()) {
    throw new ApiRequestError('Security group name is required.', 'BadRequest', 400);
  }
  try {
    const resp = await getEc2Client().send(
      new CreateSecurityGroupCommand({
        GroupName: payload.name.trim(),
        Description: payload.description.trim() || payload.name.trim(),
        VpcId: payload.vpcId?.trim() || undefined,
        TagSpecifications: tagList(payload.tags)
          ? [{ ResourceType: 'security-group', Tags: tagList(payload.tags) }]
          : undefined,
      }),
    );
    return { groupId: resp.GroupId ?? '' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteSecurityGroup(groupId: string): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(new DeleteSecurityGroupCommand({ GroupId: groupId }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

function buildIpPermission(rule: AddRulePayload) {
  const protocol = rule.protocol.trim() || 'tcp';
  const isAll = protocol === '-1' || protocol.toLowerCase() === 'all';
  const fromPort = !isAll && rule.fromPort !== undefined ? rule.fromPort : undefined;
  const toPort = !isAll && rule.toPort !== undefined ? rule.toPort : fromPort;
  return {
    IpProtocol: isAll ? '-1' : protocol,
    FromPort: fromPort,
    ToPort: toPort,
    IpRanges: rule.cidr?.trim() ? [{ CidrIp: rule.cidr.trim(), Description: rule.description?.trim() || undefined }] : [],
  };
}

async function addIngressRule(groupId: string, rule: AddRulePayload): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(
      new AuthorizeSecurityGroupIngressCommand({ GroupId: groupId, IpPermissions: [buildIpPermission(rule)] }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function addEgressRule(groupId: string, rule: AddRulePayload): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(
      new AuthorizeSecurityGroupEgressCommand({ GroupId: groupId, IpPermissions: [buildIpPermission(rule)] }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function removeIngressRule(groupId: string, rule: RulePermission): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(
      new RevokeSecurityGroupIngressCommand({
        GroupId: groupId,
        IpPermissions: [
          {
            IpProtocol: rule.protocol,
            FromPort: rule.fromPort,
            ToPort: rule.toPort,
            IpRanges: rule.ipRanges.map((r) => ({ CidrIp: r.cidr })),
            Ipv6Ranges: rule.ipv6Ranges.map((r) => ({ CidrIpv6: r.cidr })),
            UserIdGroupPairs: rule.groupRefs.map((g) => ({ GroupId: g.groupId, GroupName: g.groupName || undefined })),
          },
        ],
      }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function removeEgressRule(groupId: string, rule: RulePermission): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(
      new RevokeSecurityGroupEgressCommand({
        GroupId: groupId,
        IpPermissions: [
          {
            IpProtocol: rule.protocol,
            FromPort: rule.fromPort,
            ToPort: rule.toPort,
            IpRanges: rule.ipRanges.map((r) => ({ CidrIp: r.cidr })),
            Ipv6Ranges: rule.ipv6Ranges.map((r) => ({ CidrIpv6: r.cidr })),
            UserIdGroupPairs: rule.groupRefs.map((g) => ({ GroupId: g.groupId, GroupName: g.groupName || undefined })),
          },
        ],
      }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// -------------------------------------------------------------- key pairs

async function listKeyPairs(): Promise<{ keyPairs: Ec2KeyPair[] }> {
  try {
    const resp = await getEc2Client().send(new DescribeKeyPairsCommand({}));
    return {
      keyPairs: (resp.KeyPairs ?? []).map((k) => ({
        keyName: k.KeyName ?? '',
        keyPairId: k.KeyPairId ?? '',
        keyType: k.KeyType ?? 'rsa',
        fingerprint: k.KeyFingerprint ?? '',
        createTime: k.CreateTime?.toISOString() ?? '',
        tags: tagMap(k.Tags),
      })),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createKeyPair(payload: {
  name: string;
  keyType: string;
  keyFormat: string;
}): Promise<{ keyName: string; keyMaterial: string }> {
  if (!payload.name.trim()) {
    throw new ApiRequestError('Key pair name is required.', 'BadRequest', 400);
  }
  try {
    const resp = await getEc2Client().send(
      new CreateKeyPairCommand({
        KeyName: payload.name.trim(),
        KeyType: payload.keyType as never,
        KeyFormat: payload.keyFormat as never,
      }),
    );
    return { keyName: resp.KeyName ?? payload.name.trim(), keyMaterial: resp.KeyMaterial ?? '' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteKeyPair(keyName: string): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(new DeleteKeyPairCommand({ KeyName: keyName }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// ---------------------------------------------------------------- volumes

async function listVolumes(instanceId?: string): Promise<{ volumes: Ec2Volume[] }> {
  try {
    const resp = await getEc2Client().send(
      new DescribeVolumesCommand({
        Filters: instanceId ? [{ Name: 'attachment.instance-id', Values: [instanceId] }] : undefined,
      }),
    );
    return {
      volumes: (resp.Volumes ?? []).map((v) => ({
        volumeId: v.VolumeId ?? '',
        size: v.Size ?? 0,
        state: v.State ?? '',
        volumeType: v.VolumeType ?? '',
        availabilityZone: v.AvailabilityZone ?? '',
        instanceId: v.Attachments?.[0]?.InstanceId ?? '',
        device: v.Attachments?.[0]?.Device ?? '',
        encrypted: !!v.Encrypted,
        createTime: v.CreateTime?.toISOString() ?? '',
        iops: v.Iops,
        throughput: v.Throughput,
        tags: tagMap(v.Tags),
      })),
    };
  } catch (err) {
    throw toApiError(err);
  }
}

async function createVolume(payload: CreateVolumePayload): Promise<{ volumeId: string }> {
  if (!payload.size || payload.size < 1) {
    throw new ApiRequestError('Volume size must be at least 1 GiB.', 'BadRequest', 400);
  }
  if (!payload.availabilityZone.trim()) {
    throw new ApiRequestError('An availability zone is required.', 'BadRequest', 400);
  }
  try {
    const resp = await getEc2Client().send(
      new CreateVolumeCommand({
        AvailabilityZone: payload.availabilityZone.trim(),
        Size: payload.size,
        VolumeType: payload.volumeType as never,
        Iops: payload.iops,
        Throughput: payload.throughput,
        Encrypted: payload.encrypted,
        TagSpecifications: payload.tagName?.trim()
          ? [{ ResourceType: 'volume', Tags: [{ Key: 'Name', Value: payload.tagName.trim() }] }]
          : undefined,
      }),
    );
    return { volumeId: resp.VolumeId ?? '' };
  } catch (err) {
    throw toApiError(err);
  }
}

async function deleteVolume(volumeId: string): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(new DeleteVolumeCommand({ VolumeId: volumeId }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function attachVolume(volumeId: string, instanceId: string, device: string): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(
      new AttachVolumeCommand({ VolumeId: volumeId, InstanceId: instanceId, Device: device.trim() || '/dev/xvdf' }),
    );
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

async function detachVolume(volumeId: string): Promise<{ ok: boolean }> {
  try {
    await getEc2Client().send(new DetachVolumeCommand({ VolumeId: volumeId }));
    return { ok: true };
  } catch (err) {
    throw toApiError(err);
  }
}

// -------------------------------------------------------------------- api

export const ec2Api = {
  listInstances,
  getInstance,
  runInstances,
  startInstances,
  stopInstances,
  rebootInstances,
  terminateInstances,
  setInstanceTags,
  removeInstanceTags,
  listImages,
  listInstanceTypes,
  listVpcs,
  listSubnets,
  listSecurityGroups,
  getSecurityGroup,
  createSecurityGroup,
  deleteSecurityGroup,
  addIngressRule,
  addEgressRule,
  removeIngressRule,
  removeEgressRule,
  listKeyPairs,
  createKeyPair,
  deleteKeyPair,
  listVolumes,
  createVolume,
  deleteVolume,
  attachVolume,
  detachVolume,
};
