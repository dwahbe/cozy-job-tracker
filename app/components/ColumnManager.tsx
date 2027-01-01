'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { COLUMN_TYPE_OPTIONS, isReservedColumnName } from '@/lib/custom-column-utils';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  horizontalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Column } from '@/lib/markdown';
import { DropdownOptionsEditor, type OptionEntry } from './DropdownOptionsEditor';
import { OptionSelect } from './OptionSelect';

interface ColumnManagerProps {
  columns: Column[];
  form: FieldForm;
  onAdded?: () => void;
}

type EditingColumn = {
  originalName: string;
  name: string;
  type: Column['type'];
  options: OptionEntry[];
};

const NO_OPTIONS: OptionEntry[] = [{ value: '' }];

/**
 * The form for adding or editing a field, as far as it's been filled in. It belongs to whatever
 * shows the ColumnManager, so closing the popover doesn't throw away what's been typed.
 */
export function useFieldForm() {
  const [isAdding, setIsAdding] = useState(false);
  const [editing, setEditing] = useState<EditingColumn | null>(null);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<Column['type']>('text');
  const [newOptions, setNewOptions] = useState(NO_OPTIONS);

  return {
    isAdding,
    setIsAdding,
    editing,
    setEditing,
    newName,
    setNewName,
    newType,
    setNewType,
    newOptions,
    setNewOptions,
    /** Whether a new field has been started. */
    hasDraft: newName.trim() !== '' || newOptions.some((option) => option.value.trim() !== ''),
    clearNew: () => {
      setIsAdding(false);
      setNewName('');
      setNewType('text');
      setNewOptions(NO_OPTIONS);
    },
  };
}

type FieldForm = ReturnType<typeof useFieldForm>;

