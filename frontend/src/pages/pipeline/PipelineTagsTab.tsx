import { useState } from 'react';
import { Plus, Tag, Trash2 } from 'lucide-react';
import { codePipelineApi, type PipelineTag } from '../../lib/codePipelineApi';
import { errorMessage, useToast } from '../../lib/context';
import { useReload } from '../../lib/useReload';
import { Button, EmptyState, ErrorState, IconButton, SkeletonRows, TextInput } from '../../components/ui';

interface Props {
  arn: string;
  onChanged: () => void;
}

export function PipelineTagsTab({ arn, onChanged }: Props) {
  const { toast } = useToast();
  const [tags, setTags] = useState<PipelineTag[]>([]);
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);

  const { loading, error, load } = useReload(async () => {
    const res = await codePipelineApi.listTags(arn);
    setTags(res.tags);
  }, [arn]);

  const addTag = async () => {
    if (!key.trim()) return;
    setSaving(true);
    try {
      await codePipelineApi.tagResource(arn, { [key.trim()]: value });
      toast('success', 'Tag added', key.trim());
      setKey('');
      setValue('');
      await load();
      onChanged();
    } catch (err) {
      toast('error', 'Could not add tag', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const removeTag = async (tagKey: string) => {
    setSaving(true);
    try {
      await codePipelineApi.untagResource(arn, [tagKey]);
      toast('success', 'Tag removed', tagKey);
      await load();
      onChanged();
    } catch (err) {
      toast('error', 'Could not remove tag', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!arn) {
    return (
      <div className="card card-pad">
        <p className="muted" style={{ margin: 0 }}>
          The pipeline ARN is not available yet, so tags cannot be loaded.
        </p>
      </div>
    );
  }

  return (
    <div className="card card-pad">
      <div className="card-title-row">
        <div>
          <h2 className="card-title">Tags</h2>
          <p className="card-subtitle">
            Tags are key-value pairs used for cost allocation, ownership and automation.
          </p>
        </div>
      </div>

      <div className="tag-form">
        <TextInput
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="Key"
          spellCheck={false}
        />
        <TextInput
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Value (optional)"
        />
        <Button variant="secondary" onClick={() => void addTag()} loading={saving} disabled={!key.trim()}>
          <Plus size={14} /> Add tag
        </Button>
      </div>

      {loading && <SkeletonRows rows={3} />}
      {!loading && error && <ErrorState message={error} onRetry={() => void load()} />}

      {!loading && !error && tags.length === 0 && (
        <EmptyState icon={<Tag size={26} />} title="No tags" description="Add a tag to label this pipeline." />
      )}

      {!loading && !error && tags.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th>Key</th>
              <th>Value</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {tags.map((t) => (
              <tr key={t.key}>
                <td className="mono">{t.key}</td>
                <td>{t.value || <span className="muted">—</span>}</td>
                <td>
                  <div className="row-actions">
                    <IconButton
                      className="danger"
                      title="Remove tag"
                      onClick={() => void removeTag(t.key)}
                      disabled={saving}
                    >
                      <Trash2 size={14} />
                    </IconButton>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
