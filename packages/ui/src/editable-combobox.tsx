"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ErrorMessage, FormField, Label, type FieldState } from "./form-field";
import { useFloatingPanel } from "./hooks/use-floating-panel";
import { SelectChevron } from "./select";
import { Tooltip } from "./tooltip";

export type EditableComboboxOption = { value: string; label: string };

type Props = {
  label: string;
  placeholder: string;
  value: EditableComboboxOption | null;
  onChange: (option: EditableComboboxOption | null) => void;
  loadOptions: (query: string, signal: AbortSignal) => Promise<EditableComboboxOption[]>;
  required?: boolean;
  disabled?: boolean;
  loading?: boolean;
  state?: FieldState;
  errorMessage?: string;
  id?: string;
  emptyMessage?: string;
  formatLabel?: (label: string) => string;
  preserveOrder?: boolean;
};

const sortOptions = (options: EditableComboboxOption[]) =>
  [...options].sort((a, b) =>
    a.label.localeCompare(b.label, "es-AR", { sensitivity: "base" }),
  );

export function EditableCombobox({
  label,
  placeholder,
  value,
  onChange,
  loadOptions,
  required = false,
  disabled = false,
  loading: externalLoading = false,
  state = "default",
  errorMessage,
  id: idProp,
  emptyMessage = "Sin resultados",
  formatLabel = (label) => label,
  preserveOrder = false,
}: Props) {
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const listId = `${id}-options`;
  const triggerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cache = useRef(new Map<string, EditableComboboxOption[]>());
  const loadOptionsRef = useRef(loadOptions);
  useLayoutEffect(() => { loadOptionsRef.current = loadOptions; });
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [options, setOptions] = useState<EditableComboboxOption[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const query = draft?.trim() ?? "";
  const busy = externalLoading || loading;

  const close = () => {
    setOpen(false);
    setDraft(null);
    setLoading(false);
  };
  const { panelRef, panelStyle } = useFloatingPanel({
    open,
    onClose: close,
    triggerRef,
    placement: "auto",
  });

  useEffect(() => {
    if (!open || disabled) return;
    const cached = cache.current.get(query);
    if (cached) {
      setOptions(cached);
      setActiveIndex(0);
      setLoading(false);
      setError(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    void loadOptionsRef.current(query, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        const sorted = preserveOrder ? result : sortOptions(result);
        cache.current.set(query, sorted);
        setOptions(sorted);
        setActiveIndex(0);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setOptions([]);
          setError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open, query, disabled, preserveOrder]);

  const select = (option: EditableComboboxOption) => {
    onChange(option);
    close();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) setOpen(true);
      else if (!busy && options.length)
        setActiveIndex((current) =>
          (current + (event.key === "ArrowDown" ? 1 : -1) + options.length) %
          options.length,
        );
    } else if (event.key === "Enter" && open && !busy && options[activeIndex]) {
      event.preventDefault();
      select(options[activeIndex]);
    }
  };

  return (
    <FormField id={id} state={state} data-field-error={state === "error" ? id : undefined} className="scroll-mt-28">
      <Label required={required}>{label}</Label>
      <div ref={triggerRef} className="relative">
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && !busy && options[activeIndex] ? `${listId}-${activeIndex}` : undefined}
          aria-busy={busy || undefined}
          aria-invalid={state === "error" || undefined}
          aria-describedby={state === "error" && errorMessage ? `${id}-error` : undefined}
          aria-required={required || undefined}
          autoComplete="new-password"
          name={`geo-combobox-${id.replace(/[^a-z0-9]/gi, "")}`}
          disabled={disabled}
          value={draft ?? (value ? formatLabel(value.label) : "")}
          placeholder={placeholder}
          onFocus={(event) => {
            if (!cache.current.has("")) setLoading(true);
            setOpen(true);
            if (value) event.currentTarget.select();
          }}
          onClick={() => {
            if (!cache.current.has("")) setLoading(true);
            setOpen(true);
          }}
          onChange={(event) => {
            setDraft(event.target.value);
            setOptions([]);
            setActiveIndex(0);
            setLoading(!cache.current.has(event.target.value.trim()));
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          className={`h-8 w-full rounded-lg border bg-white pl-3 pr-16 text-sm text-zinc-900 outline-none transition-all placeholder:text-zinc-400 disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:text-zinc-400 ${state === "error" ? "border-red-300 focus:border-red-400 focus:ring-2 focus:ring-red-500/10" : "border-zinc-200 focus:border-indigo-300 focus:ring-2 focus:ring-indigo-500/10"}`}
        />
        {value && !disabled && !externalLoading && (
          <Tooltip content={`Limpiar ${label.toLowerCase()}`}><button
            type="button"
            aria-label={`Limpiar ${label.toLowerCase()}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onChange(null);
              setDraft(null);
              close();
              inputRef.current?.focus();
            }}
            className="absolute inset-y-0 right-8 px-1 text-zinc-400 hover:text-zinc-900 focus-visible:outline-indigo-500"
          >
            ×
          </button></Tooltip>
        )}
        <Tooltip content={`${open ? "Cerrar" : "Abrir"} opciones de ${label.toLowerCase()}`}><button
          type="button"
          aria-label={`${open ? "Cerrar" : "Abrir"} opciones de ${label.toLowerCase()}`}
          aria-expanded={open}
          disabled={disabled || externalLoading}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (open) close();
            else {
              setOpen(true);
              inputRef.current?.focus();
            }
          }}
          className="absolute inset-y-0 right-0 flex w-8 items-center justify-center disabled:cursor-not-allowed"
        >
          {busy ? (
            <span role="status" aria-label="Cargando opciones" className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-indigo-600" />
          ) : <SelectChevron open={open} />}
        </button></Tooltip>
      </div>
      {open && panelStyle && createPortal(
        <div
          id={listId}
          ref={panelRef}
          role="listbox"
          aria-label={`Opciones de ${label.toLowerCase()}`}
          style={panelStyle}
          className="z-50 overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-xl"
        >
          {busy ? (
            <p className="px-3 py-2 text-sm text-zinc-500" role="status">Cargando opciones…</p>
          ) : error ? (
            <p className="px-3 py-2 text-sm text-red-600" role="alert">No pudimos cargar las opciones.</p>
          ) : options.length === 0 ? (
            <p className="px-3 py-2 text-sm text-zinc-500">{emptyMessage}</p>
          ) : options.map((option, index) => (
            <div
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={option.value === value?.value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => select(option)}
              className={`mx-1 flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm ${index === activeIndex ? "bg-zinc-50" : "hover:bg-zinc-50"} ${option.value === value?.value ? "font-semibold text-indigo-700" : "text-zinc-900"}`}
            >
              <span>{formatLabel(option.label)}</span>
              {option.value === value?.value && <span aria-hidden="true" className="text-indigo-600">✓</span>}
            </div>
          ))}
        </div>, document.body,
      )}
      {state === "error" && errorMessage && <ErrorMessage>{errorMessage}</ErrorMessage>}
    </FormField>
  );
}
