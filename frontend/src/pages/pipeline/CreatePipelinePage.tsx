import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2, Workflow } from 'lucide-react';
import { codePipelineApi, type PipelineDefinition } from '../../lib/codePipelineApi';
import { codeBuildApi } from '../../lib/codeBuildApi';
import { codeDeployApi } from '../../lib/codeDeployApi';
import { s3Api } from '../../lib/s3Api';
import { errorMessage, useToast } from '../../lib/context';
import { Button, Field, IconButton, Select, TextInput } from '../../components/ui';
import {
  ACTION_CATEGORIES,
  ACTION_PROVIDERS,
  providerFor,
  defaultStages,
} from './PipelineUi';

interface ActionForm {
  id: number;
  providerKey: string;
  name: string;
  runOrder: number;
  configuration: { key: string; value: string }[];
  inputArtifacts: string;
  outputArtifacts: string;
}

interface StageForm {
  id: number;
  name: string;
  actions: ActionForm[];
}

function splitArtifacts(value: string): string[] {
  return value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

export function CreatePipelinePage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const nextId = useRef(1000);

  const [name, setName] = useState('');
  const [roleArn, setRoleArn] = useState('');
  const [bucket, setBucket] = useState('');
  const [stages, setStages] = useState<StageForm[]>(defaultStages);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [buckets, setBuckets] = useState<string[]>([]);
  const [projects, setProjects] = useState<string[]>([]);
  const [deployApps, setDeployApps] = useState<string[]>([]);

  useEffect(() => {
    s3Api
      .listBuckets()
      .then((res) => setBuckets(res.buckets.map((b) => b.name)))
      .catch(() => setBuckets([]));
    codeBuildApi
      .listProjects()
      .then((res) => setProjects(res.projects.map((p) => p.name)))
      .catch(() => setProjects([]));
    codeDeployApi
      .listApplications()
      .then((res) => setDeployApps(res.applications.map((a) => a.name)))
      .catch(() => setDeployApps([]));
  }, []);

  const updateStage = (stageId: number, patch: Partial<StageForm>) => {
    setStages((prev) => prev.map((s) => (s.id === stageId ? { ...s, ...patch } : s)));
  };

  const updateAction = (stageId: number, actionId: number, patch: Partial<ActionForm>) => {
    setStages((prev) =>
      prev.map((s) =>
        s.id === stageId
          ? { ...s, actions: s.actions.map((a) => (a.id === actionId ? { ...a, ...patch } : a)) }
          : s,
      ),
    );
  };

  const addAction = (stageId: number) => {
    setStages((prev) =>
      prev.map((s) =>
        s.id === stageId
          ? {
              ...s,
              actions: [
                ...s.actions,
                {
                  id: nextId.current++,
                  providerKey: 'CodeBuild',
                  name: `Action${s.actions.length + 1}`,
                  runOrder: s.actions.length + 1,
                  configuration: [{ key: 'ProjectName', value: '' }],
                  inputArtifacts: 'SourceArtifact',
                  outputArtifacts: '',
                },
              ],
            }
          : s,
      ),
    );
  };

  const removeAction = (stageId: number, actionId: number) => {
    setStages((prev) =>
      prev.map((s) =>
        s.id === stageId ? { ...s, actions: s.actions.filter((a) => a.id !== actionId) } : s,
      ),
    );
  };

  const addStage = () => {
    setStages((prev) => [
      ...prev,
      {
        id: nextId.current++,
        name: `Stage${prev.length + 1}`,
        actions: [
          {
            id: nextId.current++,
            providerKey: 'CodeBuild',
            name: 'Action',
            runOrder: 1,
            configuration: [{ key: 'ProjectName', value: '' }],
            inputArtifacts: 'SourceArtifact',
            outputArtifacts: '',
          },
        ],
      },
    ]);
  };

  const moveStage = (index: number, delta: number) => {
    setStages((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const removeStage = (stageId: number) => {
    setStages((prev) => (prev.length <= 1 ? prev : prev.filter((s) => s.id !== stageId)));
  };

  const changeProvider = (stageId: number, actionId: number, providerKey: string) => {
    const provider = providerFor(providerKey);
    updateAction(stageId, actionId, {
      providerKey,
      configuration: Object.entries(provider.configuration).map(([key, value]) => ({ key, value })),
      inputArtifacts: provider.inputs.join(', '),
      outputArtifacts: provider.outputs.join(', '),
    });
  };

  const definition = useMemo<PipelineDefinition>(
    () => ({
      name,
      roleArn,
      artifactStoreType: 'S3',
      artifactStoreLocation: bucket,
      stages: stages.map((s) => ({
        name: s.name,
        actions: s.actions.map((a) => {
          const provider = providerFor(a.providerKey);
          const configuration: Record<string, string> = {};
          for (const entry of a.configuration) {
            if (entry.key.trim()) configuration[entry.key.trim()] = entry.value;
          }
          return {
            name: a.name,
            category: provider.category,
            owner: provider.owner,
            provider: provider.provider,
            version: provider.version,
            runOrder: a.runOrder || 1,
            configuration,
            inputArtifacts: splitArtifacts(a.inputArtifacts),
            outputArtifacts: splitArtifacts(a.outputArtifacts),
          };
        }),
      })),
    }),
    [name, roleArn, bucket, stages],
  );

  const handleCreate = async () => {
    setSaving(true);
    setFormError('');
    try {
      const res = await codePipelineApi.createPipeline(definition);
      toast('success', 'Pipeline created', res.name);
      navigate(`/pipeline/pipelines/${encodeURIComponent(res.name)}`);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="breadcrumbs" style={{ marginBottom: 6 }}>
            <button type="button" className="link-btn" onClick={() => navigate('/pipeline')}>
              CodePipeline
            </button>
            <span className="sep">/</span>
            <span>Create pipeline</span>
          </div>
          <h1 className="page-title">Create pipeline</h1>
          <p className="page-description">
            Pipelines model your release process as a series of stages. Each stage runs actions such as source
            downloads, CodeBuild builds, manual approvals and CodeDeploy or S3 deployments.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="ghost" onClick={() => navigate('/pipeline')} disabled={saving}>
            <ArrowLeft size={15} /> Cancel
          </Button>
          <Button variant="primary" onClick={() => void handleCreate()} loading={saving}>
            <Workflow size={15} /> Create pipeline
          </Button>
        </div>
      </div>

      {formError && <div className="inline-error">{formError}</div>}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">Pipeline settings</h2>
        <div className="form-grid">
          <Field label="Pipeline name" hint="Letters, numbers and . @ - _ (up to 100 characters).">
            <TextInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="my-release-pipeline"
              spellCheck={false}
            />
          </Field>
          <Field label="Service role ARN" hint="The IAM role CodePipeline assumes to run the pipeline.">
            <TextInput
              value={roleArn}
              onChange={(e) => setRoleArn(e.target.value)}
              placeholder="arn:aws:iam::000000000000:role/service-role/AWSCodePipelineServiceRole"
              spellCheck={false}
            />
          </Field>
          <Field label="Artifact store bucket" hint="An existing S3 bucket that holds artifacts between stages.">
            <TextInput
              value={bucket}
              onChange={(e) => setBucket(e.target.value)}
              placeholder="my-pipeline-artifacts"
              list="pipeline-buckets"
              spellCheck={false}
            />
            <datalist id="pipeline-buckets">
              {buckets.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </Field>
          <Field label="Artifact store type">
            <Select value="S3" disabled>
              <option value="S3">Amazon S3</option>
            </Select>
          </Field>
        </div>
      </div>

      <datalist id="pipeline-codebuild-projects">
        {projects.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="pipeline-codedeploy-apps">
        {deployApps.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>

      {stages.map((stage, stageIndex) => (
        <div className="card card-pad" style={{ marginBottom: 16 }} key={stage.id}>
          <div className="card-title-row">
            <h2 className="card-title">
              Stage {stageIndex + 1}
            </h2>
            <div className="row-actions">
              <IconButton
                title="Move stage up"
                onClick={() => moveStage(stageIndex, -1)}
                disabled={stageIndex === 0}
              >
                <ArrowUp size={15} />
              </IconButton>
              <IconButton
                title="Move stage down"
                onClick={() => moveStage(stageIndex, 1)}
                disabled={stageIndex === stages.length - 1}
              >
                <ArrowDown size={15} />
              </IconButton>
              <IconButton
                className="danger"
                title="Remove stage"
                onClick={() => removeStage(stage.id)}
                disabled={stages.length <= 1}
              >
                <Trash2 size={15} />
              </IconButton>
            </div>
          </div>

          <div className="form-grid">
            <Field label="Stage name">
              <TextInput
                value={stage.name}
                onChange={(e) => updateStage(stage.id, { name: e.target.value })}
                spellCheck={false}
              />
            </Field>
          </div>

          {stage.actions.map((action, actionIndex) => {
            const provider = providerFor(action.providerKey);
            return (
              <div className="pipeline-action-editor" key={action.id}>
                <div className="pipeline-action-editor-head">
                  <span className="pipeline-action-editor-title">
                    Action {actionIndex + 1} · {provider.category} / {provider.provider}
                  </span>
                  <IconButton
                    className="danger"
                    title="Remove action"
                    onClick={() => removeAction(stage.id, action.id)}
                    disabled={stage.actions.length <= 1}
                  >
                    <Trash2 size={15} />
                  </IconButton>
                </div>
                <div className="form-grid">
                  <Field label="Action name">
                    <TextInput
                      value={action.name}
                      onChange={(e) => updateAction(stage.id, action.id, { name: e.target.value })}
                      spellCheck={false}
                    />
                  </Field>
                  <Field label="Category">
                    <Select
                      value={provider.category}
                      onChange={(e) => {
                        const first = ACTION_PROVIDERS.find((p) => p.category === e.target.value);
                        if (first) changeProvider(stage.id, action.id, first.key);
                      }}
                    >
                      {ACTION_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Provider">
                    <Select
                      value={action.providerKey}
                      onChange={(e) => changeProvider(stage.id, action.id, e.target.value)}
                    >
                      {ACTION_PROVIDERS.filter((p) => p.category === provider.category).map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.owner === 'ThirdParty' ? `${p.provider} (third party)` : p.provider}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Run order" hint="Actions with the same run order execute in parallel.">
                    <TextInput
                      type="number"
                      min={1}
                      value={action.runOrder}
                      onChange={(e) =>
                        updateAction(stage.id, action.id, { runOrder: Number(e.target.value) || 1 })
                      }
                    />
                  </Field>
                  <Field label="Input artifacts" hint="Comma-separated artifact names from earlier stages.">
                    <TextInput
                      value={action.inputArtifacts}
                      onChange={(e) =>
                        updateAction(stage.id, action.id, { inputArtifacts: e.target.value })
                      }
                      placeholder="SourceArtifact"
                      spellCheck={false}
                    />
                  </Field>
                  <Field label="Output artifacts" hint="Comma-separated artifact names produced by this action.">
                    <TextInput
                      value={action.outputArtifacts}
                      onChange={(e) =>
                        updateAction(stage.id, action.id, { outputArtifacts: e.target.value })
                      }
                      placeholder="BuildArtifact"
                      spellCheck={false}
                    />
                  </Field>
                </div>

                <div className="pipeline-config-editor">
                  <div className="pipeline-config-head">Configuration</div>
                  {action.configuration.map((entry, configIndex) => {
                    const listId =
                      entry.key === 'ProjectName'
                        ? 'pipeline-codebuild-projects'
                        : entry.key === 'ApplicationName'
                          ? 'pipeline-codedeploy-apps'
                          : entry.key === 'S3Bucket' || entry.key === 'BucketName'
                            ? 'pipeline-buckets'
                            : undefined;
                    return (
                      <div className="pipeline-config-row" key={`${entry.key}-${configIndex}`}>
                        <TextInput
                          value={entry.key}
                          onChange={(e) => {
                            const updated = [...action.configuration];
                            updated[configIndex] = { ...entry, key: e.target.value };
                            updateAction(stage.id, action.id, { configuration: updated });
                          }}
                          placeholder="Parameter"
                          spellCheck={false}
                        />
                        <TextInput
                          value={entry.value}
                          onChange={(e) => {
                            const updated = [...action.configuration];
                            updated[configIndex] = { ...entry, value: e.target.value };
                            updateAction(stage.id, action.id, { configuration: updated });
                          }}
                          placeholder="Value"
                          list={listId}
                          spellCheck={false}
                        />
                        <IconButton
                          className="danger"
                          title="Remove parameter"
                          onClick={() =>
                            updateAction(stage.id, action.id, {
                              configuration: action.configuration.filter((_, i) => i !== configIndex),
                            })
                          }
                        >
                          <Trash2 size={14} />
                        </IconButton>
                      </div>
                    );
                  })}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      updateAction(stage.id, action.id, {
                        configuration: [...action.configuration, { key: '', value: '' }],
                      })
                    }
                  >
                    <Plus size={13} /> Add parameter
                  </Button>
                </div>
              </div>
            );
          })}

          <Button variant="secondary" size="sm" onClick={() => addAction(stage.id)}>
            <Plus size={14} /> Add action
          </Button>
        </div>
      ))}

      <div style={{ display: 'flex', gap: 8, marginBottom: 24 }}>
        <Button variant="secondary" onClick={addStage}>
          <Plus size={15} /> Add stage
        </Button>
      </div>
    </div>
  );
}
