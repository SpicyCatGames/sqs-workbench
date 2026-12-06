import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  codeDeployApi,
  type DeployApplication,
  type DeploymentConfig,
  type DeploymentGroup,
  type DeploymentGroupPayload,
} from '../../lib/codeDeployApi';
import { errorMessage, useToast } from '../../lib/context';
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Modal,
  Select,
  SkeletonRows,
  TextInput,
  Toggle,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { newTagFilter } from './CodeDeployUi';

interface Props {
  application: DeployApplication;
  groups: DeploymentGroup[];
  loading: boolean;
  error: string;
  onReload: () => void;
}

function emptyPayload(application: DeployApplication, configs: DeploymentConfig[]): DeploymentGroupPayload {
  const preferred = configs.find((c) => c.computePlatform === application.computePlatform);
  return {
    applicationName: application.name,
    deploymentGroupName: '',
    deploymentConfigName: preferred?.name ?? '',
    serviceRoleArn: 'arn:aws:iam::000000000000:role/codedeploy-role',
    ec2TagFilters: [],
    onPremisesTagFilters: [],
    autoScalingGroups: [],
    deploymentType: application.computePlatform === 'Server' ? 'IN_PLACE' : 'BLUE_GREEN',
    deploymentOption: application.computePlatform === 'Server' ? '' : 'WITH_TRAFFIC_CONTROL',
    ecsClusterName: '',
    ecsServiceName: '',
    targetGroupPairNames: ['', ''],
    listenerArns: [''],
    autoRollbackOnFailure: false,
  };
}

function payloadFrom(group: DeploymentGroup): DeploymentGroupPayload {
  const pair = group.targetGroupPairName ? group.targetGroupPairName.split(', ') : ['', ''];
  return {
    applicationName: group.applicationName,
    deploymentGroupName: group.name,
    deploymentConfigName: group.deploymentConfigName,
    serviceRoleArn: group.serviceRoleArn,
    ec2TagFilters: group.ec2TagFilters,
    onPremisesTagFilters: group.onPremisesTagFilters,
    autoScalingGroups: group.autoScalingGroups,
    deploymentType: group.deploymentType,
    deploymentOption: group.deploymentOption,
    ecsClusterName: group.ecsClusterName,
    ecsServiceName: group.ecsServiceName,
    targetGroupPairNames: [pair[0] ?? '', pair[1] ?? ''],
    listenerArns: group.listenerArns.length ? group.listenerArns : [''],
    autoRollbackOnFailure: group.autoRollbackOnFailure,
  };
}

