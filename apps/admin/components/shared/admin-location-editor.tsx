"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@repo/ui/button";
import { ErrorMessage, FormField, Label } from "@repo/ui/form-field";
import { Input } from "@repo/ui/input";
import { Select } from "@repo/ui/select";
import {
  confirmCoordinates,
  coordinatesEqual,
  positionToCoordinates,
  readMapPosition,
  type CoordinateValues,
} from "@/lib/property/location-map";
import { PropertyLocationMap } from "@/components/property/property-location-map";
import { searchPropertyLocationAction } from "@/lib/api/property-location-search-actions";
import type {
  PropertyLocationCandidate,
  PropertyLocationSearchPayload,
} from "@/lib/api/types/property-location-search";
import { validateLocationSearch, type LocationSearchField } from "@/lib/property/location-search-validation";
import type { FieldErrors } from "@/lib/ui/field-validation";

type Props = CoordinateValues & {
  disabled?: boolean;
  propertyId?: string;
  subject?: "propiedad" | "emprendimiento";
  address?: PropertyLocationSearchPayload;
  onConfirm: (values: CoordinateValues) => void;
  onSearchFieldError?: (field: LocationSearchField, message: string | null) => void;
  coordinateErrors?: FieldErrors<"latitude" | "longitude">;
};

const GRANULARITY: Record<PropertyLocationCandidate["granularity"], string> = {
  ADDRESS: "Dirección",
  STREET: "Calle aproximada",
  NEIGHBORHOOD: "Barrio aproximado",
  LOCALITY: "Localidad aproximada",
};

function candidateId(candidate: PropertyLocationCandidate): string {
  return JSON.stringify([
    candidate.latitude,
    candidate.longitude,
    candidate.label,
    candidate.granularity,
  ]);
}

