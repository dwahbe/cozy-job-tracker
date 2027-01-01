'use client';

import { useState } from 'react';

interface FieldProps {
  label: string;
  value: string;
  onSave: (value: string) => Promise<boolean>;
}

/**
 * What's been typed but not saved yet. Saves on blur; if that fails the text stays put so it can
 * be tried again rather than retyped.
 */
function useDraft(value: string, onSave: FieldProps['onSave']) {
  const [draft, setDraft] = useState<string | null>(null);
  const save = async (next: string) => {
    if (next === value) return setDraft(null);
    setDraft(next);
    if (await onSave(next)) setDraft((current) => (current === next ? null : current));
  };
  return { current: draft ?? value, draft, setDraft, save };
}

interface TextFieldProps extends FieldProps {
  maxLength: number;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
  autoFocus?: boolean;
  className?: string;
}

export function TextField({
  label,
  value,
  onSave,
  required,
  multiline,
  className = '',
  ...rest
}: TextFieldProps) {
  const { current, draft, setDraft, save } = useDraft(value, onSave);
  const props = {
    ...rest,
    value: current,
    className: 'job-input',
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft(event.target.value),
    onBlur: () => {
      if (draft === null) return;
      // A job always has a title and a company: clearing one puts the old value back.
      if (required && !draft.trim()) setDraft(null);
      else save(draft);
    },
  };

  return (
    <label className={`job-field ${className}`}>
      {label}
      {multiline ? (
        <textarea rows={1} {...props} />
      ) : (
        <input
          type="text"
          {...props}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
      )}
    </label>
  );
}

interface DraftInputProps extends FieldProps {
  maxLength: number;
  className?: string;
}

/** A bare text box that saves when you leave it, for table cells and cards. */
export function DraftInput({ label, value, onSave, ...rest }: DraftInputProps) {
  const { current, draft, setDraft, save } = useDraft(value, onSave);
  return (
    <input
      {...rest}
      type="text"
      aria-label={label}
      placeholder="..."
      value={current}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (draft !== null) save(draft);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}