export function DeploymentGroupsTab({ application, groups, loading, error, onReload }: Props) {
  const { toast } = useToast();
  const [configs, setConfigs] = useState<DeploymentConfig[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingName, setEditingName] = useState('');
  const [payload, setPayload] = useState<DeploymentGroupPayload>(() => emptyPayload(application, []));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DeploymentGroup | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    codeDeployApi
      .listDeploymentConfigs()
      .then((res) =>
        setConfigs(
          res.configs.filter(
            (c) => c.computePlatform === application.computePlatform || c.computePlatform === 'Server',
          ),
        ),
      )
      .catch(() => setConfigs([]));
  }, [application.computePlatform]);

  const platformConfigs = useMemo(
    () => configs.filter((c) => c.computePlatform === application.computePlatform),
    [configs, application.computePlatform],
  );

  const patch = (next: Partial<DeploymentGroupPayload>) => setPayload((p) => ({ ...p, ...next }));

  const openCreate = () => {
    setEditingName('');
    setPayload(emptyPayload(application, configs));
    setFormError('');
    setEditorOpen(true);
  };

  const openEdit = (group: DeploymentGroup) => {
    setEditingName(group.name);
    setPayload(payloadFrom(group));
    setFormError('');
    setEditorOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setFormError('');
    try {
      if (editingName) {
        await codeDeployApi.updateDeploymentGroup(payload, editingName);
        toast('success', 'Deployment group updated', payload.deploymentGroupName);
      } else {
        await codeDeployApi.createDeploymentGroup(payload);
        toast('success', 'Deployment group created', payload.deploymentGroupName);
      }
      setEditorOpen(false);
      onReload();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await codeDeployApi.deleteDeploymentGroup(application.name, deleteTarget.name);
      toast('success', 'Deployment group deleted', deleteTarget.name);
      setDeleteTarget(null);
      onReload();
    } catch (err) {
      toast('error', 'Delete failed', errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const isServer = application.computePlatform === 'Server';
  const isEcs = application.computePlatform === 'ECS';

  return (
    <>
      <div className="card-title-row" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="card-title">Deployment groups</h2>
          <p className="card-subtitle">
            A deployment group selects the targets of a deployment and the configuration that controls how traffic
            moves between them.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="ghost" size="sm" onClick={onReload} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={openCreate}>
            <Plus size={14} /> Create deployment group
          </Button>
        </div>
      </div>

      {loading && (
        <div className="table-wrap">
          <SkeletonRows rows={4} />
        </div>
      )}
      {!loading && error && (
        <div className="card">
          <ErrorState message={error} onRetry={onReload} />
        </div>
      )}

      {!loading && !error && groups.length === 0 && (
        <div className="card">
          <EmptyState
            title="No deployment groups"
            description="Create a deployment group to describe where this application deploys."
            action={
              <Button variant="primary" onClick={openCreate}>
                <Plus size={15} /> Create deployment group
              </Button>
            }
          />
        </div>
      )}

      {!loading && !error && groups.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Deployment group</th>
                <th>Configuration</th>
                <th>Deployment type</th>
                <th>Targets</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => {
                const filters = [...group.ec2TagFilters, ...group.onPremisesTagFilters];
                return (
                  <tr key={group.name}>
                    <td>
                      <div className="qname">{group.name}</div>
                      <div className="qurl mono" style={{ fontSize: 11.5 }}>{group.id}</div>
                    </td>
                    <td className="mono" style={{ fontSize: 12.5 }}>{group.deploymentConfigName || '—'}</td>
                    <td>{group.deploymentType || '—'}</td>
                    <td>
                      {isEcs ? (
                        group.ecsServiceName ? (
                          <span className="mono" style={{ fontSize: 12 }}>
                            {group.ecsClusterName} / {group.ecsServiceName}
                          </span>
                        ) : (
                          <span className="muted">—</span>
                        )
                      ) : filters.length === 0 && group.autoScalingGroups.length === 0 ? (
                        <span className="muted">All instances</span>
                      ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {filters.map((f, i) => (
                            <span className="badge" key={`${f.key}-${i}`}>
                              {f.key}
                              {f.value ? `=${f.value}` : ''}
                            </span>
                          ))}
                          {group.autoScalingGroups.map((name) => (
                            <span className="badge" key={name}>{name}</span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="row-actions">
                        <IconButton title="Edit deployment group" onClick={() => openEdit(group)}>
                          <Pencil size={14} />
                        </IconButton>
                        <IconButton
                          className="danger"
                          title="Delete deployment group"
                          onClick={() => setDeleteTarget(group)}
                        >
                          <Trash2 size={15} />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={editorOpen}
        title={editingName ? `Edit ${editingName}` : 'Create deployment group'}
        subtitle={application.name}
        wide
        onClose={() => setEditorOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditorOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={saving}>
              {editingName ? 'Save changes' : 'Create deployment group'}
            </Button>
          </>
        }
      >
        {formError && <div className="inline-error">{formError}</div>}
        <div className="form-grid">
          <Field label="Deployment group name">
            <TextInput
              value={payload.deploymentGroupName}
              onChange={(e) => patch({ deploymentGroupName: e.target.value })}
              placeholder="my-deployment-group"
              spellCheck={false}
            />
          </Field>
          <Field label="Service role ARN">
            <TextInput
              value={payload.serviceRoleArn}
              onChange={(e) => patch({ serviceRoleArn: e.target.value })}
              placeholder="arn:aws:iam::000000000000:role/codedeploy-role"
              spellCheck={false}
            />
          </Field>
          <Field label="Deployment configuration">
            <Select
              value={payload.deploymentConfigName}
              onChange={(e) => patch({ deploymentConfigName: e.target.value })}
            >
              <option value="">Choose a configuration…</option>
              {(platformConfigs.length ? platformConfigs : configs).map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Deployment type">
            <Select
              value={payload.deploymentType}
              onChange={(e) =>
                patch({
                  deploymentType: e.target.value,
                  deploymentOption:
                    e.target.value === 'BLUE_GREEN' ? 'WITH_TRAFFIC_CONTROL' : '',
                })
              }
            >
              <option value="IN_PLACE">In-place</option>
              <option value="BLUE_GREEN">Blue/green</option>
            </Select>
          </Field>
        </div>

        {isServer && (
          <>
            <h3 className="card-title" style={{ margin: '16px 0 8px' }}>EC2 tag filters</h3>
            <p className="field-hint" style={{ marginTop: 0 }}>
              Instances that match all filters are included in deployments. No filters means every instance.
            </p>
            {payload.ec2TagFilters.map((filter, i) => (
              <div className="env-var-row" key={i}>
                <TextInput
                  value={filter.key}
                  onChange={(e) =>
                    patch({
                      ec2TagFilters: payload.ec2TagFilters.map((f, index) =>
                        index === i ? { ...f, key: e.target.value } : f,
                      ),
                    })
                  }
                  placeholder="Tag key (e.g. Name)"
                  spellCheck={false}
                />
                <TextInput
                  value={filter.value}
                  onChange={(e) =>
                    patch({
                      ec2TagFilters: payload.ec2TagFilters.map((f, index) =>
                        index === i ? { ...f, value: e.target.value } : f,
                      ),
                    })
                  }
                  placeholder="Tag value (e.g. web)"
                />
                <Select
                  value={filter.type}
                  onChange={(e) =>
                    patch({
                      ec2TagFilters: payload.ec2TagFilters.map((f, index) =>
                        index === i ? { ...f, type: e.target.value } : f,
                      ),
                    })
                  }
                >
                  <option value="KEY_AND_VALUE">Key and value</option>
                  <option value="KEY_ONLY">Key only</option>
                  <option value="VALUE_ONLY">Value only</option>
                </Select>
                <IconButton
                  className="danger"
                  title="Remove filter"
                  onClick={() =>
                    patch({ ec2TagFilters: payload.ec2TagFilters.filter((_, index) => index !== i) })
                  }
                >
                  <Trash2 size={14} />
                </IconButton>
              </div>
            ))}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => patch({ ec2TagFilters: [...payload.ec2TagFilters, newTagFilter()] })}
            >
              <Plus size={13} /> Add EC2 tag filter
            </Button>

            <Field label="Auto scaling groups" className="span-2" hint="Comma-separated Auto Scaling group names.">
              <TextInput
                value={payload.autoScalingGroups.join(', ')}
                onChange={(e) =>
                  patch({ autoScalingGroups: e.target.value.split(',').map((v) => v.trim()).filter(Boolean) })
                }
                placeholder="my-asg"
                spellCheck={false}
              />
            </Field>
          </>
        )}

        {isEcs && (
          <>
            <h3 className="card-title" style={{ margin: '16px 0 8px' }}>ECS service</h3>
            <div className="form-grid">
              <Field label="Cluster name">
                <TextInput
                  value={payload.ecsClusterName}
                  onChange={(e) => patch({ ecsClusterName: e.target.value })}
                  placeholder="my-cluster"
                  spellCheck={false}
                />
              </Field>
              <Field label="Service name">
                <TextInput
                  value={payload.ecsServiceName}
                  onChange={(e) => patch({ ecsServiceName: e.target.value })}
                  placeholder="my-service"
                  spellCheck={false}
                />
              </Field>
              <Field label="Blue target group">
                <TextInput
                  value={payload.targetGroupPairNames[0] ?? ''}
                  onChange={(e) =>
                    patch({
                      targetGroupPairNames: [e.target.value, payload.targetGroupPairNames[1] ?? ''],
                    })
                  }
                  placeholder="my-blue-tg"
                  spellCheck={false}
                />
              </Field>
              <Field label="Green target group">
                <TextInput
                  value={payload.targetGroupPairNames[1] ?? ''}
                  onChange={(e) =>
                    patch({
                      targetGroupPairNames: [payload.targetGroupPairNames[0] ?? '', e.target.value],
                    })
                  }
                  placeholder="my-green-tg"
                  spellCheck={false}
                />
              </Field>
              <Field
                label="Production listener ARN"
                className="span-2"
                hint="The ELB v2 listener whose default rule CodeDeploy shifts between the target groups."
              >
                <TextInput
                  value={payload.listenerArns[0] ?? ''}
                  onChange={(e) => patch({ listenerArns: [e.target.value] })}
                  placeholder="arn:aws:elasticloadbalancing:…:listener/app/my-alb/…"
                  spellCheck={false}
                />
              </Field>
            </div>
          </>
        )}

        <div style={{ marginTop: 12 }}>
          <Toggle
            checked={payload.autoRollbackOnFailure}
            onChange={(v) => patch({ autoRollbackOnFailure: v })}
            label="Roll back the deployment when it fails"
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete deployment group?"
        message={
          <>
            Delete deployment group <strong>{deleteTarget?.name}</strong>? Deployment history for the group is
            removed.
          </>
        }
        confirmLabel="Delete deployment group"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
}
