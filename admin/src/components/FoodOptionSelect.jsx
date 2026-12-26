import { Plus, Save, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

const CREATE_VALUE = '__trimplate_create_option__';

export default function FoodOptionSelect({
  id, label, noun, options, value, required = false, editor,
  disabled, busy, canCreate, onChange, onOpen, onDraftChange, onCreate, onCancel,
  help,
}) {
  const input = useRef(null);
  const isCreating = Boolean(editor);
  useEffect(() => {
    if (isCreating) input.current?.focus();
  }, [isCreating]);
  const groups = [...new Set(options.map(option => option.group))];
  return (
    <div className="food-option-field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={editor ? CREATE_VALUE : value}
        required={required}
        disabled={disabled || busy}
        onChange={event => event.target.value === CREATE_VALUE ? onOpen() : onChange(event.target.value)}
      >
        <option value="">{required ? 'Select category' : 'Select menu type (optional)'}</option>
        {groups.map(group => (
          <optgroup key={group} label={group}>
            {options.filter(option => option.group === group).map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </optgroup>
        ))}
        <option value={CREATE_VALUE} disabled={!canCreate}>+ Create new {noun}</option>
      </select>
      {editor && (
        <div className="food-option-create">
          <label htmlFor={id+'-new'}><Plus size={14} aria-hidden="true" /> New {noun} name</label>
          <input
            ref={input}
            id={id+'-new'}
            value={editor.name}
            placeholder={noun === 'category' ? 'e.g. High Protein Breakfast' : 'e.g. Healthy Meals'}
            maxLength={noun === 'category' ? 255 : 150}
            disabled={busy}
            onChange={event => onDraftChange(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault();
                if (!busy && canCreate && editor.name.trim()) onCreate();
              }
              if (event.key === 'Escape' && !busy) {
                event.preventDefault();
                event.stopPropagation();
                onCancel();
              }
            }}
          />
          {help && <p className="food-option-help">{help}</p>}
          {editor.error && <p className="food-option-error" role="alert">{editor.error}</p>}
          <div className="food-option-actions">
            <button type="button" className="outline-btn" disabled={busy} onClick={onCancel}>
              <X size={14} aria-hidden="true" /> Cancel
            </button>
            <button type="button" className="primary-btn" disabled={busy || !canCreate || !editor.name.trim()} onClick={onCreate}>
              <Save size={14} aria-hidden="true" /> {busy ? 'Creating…' : 'Create'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
