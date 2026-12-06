import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { CodeBuildProjectPayload } from '../../lib/codeBuildApi';
import { Button, Field, IconButton, Select, Textarea, TextInput, Toggle } from '../../components/ui';
import {
  ARTIFACTS_TYPES,
  COMMON_IMAGES,
  COMPUTE_TYPES,
  ENVIRONMENT_TYPES,
  SOURCE_TYPES,
  defaultProjectPayload,
  isRepositorySource,
  newEnvVar,
} from './CodeBuildUi';

interface Props {
  mode: 'create' | 'edit';
  initial?: CodeBuildProjectPayload;
  saving: boolean;
  error: string;
  onSubmit: (payload: CodeBuildProjectPayload) => void;
  onCancel: () => void;
}

export function ProjectForm({ mode, initial, saving, error, onSubmit, onCancel }: Props) {
  const [form, setForm] = useState<CodeBuildProjectPayload>(() => initial ?? defaultProjectPayload());
  const [tagRows, setTagRows] = useState<Array<{ key: string; value: string }>>(() =>
    Object.entries(initial?.tags ?? {}).map(([key, value]) => ({ key, value })),
  );

  const patch = (next: Partial<CodeBuildProjectPayload>) => setForm((f) => ({ ...f, ...next }));
  const patchSource = (next: Partial<CodeBuildProjectPayload['source']>) =>
    setForm((f) => ({ ...f, source: { ...f.source, ...next } }));
  const patchArtifacts = (next: Partial<CodeBuildProjectPayload['artifacts']>) =>
    setForm((f) => ({ ...f, artifacts: { ...f.artifacts, ...next } }));
  const patchEnvironment = (next: Partial<CodeBuildProjectPayload['environment']>) =>
    setForm((f) => ({ ...f, environment: { ...f.environment, ...next } }));

  const sourceHint = useMemo(
    () => SOURCE_TYPES.find((s) => s.type === form.source.type)?.hint ?? '',
    [form.source.type],
  );

  const submit = () => {
    const tags: Record<string, string> = {};
    for (const row of tagRows) {
      if (row.key.trim()) tags[row.key.trim()] = row.value;
    }
    onSubmit({ ...form, tags });
  };

  const updateEnvVar = (index: number, next: Partial<{ name: string; value: string; type: string }>) => {
    patchEnvironment({
      environmentVariables: form.environment.environmentVariables.map((v, i) =>
        i === index ? { ...v, ...next } : v,
      ),
    });
  };

  return (
    <>
      {error && <div className="inline-error">{error}</div>}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">Project configuration</h2>
        <p className="card-subtitle">A name, a description and the service role CodeBuild assumes.</p>
        <div className="form-grid">
          <Field label="Project name" hint="2–150 characters: letters, numbers, hyphens and underscores.">
            <TextInput
              value={form.name}
              onChange={(e) => patch({ name: e.target.value })}
              placeholder="my-build-project"
              spellCheck={false}
              disabled={mode === 'edit'}
            />
          </Field>
          <Field label="Service role ARN" hint="The role that grants this project access to AWS resources.">
            <TextInput
              value={form.serviceRole}
              onChange={(e) => patch({ serviceRole: e.target.value })}
              placeholder="arn:aws:iam::000000000000:role/codebuild-role"
              spellCheck={false}
            />
          </Field>
          <Field label="Description" className="span-2">
            <TextInput
              value={form.description}
              onChange={(e) => patch({ description: e.target.value })}
              placeholder="What this project builds"
            />
          </Field>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">Source</h2>
        <p className="card-subtitle">Where CodeBuild gets the code and buildspec for each build.</p>
        <div className="form-grid">
          <Field label="Source provider">
            <Select value={form.source.type} onChange={(e) => patchSource({ type: e.target.value })}>
              {SOURCE_TYPES.map((s) => (
                <option key={s.type} value={s.type}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          {form.source.type !== 'NO_SOURCE' && form.source.type !== 'S3' && (
            <Field label="Repository URL" hint={sourceHint}>
              <TextInput
                value={form.source.location}
                onChange={(e) => patchSource({ location: e.target.value })}
                placeholder={sourceHint}
                spellCheck={false}
              />
            </Field>
          )}
          {form.source.type === 'S3' && (
            <Field
              label="S3 source location"
              className="span-2"
              hint="Bucket and object key of the source .zip, e.g. my-bucket/source.zip."
            >
              <TextInput
                value={form.source.location}
                onChange={(e) => patchSource({ location: e.target.value })}
                placeholder="my-bucket/source.zip"
                spellCheck={false}
              />
            </Field>
          )}
          {isRepositorySource(form.source) && (
            <Field label="Git clone depth" hint="1 for a shallow clone; leave empty for the full history.">
              <TextInput
                type="number"
                min={0}
                value={form.source.gitCloneDepth ?? ''}
                onChange={(e) =>
                  patchSource({ gitCloneDepth: e.target.value ? Number(e.target.value) : undefined })
                }
              />
            </Field>
          )}
          <div className="span-2" style={{ display: 'flex', gap: 28, flexWrap: 'wrap', paddingBottom: 8 }}>
            <Toggle
              checked={!!form.source.reportBuildStatus}
              onChange={(v) => patchSource({ reportBuildStatus: v })}
              label="Report build status to the source provider"
            />
            <Toggle
              checked={!!form.source.insecureSsl}
              onChange={(v) => patchSource({ insecureSsl: v })}
              label="Ignore SSL warnings on the source repository"
            />
          </div>
          <Field
            label="Buildspec"
            className="span-2"
            hint="Inline buildspec.yml used by every build. Leave empty to use the buildspec.yml in the source."
          >
            <Textarea
              value={form.source.buildspec}
              onChange={(e) => patchSource({ buildspec: e.target.value })}
              rows={12}
              spellCheck={false}
              style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}
            />
          </Field>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">Environment</h2>
        <p className="card-subtitle">The Docker image, compute size and variables used to run your build.</p>
        <div className="form-grid">
          <Field label="Environment type">
            <Select value={form.environment.type} onChange={(e) => patchEnvironment({ type: e.target.value })}>
              {ENVIRONMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.replace(/_/g, ' ')}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Compute type">
            <Select
              value={form.environment.computeType}
              onChange={(e) => patchEnvironment({ computeType: e.target.value })}
            >
              {COMPUTE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.replace('BUILD_GENERAL1_', '')}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Environment image" className="span-2" hint="A CodeBuild image or any public image reference.">
            <TextInput
              value={form.environment.image}
              onChange={(e) => patchEnvironment({ image: e.target.value })}
              placeholder="aws/codebuild/standard:5.0"
              list="codebuild-images"
              spellCheck={false}
            />
            <datalist id="codebuild-images">
              {COMMON_IMAGES.map((image) => (
                <option key={image} value={image} />
              ))}
            </datalist>
          </Field>
          <Field label="Timeout (minutes)" hint="5–2160 minutes per build.">
            <TextInput
              type="number"
              min={5}
              max={2160}
              value={form.timeoutInMinutes}
              onChange={(e) => patch({ timeoutInMinutes: Number(e.target.value) })}
            />
          </Field>
          <Field label="Queued timeout (minutes)" hint="1–480 minutes waiting for a build slot.">
            <TextInput
              type="number"
              min={1}
              max={480}
              value={form.queuedTimeoutInMinutes}
              onChange={(e) => patch({ queuedTimeoutInMinutes: Number(e.target.value) })}
            />
          </Field>
          <div className="span-2" style={{ paddingBottom: 8 }}>
            <Toggle
              checked={form.environment.privilegedMode}
              onChange={(v) => patchEnvironment({ privilegedMode: v })}
              label="Enable privileged mode (required to run Docker in the build)"
            />
          </div>
        </div>

        <h3 className="card-title" style={{ margin: '14px 0 4px' }}>Environment variables</h3>
        <p className="field-hint" style={{ marginTop: 0 }}>
          Plaintext variables are visible in the console; parameter store variables are resolved at build time.
        </p>
        {form.environment.environmentVariables.length === 0 && (
          <p className="muted" style={{ fontSize: 12.5 }}>No environment variables.</p>
        )}
        {form.environment.environmentVariables.map((v, i) => (
          <div className="env-var-row" key={i}>
            <TextInput
              value={v.name}
              onChange={(e) => updateEnvVar(i, { name: e.target.value })}
              placeholder="NAME"
              spellCheck={false}
            />
            <TextInput
              value={v.value}
              onChange={(e) => updateEnvVar(i, { value: e.target.value })}
              placeholder="value"
              spellCheck={false}
            />
            <Select value={v.type} onChange={(e) => updateEnvVar(i, { type: e.target.value })}>
              <option value="PLAINTEXT">Plaintext</option>
              <option value="PARAMETER_STORE">Parameter store</option>
              <option value="SECRETS_MANAGER">Secrets Manager</option>
            </Select>
            <IconButton
              className="danger"
              title="Remove variable"
              onClick={() =>
                patchEnvironment({
                  environmentVariables: form.environment.environmentVariables.filter((_, index) => index !== i),
                })
              }
            >
              <Trash2 size={14} />
            </IconButton>
          </div>
        ))}
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            patchEnvironment({ environmentVariables: [...form.environment.environmentVariables, newEnvVar()] })
          }
        >
          <Plus size={13} /> Add environment variable
        </Button>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">Artifacts</h2>
        <p className="card-subtitle">Where build output is uploaded at the end of a successful build.</p>
        <div className="form-grid">
          <Field label="Artifacts type">
            <Select
              value={form.artifacts.type}
              onChange={(e) => patchArtifacts({ type: e.target.value })}
            >
              {ARTIFACTS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t === 'NO_ARTIFACTS' ? 'No artifacts' : 'Amazon S3'}
                </option>
              ))}
            </Select>
          </Field>
          {form.artifacts.type === 'S3' && (
            <>
              <Field label="Bucket name">
                <TextInput
                  value={form.artifacts.location}
                  onChange={(e) => patchArtifacts({ location: e.target.value })}
                  placeholder="my-artifacts-bucket"
                  spellCheck={false}
                />
              </Field>
              <Field label="Artifact name">
                <TextInput
                  value={form.artifacts.name}
                  onChange={(e) => patchArtifacts({ name: e.target.value })}
                  placeholder="build-output"
                  spellCheck={false}
                />
              </Field>
              <Field label="Path" hint="Prefix inside the bucket, e.g. builds/latest.">
                <TextInput
                  value={form.artifacts.path}
                  onChange={(e) => patchArtifacts({ path: e.target.value })}
                  placeholder="builds/"
                  spellCheck={false}
                />
              </Field>
              <Field label="Packaging">
                <Select
                  value={form.artifacts.packaging}
                  onChange={(e) => patchArtifacts({ packaging: e.target.value })}
                >
                  <option value="">None (individual objects)</option>
                  <option value="NONE">None</option>
                  <option value="ZIP">ZIP</option>
                </Select>
              </Field>
            </>
          )}
          {form.artifacts.type === 'S3' && (
            <div className="span-2" style={{ display: 'flex', gap: 28, flexWrap: 'wrap', paddingBottom: 8 }}>
              <Toggle
                checked={form.artifacts.overrideArtifactName}
                onChange={(v) => patchArtifacts({ overrideArtifactName: v })}
                label="Use the buildspec artifact name"
              />
              <Toggle
                checked={form.artifacts.encryptionDisabled}
                onChange={(v) => patchArtifacts({ encryptionDisabled: v })}
                label="Disable artifact encryption"
              />
            </div>
          )}
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 className="card-title">Tags</h2>
        {tagRows.length === 0 && <p className="muted" style={{ fontSize: 12.5 }}>No tags.</p>}
        {tagRows.map((row, i) => (
          <div className="env-var-row" key={i}>
            <TextInput
              value={row.key}
              onChange={(e) =>
                setTagRows((prev) => prev.map((r, index) => (index === i ? { ...r, key: e.target.value } : r)))
              }
              placeholder="Key"
              spellCheck={false}
            />
            <TextInput
              value={row.value}
              onChange={(e) =>
                setTagRows((prev) => prev.map((r, index) => (index === i ? { ...r, value: e.target.value } : r)))
              }
              placeholder="Value"
            />
            <span />
            <IconButton
              className="danger"
              title="Remove tag"
              onClick={() => setTagRows((prev) => prev.filter((_, index) => index !== i))}
            >
              <Trash2 size={14} />
            </IconButton>
          </div>
        ))}
        <Button variant="ghost" size="sm" onClick={() => setTagRows((prev) => [...prev, { key: '', value: '' }])}>
          <Plus size={13} /> Add tag
        </Button>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" onClick={submit} loading={saving}>
          {mode === 'create' ? 'Create project' : 'Save changes'}
        </Button>
      </div>
    </>
  );
}