// Sortable column chip component
function SortableColumnChip({
  column,
  onEdit,
  onDelete,
  isDeleting,
}: {
  column: Column;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: column.name,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="chip group flex items-center gap-2 pr-1">
      {/* Drag handle */}
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab active:cursor-grabbing p-0.5 -ml-1 hover:bg-accent-soft rounded touch-none"
        title="Drag to reorder"
      >
        <svg
          className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-muted-3"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" />
        </svg>
      </button>
      <span className="font-medium">{column.name}</span>
      <span className="opacity-70">({column.type})</span>
      <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
        <button
          onClick={onEdit}
          className="p-1 rounded hover:bg-accent-soft active:bg-accent-soft"
          title="Edit field"
        >
          <svg
            className="w-3.5 h-3.5 sm:w-3 sm:h-3"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
            />
          </svg>
        </button>
        <button
          onClick={onDelete}
          disabled={isDeleting}
          className="p-1 rounded hover:bg-danger-soft active:bg-danger-soft text-danger disabled:opacity-50"
          title="Delete field"
        >
          <svg
            className="w-3.5 h-3.5 sm:w-3 sm:h-3"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}

/**
 * Add, edit and rearrange custom fields ("columns" in the code and stored data). Shown in a
 * popover, so it brings no box of its own.
 */
export function ColumnManager({ columns, form, onAdded }: ColumnManagerProps) {
  const router = useRouter();
  const { isAdding, setIsAdding, editing, setEditing } = form;
  const { newName, setNewName, newType, setNewType, newOptions, setNewOptions } = form;
  const [deleting, setDeleting] = useState<string | null>(null);
  const [localColumns, setLocalColumns] = useState(columns);

  // Sync local state when columns prop changes
  useEffect(() => {
    setLocalColumns(columns);
  }, [columns]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Drag and drop sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Handle drag end - reorder custom columns
  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = localColumns.findIndex((col) => col.name === active.id);
      const newIndex = localColumns.findIndex((col) => col.name === over.id);

      const newColumns = arrayMove(localColumns, oldIndex, newIndex);
      setLocalColumns(newColumns);

      // Save new order to server
      try {
        const response = await fetch('/api/manage-column', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            columnOrder: newColumns.map((c) => c.name),
          }),
        });

        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          setError(data.error || 'Failed to reorder fields');
          setLocalColumns(columns);
          return;
        }

        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to reorder fields');
        setLocalColumns(columns); // Revert on error
      }
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const column: {
        name: string;
        type: string;
        options?: string[];
        optionColors?: Record<string, string>;
      } = {
        name: newName.trim(),
        type: newType,
      };

      if (isReservedColumnName(column.name, 'board')) {
        setError(`"${column.name}" is a built-in field name — pick another`);
        setLoading(false);
        return;
      }

      if (newType === 'dropdown') {
        const opts = newOptions.map((o) => o.value.trim()).filter(Boolean);
        if (opts.length === 0) {
          setError('Dropdown fields need at least one option');
          setLoading(false);
          return;
        }
        column.options = opts;
        const colors: Record<string, string> = {};
        for (const o of newOptions) {
          if (o.value.trim() && o.color) {
            colors[o.value.trim()] = o.color;
          }
        }
        if (Object.keys(colors).length > 0) {
          column.optionColors = colors;
        }
      }

      const response = await fetch('/api/add-column', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ column }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error || 'Failed to add field');
        return;
      }

      form.clearNew();
      onAdded?.();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add field');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;

    setLoading(true);
    setError(null);

    try {
      const column: {
        name: string;
        type: string;
        options?: string[];
        optionColors?: Record<string, string>;
      } = {
        name: editing.name.trim(),
        type: editing.type,
      };

      if (editing.type === 'dropdown') {
        const opts = editing.options.map((o) => o.value.trim()).filter(Boolean);
        if (opts.length === 0) {
          setError('Dropdown fields need at least one option');
          setLoading(false);
          return;
        }
        column.options = opts;
        const colors: Record<string, string> = {};
        for (const o of editing.options) {
          if (o.value.trim() && o.color) {
            colors[o.value.trim()] = o.color;
          }
        }
        if (Object.keys(colors).length > 0) {
          column.optionColors = colors;
        }
      }

      const response = await fetch('/api/manage-column', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldName: editing.originalName, column }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error || 'Failed to update field');
        return;
      }

      setEditing(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update field');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (columnName: string) => {
    if (!confirm(`Delete field "${columnName}"? This will remove it from all jobs.`)) {
      return;
    }

    setDeleting(columnName);
    setError(null);

    try {
      const response = await fetch(`/api/manage-column?name=${encodeURIComponent(columnName)}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error || 'Failed to delete field');
        return;
      }

      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete field');
    } finally {
      setDeleting(null);
    }
  };

  const startEdit = (col: Column) => {
    setEditing({
      originalName: col.name,
      name: col.name,
      type: col.type,
      options: col.options?.map((v) => ({ value: v, color: col.optionColors?.[v] })) || [
        { value: '' },
      ],
    });
    setIsAdding(false);
    setError(null);
  };

  return (
    <div>
      {/* Error message */}
      {error && <div className="callout callout-error mb-3">{error}</div>}

      {/* Edit form */}
      {editing && (
        <div className="mb-4">
          <h3 className="text-base font-semibold mb-3">Edit field</h3>
          <form onSubmit={handleEdit} className="space-y-3">
            <div>
              <label className="block text-sm font-medium mb-1">Field name</label>
              <input
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                required
                className="input"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Type</label>
              <OptionSelect
                label="Type"
                value={editing.type}
                options={COLUMN_TYPE_OPTIONS}
                onChange={(type) => setEditing({ ...editing, type })}
                className="select w-full"
              />
            </div>

            {editing.type === 'dropdown' && (
              <DropdownOptionsEditor
                options={editing.options}
                onChange={(opts) => setEditing({ ...editing, options: opts })}
              />
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={loading || !editing.name.trim()}
                className="btn btn-primary"
              >
                {loading ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setError(null);
                }}
                className="btn btn-ghost"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add form */}
      {isAdding ? (
        <div className={localColumns.length > 0 ? 'mb-4' : undefined}>
          <h3 className="text-base font-semibold mb-3">Add custom field</h3>
          <form onSubmit={handleAdd} className="space-y-3">
            <div>
              <label className="block text-sm font-medium mb-1">Field name</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Salary, Referral"
                required
                className="input"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Type</label>
              <OptionSelect
                label="Type"
                value={newType}
                options={COLUMN_TYPE_OPTIONS}
                onChange={setNewType}
                className="select w-full"
              />
            </div>

            {newType === 'dropdown' && (
              <DropdownOptionsEditor options={newOptions} onChange={setNewOptions} />
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={loading || !newName.trim()}
                className="btn btn-primary"
              >
                {loading ? 'Adding...' : 'Add field'}
              </button>
              <button
                type="button"
                onClick={() => {
                  form.clearNew();
                  setError(null);
                }}
                className="btn btn-ghost"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      ) : (
        !editing && (
          <button onClick={() => setIsAdding(true)} className="btn btn-soft text-sm mb-3">
            + Add custom field
          </button>
        )
      )}

      {/* Column list with drag and drop */}
      {localColumns.length > 0 && (
        <DndContext
          id="column-manager-dnd"
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={localColumns.map((c) => c.name)}
            strategy={horizontalListSortingStrategy}
          >
            <div className="flex flex-wrap gap-2">
              {localColumns.map((col) => (
                <SortableColumnChip
                  key={col.name}
                  column={col}
                  onEdit={() => startEdit(col)}
                  onDelete={() => handleDelete(col.name)}
                  isDeleting={deleting === col.name}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}
