import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import {
  codePipelineApi,
  parsePipelineDeclaration,
  pipelineDeclarationJson,
  type PipelineDefinition,
} from '../../lib/codePipelineApi';
import { errorMessage, useToast } from '../../lib/context';
import { Button, Textarea } from '../../components/ui';

interface Props {
  definition: PipelineDefinition;
  onSaved: () => void;
}

export function PipelineDefinitionTab({ definition, onSaved }: Props) {
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setText(pipelineDeclarationJson(definition));
    setError('');
  }, [definition]);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('The definition is not valid JSON.');
      }
      const next = parsePipelineDeclaration(parsed, definition.name);
      await codePipelineApi.updatePipeline({ ...next, name: definition.name });
      toast('success', 'Pipeline updated', definition.name);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card card-pad">
      <div className="card-title-row">
        <div>
          <h2 className="card-title">Pipeline definition</h2>
          <p className="card-subtitle">
            Edit the JSON the way CodePipeline stores it: the service role, artifact store and the
            ordered stages with their actions. The pipeline name cannot be changed here.
          </p>
        </div>
        <Button variant="primary" onClick={() => void handleSave()} loading={saving}>
          <Save size={14} /> Save definition
        </Button>
      </div>

      {error && <div className="inline-error">{error}</div>}

      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={26}
        spellCheck={false}
        style={{ fontFamily: 'var(--mono)', fontSize: 12.5, lineHeight: 1.6 }}
      />
    </div>
  );
}
