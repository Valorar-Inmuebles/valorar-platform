"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FormField, Label } from "@repo/ui/form-field";
import { Input } from "@repo/ui/input";

export type GeoAutocompleteOption = {
  value: string;
  label: string;
  description?: string;
};

type GeoAutocompleteProps = {
  label: string;
  placeholder?: string;
  value: string;
  displayValue: string;
  disabled?: boolean;
  required?: boolean;
  emptyMessage?: string;
  errorMessage?: string;
  onQuery: (query: string) => Promise<GeoAutocompleteOption[]>;
  onChange: (option: GeoAutocompleteOption | null) => void;
};

export function GeoAutocomplete({
  label,
  placeholder = "Buscar…",
  value,
  displayValue,
  disabled = false,
  required = false,
  emptyMessage = "Sin resultados",
  errorMessage = "No pudimos cargar los resultados. Intentá nuevamente.",
  onQuery,
  onChange,
}: GeoAutocompleteProps) {
  const listId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(displayValue);
  const [options, setOptions] = useState<GeoAutocompleteOption[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) setQuery(displayValue);
  }, [displayValue, value, open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (!open || query.trim().length < 1) {
      setOptions([]);
      setError(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(false);
      try {
        const nextOptions = await onQuery(query.trim());
        if (!cancelled) {
          setOptions(nextOptions);
          setActiveIndex(0);
        }
      } catch {
        if (!cancelled) {
          setOptions([]);
          setError(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, onQuery, query]);

  return (
    <FormField>
      <Label required={required}>{label}</Label>
      <div ref={containerRef} className="relative">
        <Input
          value={query}
          placeholder={placeholder}
          disabled={disabled}
          aria-autocomplete="list"
          role="combobox"
          aria-controls={listId}
          aria-expanded={open}
          aria-activedescendant={
            open && options[activeIndex]
              ? `${listId}-${activeIndex}`
              : undefined
          }
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpen(false);
              return;
            }
            if (event.key === "ArrowDown" && open && options.length) {
              event.preventDefault();
              setActiveIndex((index) => (index + 1) % options.length);
            }
            if (event.key === "ArrowUp" && open && options.length) {
              event.preventDefault();
              setActiveIndex(
                (index) => (index + options.length - 1) % options.length,
              );
            }
            if (event.key === "Enter" && open && options[activeIndex]) {
              event.preventDefault();
              const selected = options[activeIndex];
              onChange(selected);
              setQuery(selected.label);
              setOpen(false);
            }
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            if (value && event.target.value !== displayValue) {
              onChange(null);
            }
          }}
        />

        {open && query.trim().length >= 1 ? (
          <ul
            id={listId}
            role="listbox"
            className="admin-v2-options absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-lg"
          >
            {loading ? (
              <li className="px-3 py-2 text-sm text-zinc-400">Buscando…</li>
            ) : error ? (
              <li className="px-3 py-2 text-sm text-red-600">{errorMessage}</li>
            ) : options.length === 0 ? (
              <li className="px-3 py-2 text-sm text-zinc-400">
                {emptyMessage}
              </li>
            ) : (
              options.map((option, index) => (
                <li
                  key={option.value}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    className={
                      option.value === value
                        ? "flex w-full flex-col items-start bg-indigo-50 px-3 py-2 text-left text-sm text-indigo-700 hover:bg-indigo-50"
                        : "flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-zinc-50"
                    }
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      onChange(option);
                      setQuery(option.label);
                      setOpen(false);
                    }}
                  >
                    <span className="font-medium text-zinc-900">
                      {option.label}
                    </span>
                    {option.description ? (
                      <span className="text-xs text-zinc-500">
                        {option.description}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))
            )}
          </ul>
        ) : null}
      </div>
    </FormField>
  );
}
