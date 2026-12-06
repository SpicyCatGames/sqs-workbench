import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Rocket } from 'lucide-react';
import {
  ec2Api,
  type Ec2Ami,
  type Ec2InstanceType,
  type Ec2KeyPair,
  type Ec2SecurityGroup,
  type Ec2Subnet,
  type Ec2Vpc,
} from '../../lib/ec2Api';
import { errorMessage, useToast } from '../../lib/context';
import { useReload } from '../../lib/useReload';
import { Button, ErrorState, Field, Select, SkeletonRows, Textarea, TextInput, Toggle } from '../../components/ui';

export function LaunchInstancePage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [params] = useSearchParams();

  const [images, setImages] = useState<Ec2Ami[]>([]);
  const [instanceTypes, setInstanceTypes] = useState<Ec2InstanceType[]>([]);
  const [keyPairs, setKeyPairs] = useState<Ec2KeyPair[]>([]);
  const [vpcs, setVpcs] = useState<Ec2Vpc[]>([]);
  const [subnets, setSubnets] = useState<Ec2Subnet[]>([]);
  const [securityGroups, setSecurityGroups] = useState<Ec2SecurityGroup[]>([]);

  const [name, setName] = useState('');
  const [imageId, setImageId] = useState(params.get('imageId') ?? '');
  const [instanceType, setInstanceType] = useState('');
  const [count, setCount] = useState(1);
  const [keyName, setKeyName] = useState('');
  const [vpcId, setVpcId] = useState('');
  const [subnetId, setSubnetId] = useState('');
  const [sgIds, setSgIds] = useState<string[]>([]);
  const [iamProfile, setIamProfile] = useState('');
  const [userData, setUserData] = useState('');
  const [ebsOptimized, setEbsOptimized] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const { loading, error, load } = useReload(async () => {
    const [img, types, keys, vpcRes, subnetRes, sgRes] = await Promise.all([
      ec2Api.listImages(),
      ec2Api.listInstanceTypes(),
      ec2Api.listKeyPairs(),
      ec2Api.listVpcs(),
      ec2Api.listSubnets(),
      ec2Api.listSecurityGroups(),
    ]);
    setImages(img.images);
    setInstanceTypes(types.instanceTypes);
    setKeyPairs(keys.keyPairs);
    setVpcs(vpcRes.vpcs);
    setSubnets(subnetRes.subnets);
    setSecurityGroups(sgRes.securityGroups);

    // Pick sensible defaults without clobbering a user's choice on refresh.
    setImageId((prev) => prev || img.images[0]?.imageId || '');
    setInstanceType((prev) => {
      if (prev) return prev;
      const preferred = ['t3.micro', 't2.micro', 't3.small', 'm5.large'];
      return preferred.find((t) => types.instanceTypes.some((x) => x.instanceType === t)) ?? types.instanceTypes[0]?.instanceType ?? '';
    });
    const defaultVpc = vpcRes.vpcs.find((v) => v.isDefault) ?? vpcRes.vpcs[0];
    setVpcId((prev) => prev || defaultVpc?.vpcId || '');
    setSubnetId((prev) => {
      if (prev) return prev;
      const match = subnetRes.subnets.find((s) => s.vpcId === defaultVpc?.vpcId && s.defaultForAz);
      return match?.subnetId ?? subnetRes.subnets.find((s) => s.vpcId === defaultVpc?.vpcId)?.subnetId ?? '';
    });
    const defaultGroup = sgRes.securityGroups.find((g) => g.vpcId === defaultVpc?.vpcId && g.groupName === 'default');
    setSgIds((prev) => (prev.length ? prev : defaultGroup ? [defaultGroup.groupId] : []));
  });

  const vpcSubnets = useMemo(() => subnets.filter((s) => !vpcId || s.vpcId === vpcId), [subnets, vpcId]);
  const vpcGroups = useMemo(() => securityGroups.filter((g) => !vpcId || g.vpcId === vpcId), [securityGroups, vpcId]);

  const selectedImage = images.find((i) => i.imageId === imageId);

  const handleVpcChange = (nextVpc: string) => {
    setVpcId(nextVpc);
    const nextSubnets = subnets.filter((s) => s.vpcId === nextVpc);
    setSubnetId(nextSubnets.find((s) => s.defaultForAz)?.subnetId ?? nextSubnets[0]?.subnetId ?? '');
    const nextGroups = securityGroups.filter((g) => g.vpcId === nextVpc);
    setSgIds(nextGroups.filter((g) => g.groupName === 'default').map((g) => g.groupId));
  };

  const toggleGroup = (id: string) => {
    setSgIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async () => {
    setFormError('');
    setSubmitting(true);
    try {
      const res = await ec2Api.runInstances({
        imageId,
        instanceType,
        minCount: count,
        maxCount: count,
        keyName: keyName || undefined,
        subnetId: subnetId || undefined,
        securityGroupIds: sgIds,
        userData: userData || undefined,
        name,
        iamInstanceProfile: iamProfile || undefined,
        ebsOptimized,
      });
      toast('success', 'Launch initiated', `${res.instanceIds.length || count} instance(s) launching.`);
      navigate(res.instanceIds[0] ? `/ec2/instances/${encodeURIComponent(res.instanceIds[0])}` : '/ec2');
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page">
      <div className="breadcrumbs">
        <Link to="/ec2">EC2</Link>
        <span className="sep">/</span>
        <Link to="/ec2">Instances</Link>
        <span className="sep">/</span>
        <span>Launch instance</span>
      </div>

      <div className="page-header">
        <div>
          <h1 className="page-title">Launch an instance</h1>
          <p className="page-description">
            Choose an Amazon Machine Image, an instance type and networking options. The instance boots on the configured endpoint.
          </p>
        </div>
      </div>

      {loading && (
        <div className="table-wrap">
          <SkeletonRows rows={8} />
        </div>
      )}

      {!loading && error && (
        <div className="card">
          <ErrorState message={error} onRetry={() => void load()} />
        </div>
      )}

      {!loading && !error && (
        <div className="prop-stack">
          <div className="card card-pad">
            <h3 className="card-title" style={{ marginBottom: 14 }}>Name and tags</h3>
            <div className="form-grid">
              <Field label="Name" hint="Shown in the instance list. Stored as the Name tag." className="span-2">
                <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="web-server" />
              </Field>
            </div>
          </div>

          <div className="card card-pad">
            <h3 className="card-title" style={{ marginBottom: 14 }}>Application and OS image (AMI)</h3>
            <div className="form-grid">
              <Field label="Amazon Machine Image" hint="Public and private images available on the endpoint." className="span-2">
                <Select value={imageId} onChange={(e) => setImageId(e.target.value)}>
                  {images.length === 0 && <option value="">No images available</option>}
                  {images.map((img) => (
                    <option key={img.imageId} value={img.imageId}>
                      {img.name || img.imageId} ({img.imageId}) — {img.architecture}
                    </option>
                  ))}
                </Select>
              </Field>
              {selectedImage && (
                <>
                  <Field label="AMI ID"><TextInput value={selectedImage.imageId} readOnly /></Field>
                  <Field label="Platform">{selectedImage.platform || selectedImage.rootDeviceType || '—'}</Field>
                  <Field label="Description" className="span-2">
                    <TextInput value={selectedImage.description || '—'} readOnly />
                  </Field>
                </>
              )}
            </div>
          </div>

          <div className="card card-pad">
            <h3 className="card-title" style={{ marginBottom: 14 }}>Instance type</h3>
            <div className="form-grid">
              <Field label="Instance type" hint="vCPU and memory of the virtual server." className="span-2">
                <Select value={instanceType} onChange={(e) => setInstanceType(e.target.value)}>
                  {instanceTypes.length === 0 && <option value="">No instance types available</option>}
                  {instanceTypes.map((t) => (
                    <option key={t.instanceType} value={t.instanceType}>
                      {t.instanceType}
                      {t.vcpus ? ` — ${t.vcpus} vCPU, ${Math.round(t.memoryMiB / 1024)} GiB` : ''}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Number of instances" hint="1 – 10 per launch.">
                <TextInput
                  type="number"
                  min={1}
                  max={10}
                  value={count}
                  onChange={(e) => setCount(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                />
              </Field>
              <Field label="EBS-optimized" hint="Dedicated throughput for EBS volumes.">
                <Toggle checked={ebsOptimized} onChange={setEbsOptimized} label="Use optimized EBS" />
              </Field>
            </div>
          </div>

          <div className="card card-pad">
            <h3 className="card-title" style={{ marginBottom: 14 }}>Key pair (login)</h3>
            <div className="form-grid">
              <Field label="Key pair name" hint="Optional. Needed to SSH into the instance." className="span-2">
                <Select value={keyName} onChange={(e) => setKeyName(e.target.value)}>
                  <option value="">Proceed without a key pair</option>
                  {keyPairs.map((k) => (
                    <option key={k.keyName} value={k.keyName}>{k.keyName} ({k.keyType})</option>
                  ))}
                </Select>
              </Field>
            </div>
            {keyPairs.length === 0 && (
              <div className="muted" style={{ fontSize: 12.5 }}>
                No key pairs found. Create one under <Link to="/ec2/key-pairs" className="text-info">Key pairs</Link> to enable SSH.
              </div>
            )}
          </div>

          <div className="card card-pad">
            <h3 className="card-title" style={{ marginBottom: 14 }}>Network settings</h3>
            <div className="form-grid">
              <Field label="VPC">
                <Select value={vpcId} onChange={(e) => handleVpcChange(e.target.value)}>
                  {vpcs.length === 0 && <option value="">No VPCs available</option>}
                  {vpcs.map((v) => (
                    <option key={v.vpcId} value={v.vpcId}>
                      {v.vpcId} {v.isDefault ? '(default)' : ''} — {v.cidrBlock}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Subnet">
                <Select value={subnetId} onChange={(e) => setSubnetId(e.target.value)}>
                  <option value="">No preference (default subnet)</option>
                  {vpcSubnets.map((s) => (
                    <option key={s.subnetId} value={s.subnetId}>
                      {s.subnetId} — {s.availabilityZone} ({s.cidrBlock})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="field" style={{ marginTop: 14 }}>
              <div className="field-label-wrap">
                <label className="field-label">Security groups</label>
                <p className="field-hint">Controls inbound and outbound traffic for the instance.</p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
                {vpcGroups.length === 0 && <span className="muted" style={{ fontSize: 13 }}>No security groups in this VPC.</span>}
                {vpcGroups.map((g) => (
                  <label key={g.groupId} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <input type="checkbox" checked={sgIds.includes(g.groupId)} onChange={() => toggleGroup(g.groupId)} />
                    <span className="mono">{g.groupName}</span>
                    <span className="muted">{g.groupId}</span>
                    <span className="muted">— {g.description}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="card card-pad">
            <h3 className="card-title" style={{ marginBottom: 14 }}>Advanced details</h3>
            <div className="form-grid">
              <Field label="IAM instance profile ARN" hint="Optional. Grants AWS permissions to the instance." className="span-2">
                <TextInput
                  value={iamProfile}
                  onChange={(e) => setIamProfile(e.target.value)}
                  placeholder="arn:aws:iam::123456789012:instance-profile/role-name"
                  spellCheck={false}
                />
              </Field>
              <Field label="User data" hint="Optional script run on first boot (cloud-init)." className="span-2">
                <Textarea
                  value={userData}
                  onChange={(e) => setUserData(e.target.value)}
                  rows={6}
                  placeholder={'#!/bin/bash\necho "Hello from cloud-init"'}
                  spellCheck={false}
                />
              </Field>
            </div>
          </div>

          {formError && <div className="inline-error">{formError}</div>}

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <Button variant="ghost" onClick={() => navigate('/ec2')} disabled={submitting}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleSubmit()}
              loading={submitting}
              disabled={!imageId || !instanceType}
            >
              <Rocket size={15} />
              Launch instance
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