export function AdminLocationEditor({
  latitude,
  longitude,
  disabled,
  propertyId,
  subject = "propiedad",
  address,
  onConfirm,
  onSearchFieldError,
  coordinateErrors = {},
}: Props) {
  const id = useId();
  const [draft, setDraft] = useState({ latitude, longitude });
  const [error, setError] = useState(false);
  const [message, setMessage] = useState("");
  const [searchState, setSearchState] = useState<
    "idle" | "loading" | "empty" | "results" | "error"
  >("idle");
  const [searchError, setSearchError] = useState("");
  const [candidates, setCandidates] = useState<PropertyLocationCandidate[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const searchSerial = useRef(0);
  const loadingRef = useRef(false);
  const addressSignature = JSON.stringify(address);
  const currentSignature = useRef(addressSignature);
  // Updating during render invalidates an in-flight response even before effects run.
  if (currentSignature.current !== addressSignature) {
    currentSignature.current = addressSignature;
    searchSerial.current++;
  }
  useEffect(() => {
    if (selected !== null) setDraft({ latitude, longitude });
    loadingRef.current = false;
    setCandidates([]);
    setSelected(null);
    setSearchState("idle");
    setSearchError("");
    // Address invalidates suggestions, but manual drafts remain independent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressSignature]);
  useEffect(() => {
    setDraft({ latitude, longitude });
  }, [latitude, longitude]);
  const changed = !coordinatesEqual(draft, { latitude, longitude });
  const position = readMapPosition(draft);
  const selectedCandidate = candidates.find(
    (candidate) => candidateId(candidate) === selected,
  );
  const candidateOptions = Array.from(
    new Map(
      candidates.slice(0, 5).map((candidate) => {
        const value = candidateId(candidate);
        return [value, { value, label: candidate.label }] as const;
      }),
    ).values(),
  );

  const search = async () => {
    if (disabled || loadingRef.current || !address) return;
    const invalid = validateLocationSearch(address);
    if (invalid) {
      onSearchFieldError?.(invalid.field, invalid.message);
      if (!onSearchFieldError) { setSearchState("error"); setSearchError(invalid.message); }
      return;
    }
    const signature = currentSignature.current;
    const serial = ++searchSerial.current;
    loadingRef.current = true;
    setSearchState("loading");
    setSearchError("");
    setCandidates([]);
    setSelected(null);
    try {
      const result = subject === "emprendimiento"
        ? await searchPropertyLocationAction(address, undefined, "development")
        : await searchPropertyLocationAction(address, propertyId);
      if (
        serial !== searchSerial.current ||
        signature !== currentSignature.current
      )
        return;
      if (!result.ok) {
        if (result.field && onSearchFieldError) onSearchFieldError(result.field, result.error);
        else {
          setSearchState("error");
          setSearchError(result.retryAfterSeconds
            ? `${result.error} Esperá ${result.retryAfterSeconds} segundos.`
            : result.error);
        }
      } else {
        setCandidates(result.result.candidates);
        setSearchState(result.result.candidates.length ? "results" : "empty");
        const first = result.result.candidates[0];
        if (first) {
          setSelected(candidateId(first));
          setDraft(positionToCoordinates([first.latitude, first.longitude]));
          setError(false);
          setMessage("Primer resultado en borrador. Podés elegir otro, ajustar el mapa o confirmar la ubicación.");
        }
      }
    } catch {
      if (
        serial === searchSerial.current &&
        signature === currentSignature.current
      ) {
        setSearchState("error");
        setSearchError("No se pudo buscar la ubicación. Intentá de nuevo.");
      }
    } finally {
      if (serial === searchSerial.current) loadingRef.current = false;
    }
  };

  return (
    <section
      className="min-w-0 space-y-3 md:col-span-2"
      aria-labelledby={`${id}-title`}
    >
      <h3 id={`${id}-title`} className="text-sm font-semibold">
        Ubicación en el mapa
      </h3>
      <p id={`${id}-help`} className="text-xs text-muted">
        Seleccioná un punto en el mapa, arrastrá el marcador o ingresá las
        coordenadas. Confirmar aplica el punto al formulario; sólo Guardar
        cambios o Crear {subject} lo persiste. La dirección postal no se
        modifica.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={disabled || searchState === "loading" || !address}
          onClick={() => void search()}
        >
          {searchState === "loading"
            ? "Buscando ubicación…"
            : "Buscar ubicación"}
        </Button>
        <span className="text-xs text-muted">
          La búsqueda usa la dirección ingresada y no modifica el punto
          confirmado.
        </span>
      </div>
      {searchState === "loading" && (
        <p role="status" className="text-sm text-muted">
          Buscando direcciones…
        </p>
      )}
      {searchState === "empty" && (
        <p role="status" className="text-sm text-muted">
          No encontramos una ubicación para esta dirección. Revisá los datos o
          seleccioná el punto manualmente.
        </p>
      )}
      {searchState === "error" && (
        <p role="alert" className="text-sm text-red-600">
          {searchError}
        </p>
      )}
      {searchState === "results" && (
        <div className="min-w-0 space-y-2" aria-label="Ubicaciones sugeridas">
          <FormField>
            <Label>Ubicación sugerida</Label>
            <Select
              options={candidateOptions}
              value={selected ?? undefined}
               placeholder="Elegí una ubicación sugerida"
              disabled={disabled}
              wrapLabels
              onChange={(value) => {
                const candidate = candidates.find(
                  (item) => candidateId(item) === value,
                );
                if (!candidate) return;
                setSelected(value);
                setDraft(
                  positionToCoordinates([
                    candidate.latitude,
                    candidate.longitude,
                  ]),
                );
                setError(false);
                setMessage(
                  "Punto sugerido en borrador. Ajustalo o confirmá la ubicación.",
                );
              }}
            />
          </FormField>
          {selectedCandidate && (
            <p className="text-xs text-muted">
              Precisión: {GRANULARITY[selectedCandidate.granularity]}
              {selectedCandidate.warnings.length
                ? ` · ${selectedCandidate.warnings.join(" ")}`
                : ""}
            </p>
          )}
          <p className="text-xs text-muted">
            Resultados de{" "}
            <a
              className="underline"
              href="https://www.geoapify.com/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Geoapify
            </a>{" "}
            y colaboradores de OpenStreetMap.
          </p>
        </div>
      )}
      <PropertyLocationMap
        position={position}
        disabled={disabled}
        onSelect={(point) => {
          setDraft(positionToCoordinates(point));
          setError(false);
          setMessage("");
          setSelected(null);
        }}
      />
      {!position && (
        <p className="text-sm text-muted">
          Sin coordenadas completas: seleccioná un punto o ingresá latitud y
          longitud. La vista inicial muestra Argentina como referencia.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {(["latitude", "longitude"] as const).map((field) => (
          <FormField key={field} id={`field-${field}`} state={error || coordinateErrors[field] ? "error" : "default"}
            data-field-error={error || coordinateErrors[field] ? field : undefined} className="scroll-mt-28">
            <Label>{field === "latitude" ? "Latitud" : "Longitud"}</Label>
            <Input
              type="text"
              inputMode="decimal"
              value={draft[field]}
              disabled={disabled}
              aria-describedby={`${id}-help${error ? ` ${id}-error` : coordinateErrors[field] ? ` field-${field}-error` : ""}`}
              onChange={(event) => {
                setDraft((current) => ({
                  ...current,
                  [field]: event.target.value,
                }));
                setError(false);
                setMessage("");
                setSelected(null);
              }}
            />
            {!error && coordinateErrors[field] && <ErrorMessage>{coordinateErrors[field]}</ErrorMessage>}
          </FormField>
        ))}
      </div>
      {error && (
        <ErrorMessage id={`${id}-error`}>
          Ingresá ambas coordenadas válidas: latitud entre -90 y 90, longitud
          entre -180 y 180. Para quitar la ubicación, vaciá ambos campos y
          confirmá.
        </ErrorMessage>
      )}
      <p role="status" aria-live="polite" className="text-xs text-muted">
        {changed
          ? "Ubicación en borrador, pendiente de confirmar. Si guardás ahora, este borrador no se aplica."
          : message ||
            (position
              ? "Ubicación actual del formulario."
              : `El ${subject} no tiene ubicación en el mapa.`)}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={disabled || (!changed && !error)}
          onClick={() => {
            setDraft({ latitude, longitude });
            setError(false);
            setMessage("Ajuste descartado.");
            setSelected(null);
          }}
        >
          Cancelar ajuste
        </Button>
        <Button
          type="button"
          disabled={disabled || !changed}
          onClick={() => {
            const next = confirmCoordinates(draft);
            if (!next) {
              setError(true);
              return;
            }
            setDraft(next);
            setError(false);
            onConfirm(next);
            setMessage("Ubicación confirmada en el formulario.");
          }}
        >
          Confirmar ubicación
        </Button>
      </div>
    </section>
  );
}
