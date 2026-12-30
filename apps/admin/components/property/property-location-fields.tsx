"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ErrorMessage } from "@repo/ui/form-field";
import { EditableCombobox } from "@repo/ui/editable-combobox";
import type { GeoNeighborhood, GeoProvince } from "@repo/shared-types";
import { selectCabaNeighborhood, selectLocationLevel } from "@/lib/geo/location-selection";
import { SHOW_OPTIONAL_MICROZONES } from "@/lib/geo/location-selector-config";
import { formatGeoLabel } from "@/lib/geo/format-label";
import type { FieldErrors } from "@/lib/ui/field-validation";
import type { PropertyFormValues } from "@/lib/api/types/property";
import {
  getProvinces,
  getV2Countries,
  getV2CabaNeighborhoods,
  getV2Departments,
  getV2Localities,
  getV2Locality,
  getV2Neighborhoods,
  getV2SubNeighborhoods,
  getV2SubNeighborhood,
  type V2Country,
  type V2Department,
  type V2Locality,
} from "@/lib/api/geo-client";

export type PropertyLocationValue = {
  countryId?: string;
  provinceId: string;
  provinceName: string;
  departmentId?: string;
  departmentName?: string;
  localityId: string;
  localityName: string;
  neighborhoodId: string;
  neighborhoodName: string;
  subNeighborhoodId?: string;
  subNeighborhoodName?: string;
};

type Props = {
  value: PropertyLocationValue;
  disabled?: boolean;
  historical?: boolean;
  onChange: (value: PropertyLocationValue) => void;
  errors?: FieldErrors<keyof PropertyFormValues>;
};

const order = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, "es-AR", { sensitivity: "base" });
const matches = (name: string, query: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .includes(
      query
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase(),
    );

export function PropertyLocationFields({
  value,
  disabled = false,
  historical = false,
  onChange,
  errors: fieldErrors = {},
}: Props) {
  const [countries, setCountries] = useState<V2Country[]>([]);
  const [provinces, setProvinces] = useState<GeoProvince[]>([]);
  const [departments, setDepartments] = useState<V2Department[]>([]);
  const [departmentsFor, setDepartmentsFor] = useState("");
  const departmentsCache = useRef(new Map<string, V2Department[]>());
  const [localityBatch, setLocalityBatch] = useState<{ departmentId: string; items: V2Locality[] } | null>(null);
  const localityCache = useRef(new Map<string, V2Locality[]>());
  const [neighborhoodsFor, setNeighborhoodsFor] = useState("");
  const neighborhoodsCache = useRef(new Map<string, GeoNeighborhood[]>());
  const [cabaLocalities, setCabaLocalities] = useState<{
    provinceId: string;
    items: V2Locality[];
  } | null>(null);
  const [neighborhoodsAvailable, setNeighborhoodsAvailable] = useState(false);
  const [subNeighborhoodsAvailable, setSubNeighborhoodsAvailable] = useState(false);
  const [subNeighborhoodsFor, setSubNeighborhoodsFor] = useState("");
  const [savedSubName, setSavedSubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [legacy, setLegacy] = useState(historical);
  const isCaba = provinces.some((p) => p.id === value.provinceId && p.isoCode === "AR-C");
  const cabaItems = cabaLocalities?.provinceId === value.provinceId ? cabaLocalities.items : null;
  const localities = localityBatch && localityBatch.departmentId === value.departmentId ? localityBatch.items : null;

  useEffect(() => {
    let active = true;
    Promise.all([getV2Countries(), getProvinces()])
      .then(([c, p]) => {
        if (!active) return;
        setCountries(c.sort(order));
        setProvinces(p.sort(order));
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError("No pudimos cargar el catálogo geográfico.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // An existing V1 FK is displayed as history; only an explicit action switches it to V2.
  useEffect(() => {
    if (!historical || !value.localityId || value.departmentId) return;
    let active = true;
    getV2Locality(value.localityId)
      .then((locality) => {
        if (!active) return;
        setLegacy(false);
        onChange({
          ...value,
          departmentId: locality.departmentId,
          localityName: locality.name,
        });
      })
      .catch(() => {
        if (active) setLegacy(true);
      });
    return () => {
      active = false;
    };
    // Only run when opening a different record, not after the user begins selecting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historical, value.localityId, value.departmentId]);

  useEffect(() => {
    if (!provinces.length || !value.provinceId || legacy || isCaba) return;
    let active = true;
    setError("");
    const cached = departmentsCache.current.get(value.provinceId);
    if (cached) {
      setDepartments(cached);
      setDepartmentsFor(value.provinceId);
      return;
    }
    getV2Departments(value.provinceId)
      .then((items) => {
        if (active) {
          const sorted = items.sort(order);
          departmentsCache.current.set(value.provinceId, sorted);
          setDepartments(sorted);
          setDepartmentsFor(value.provinceId);
        }
      })
      .catch(() => {
        if (active) setError("No pudimos cargar los departamentos.");
      });
    return () => {
      active = false;
    };
  }, [value.provinceId, legacy, isCaba, provinces.length]);

  useEffect(() => {
    if (!isCaba || legacy) return;
    let active = true;
    setError("");
    if (cabaLocalities?.provinceId === value.provinceId) return;
    getV2CabaNeighborhoods(value.provinceId)
      .then((items) => {
        if (active) setCabaLocalities({ provinceId: value.provinceId, items });
      })
      .catch(() => {
        if (active) setError("No pudimos cargar los barrios de Capital Federal.");
      });
    return () => { active = false; };
    // The cached result is keyed by province, not by the currently selected locality.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.provinceId, isCaba, legacy]);

  useEffect(() => {
    const only = countries.length === 1 ? countries[0] : undefined;
    if (legacy || value.countryId || !only) return;
    onChange({ ...value, countryId: only.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countries, legacy, value.countryId]);

  useEffect(() => {
    if (departmentsFor !== value.provinceId) return;
    const available = departments.filter((d) => d.provinceId === value.provinceId);
    const only = available.length === 1 ? available[0] : undefined;
    if (legacy || isCaba || value.departmentId || !only) return;
    onChange(selectLocationLevel(value, "department", only.id, only.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [departments, departmentsFor, legacy, isCaba, value.departmentId, value.provinceId]);

  useEffect(() => {
    if (!provinces.length || !value.departmentId || legacy || isCaba) return;
    let active = true;
    const cached = localityCache.current.get(value.departmentId);
    if (cached) {
      setLocalityBatch({ departmentId: value.departmentId, items: cached });
      return;
    }
    getV2Localities(value.departmentId, "", 200)
      .then((items) => {
        if (!active) return;
        localityCache.current.set(value.departmentId!, items);
        setLocalityBatch({ departmentId: value.departmentId!, items });
      })
      .catch(() => {
        if (active) setError("No pudimos cargar las localidades.");
      });
    return () => {
      active = false;
    };
  }, [value.departmentId, legacy, isCaba, provinces.length]);

  useEffect(() => {
    if (legacy || isCaba || !value.departmentId || value.localityId || !localities || localities.length !== 1) return;
    const only = localities[0];
    if (only) onChange(selectLocationLevel(value, "locality", only.id, only.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.departmentId, value.localityId, localities, legacy, isCaba]);

  useEffect(() => {
    setNeighborhoodsAvailable(false);
    if (!value.localityId || !provinces.length || legacy || (isCaba && !SHOW_OPTIONAL_MICROZONES)) return;
    let active = true;
    const cached = neighborhoodsCache.current.get(value.localityId);
    if (cached) {
      setNeighborhoodsAvailable(cached.length > 0);
      setNeighborhoodsFor(value.localityId);
      return;
    }
    getV2Neighborhoods(value.localityId, "", 200)
      .then((items) => {
        if (!active) return;
        neighborhoodsCache.current.set(value.localityId, items);
        setNeighborhoodsAvailable(items.length > 0);
        setNeighborhoodsFor(value.localityId);
        const only = items.length === 1 ? items[0] : undefined;
        if (only && !value.neighborhoodId)
          onChange({
            ...value,
            neighborhoodId: only.id,
            neighborhoodName: only.name,
          });
      })
      .catch(() => {
        if (active) setError("No pudimos cargar los barrios.");
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.localityId, legacy, isCaba, provinces.length]);

  useEffect(() => {
    if (!SHOW_OPTIONAL_MICROZONES) return;
    setSubNeighborhoodsAvailable(false);
    setSubNeighborhoodsFor("");
    setSavedSubName(value.subNeighborhoodName ?? "");
    if (!value.neighborhoodId || legacy) return;
    let active = true;
    getV2SubNeighborhoods(value.neighborhoodId).then((items) => {
      if (!active) return;
      setSubNeighborhoodsFor(value.neighborhoodId);
      setSubNeighborhoodsAvailable(items.length > 0);
      if (value.subNeighborhoodId) setSavedSubName(items.find((item) => item.id === value.subNeighborhoodId)?.name ?? "");
    }).catch(() => { if (active) setError("No pudimos cargar los subbarrios."); });
    return () => { active = false; };
  }, [value.neighborhoodId, value.subNeighborhoodId, value.subNeighborhoodName, legacy]);

  useEffect(() => {
    if (!SHOW_OPTIONAL_MICROZONES || !value.subNeighborhoodId || savedSubName || legacy) return;
    let active = true;
    getV2SubNeighborhood(value.subNeighborhoodId).then((item) => { if (active && item.neighborhoodId === value.neighborhoodId) setSavedSubName(item.name); }).catch(() => {});
    return () => { active = false; };
  }, [value.subNeighborhoodId, value.neighborhoodId, savedSubName, legacy]);

  const country = countries.find((item) => item.id === value.countryId);
  const countryOptions = useMemo(
    () => countries.map((c) => ({ value: c.id, label: c.name })),
    [countries],
  );
  const searchCountries = useCallback(async () => countryOptions, [countryOptions]);
  const kind =
    departments.find((d) => d.id === value.departmentId)?.kind ??
    departments.find((d) => d.provinceId === value.provinceId)?.kind ??
    (provinces.some((p) => p.id === value.provinceId && p.isoCode === "AR-B") ? "PARTIDO" : undefined);
  const departmentLabel =
    kind === "COMMUNE"
      ? "Comuna"
      : kind === "PARTIDO"
        ? "Partido"
        : "Departamento";
  const departmentOptions = useMemo(
    () => departments.filter((d) => d.provinceId === value.provinceId).map((d) => ({ value: d.id, label: d.name })),
    [departments, value.provinceId],
  );
  const searchDepartments = useCallback(
    async (query: string) =>
      departmentOptions.filter((d) => matches(d.label, query)),
    [departmentOptions],
  );
  const searchProvinces = useCallback(
    async (query: string) =>
      (country?.iso2 === "AR" ? provinces : [])
        .filter((p) => matches(p.name, query))
        .map((p) => ({ value: p.id, label: p.name })),
    [country?.iso2, provinces],
  );
  const searchLocalities = useCallback(
    async (query: string, signal: AbortSignal) =>
      isCaba
        ? (cabaItems ?? []).filter((r) => matches(r.name, query)).map((r) => ({
            value: r.id,
            label: r.name,
          }))
        : value.departmentId && localities && !query
        ? localities.map((r) => ({ value: r.id, label: r.name }))
        : value.departmentId
        ? (await getV2Localities(value.departmentId, query, 200, signal)).map((r) => ({
            value: r.id,
            label: r.name,
          }))
        : [],
    [value.departmentId, isCaba, cabaItems, localities],
  );
  const searchNeighborhoods = useCallback(
    async (query: string, signal: AbortSignal) =>
      value.localityId && !query && neighborhoodsCache.current.has(value.localityId)
        ? (neighborhoodsCache.current.get(value.localityId) ?? []).map((r) => ({ value: r.id, label: r.name }))
        : value.localityId
        ? (await getV2Neighborhoods(value.localityId, query, 200, signal)).map((r) => ({
            value: r.id,
            label: r.name,
          }))
        : [],
    [value.localityId],
  );
  const searchSubNeighborhoods = useCallback(
    async (query: string, signal: AbortSignal) => value.neighborhoodId
      ? (await getV2SubNeighborhoods(value.neighborhoodId, query, 50, signal)).map((r) => ({ value: r.id, label: r.name }))
      : [], [value.neighborhoodId],
  );

  if (legacy)
    return (
      <div className="col-span-full rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm">
        <p className="font-medium">Ubicación histórica</p>
        <p>
          {[value.provinceName, value.localityName, value.neighborhoodName]
            .filter(Boolean)
            .join(" · ") || "Sin ubicación catalogada"}
        </p>
        <button
          type="button"
          className="mt-2 text-emerald-700 underline"
          disabled={disabled}
          onClick={() => {
            setLegacy(false);
            onChange({
              countryId: "",
              provinceId: "",
              provinceName: "",
              departmentId: "",
              departmentName: "",
              localityId: "",
              localityName: "",
              neighborhoodId: "",
              neighborhoodName: "",
            });
          }}
        >
          Actualizar ubicación con el catálogo V2
        </button>
      </div>
    );

  return (
    <>
      <EditableCombobox
        id="field-countryId" state={fieldErrors.countryId ? "error" : "default"} errorMessage={fieldErrors.countryId}
        label="País"
        formatLabel={formatGeoLabel}
        required
        value={country ? { value: country.id, label: country.name } : null}
        placeholder="Seleccionar país"
        disabled={disabled || loading}
        loading={loading}
        loadOptions={searchCountries}
        onChange={(option) =>
          onChange(selectLocationLevel(value, "country", option?.value ?? ""))
        }
      />
      <EditableCombobox
        id="field-provinceId" state={fieldErrors.provinceId ? "error" : "default"} errorMessage={fieldErrors.provinceId}
        key={`province-${value.countryId}`}
        label="Provincia"
        formatLabel={formatGeoLabel}
        required
        value={value.provinceId ? { value: value.provinceId, label: value.provinceName } : null}
        placeholder="Seleccionar provincia"
        disabled={disabled || loading || !value.countryId}
        loading={loading}
        loadOptions={searchProvinces}
        onChange={(option) =>
          onChange(
            selectLocationLevel(
              value,
              "province",
              option?.value ?? "",
              option?.label,
            ),
          )
        }
      />
      {!isCaba && <EditableCombobox
        id="field-departmentId" state={fieldErrors.departmentId ? "error" : "default"} errorMessage={fieldErrors.departmentId}
        key={`department-${value.provinceId}`}
        label={departmentLabel}
        formatLabel={formatGeoLabel}
        required
        value={value.departmentId ? { value: value.departmentId, label: value.departmentName ?? "" } : null}
        placeholder={`Seleccionar ${departmentLabel.toLowerCase()}`}
        disabled={disabled || !value.provinceId || departmentsFor !== value.provinceId}
        loading={Boolean(value.provinceId) && departmentsFor !== value.provinceId}
        loadOptions={searchDepartments}
        onChange={(option) =>
          onChange(
            selectLocationLevel(
              value,
              "department",
              option?.value ?? "",
              option?.label,
            ),
          )
        }
      />}
      <EditableCombobox
        id="field-localityId" state={fieldErrors.localityId || (isCaba && fieldErrors.departmentId) ? "error" : "default"}
        errorMessage={fieldErrors.localityId ?? (isCaba ? fieldErrors.departmentId : undefined)}
        key={`locality-${isCaba ? value.provinceId : value.departmentId}`}
        label={isCaba ? "Barrio" : "Localidad"}
        formatLabel={formatGeoLabel}
        required
        value={value.localityId ? { value: value.localityId, label: value.localityName } : null}
        placeholder={isCaba ? "Seleccionar barrio" : "Seleccionar localidad"}
        disabled={disabled || (isCaba ? !cabaItems : !localities)}
        loading={isCaba ? Boolean(value.provinceId) && !cabaItems : Boolean(value.departmentId) && !localities}
        loadOptions={searchLocalities}
          onChange={(option) => {
            if (isCaba) {
              const selected = cabaItems?.find((item) => item.id === option?.value) ?? null;
              if (option && !selected) return;
              if (selected?.id === value.localityId) return;
              onChange(selectCabaNeighborhood(value, selected));
          } else {
            onChange(selectLocationLevel(value, "locality", option?.value ?? "", option?.label));
          }
        }}
      />
      {(SHOW_OPTIONAL_MICROZONES || !isCaba) && neighborhoodsFor === value.localityId && (neighborhoodsAvailable || Boolean(value.neighborhoodId)) && (
        <EditableCombobox
          key={`neighborhood-${value.localityId}`}
          label={isCaba ? "Subbarrio / zona" : "Barrio / Zona"}
          formatLabel={formatGeoLabel}
          value={value.neighborhoodId ? { value: value.neighborhoodId, label: value.neighborhoodName } : null}
          placeholder="Seleccionar subbarrio o zona"
          disabled={disabled || !value.localityId}
          loadOptions={searchNeighborhoods}
          onChange={(option) =>
            onChange(
              selectLocationLevel(
                value,
                "neighborhood",
                option?.value ?? "",
                option?.label,
              ),
            )
          }
        />
      )}
      {SHOW_OPTIONAL_MICROZONES && subNeighborhoodsFor === value.neighborhoodId && (subNeighborhoodsAvailable || Boolean(value.subNeighborhoodId)) && (
        <EditableCombobox key={`subneighborhood-${value.neighborhoodId}`} label={isCaba ? "Sector / microzona" : "Subbarrio / zona"}
          placeholder="Seleccionar subbarrio o zona" formatLabel={formatGeoLabel}
          value={value.subNeighborhoodId ? { value: value.subNeighborhoodId, label: value.subNeighborhoodName || savedSubName || value.subNeighborhoodId } : null}
          disabled={disabled || !value.neighborhoodId} loadOptions={searchSubNeighborhoods}
          onChange={(option) => onChange(selectLocationLevel(value, "subneighborhood", option?.value ?? "", option?.label))} />
      )}
      <p className="col-span-full text-xs text-zinc-500">
        Fuentes de ubicación: <a className="underline" href="https://unidades-territoriales.obraspublicas.gob.ar/localities" target="_blank" rel="noreferrer">UTA</a>
        {" · "}<a className="underline" href="https://www.argentina.gob.ar/georef/condiciones-de-uso-y-licencia" target="_blank" rel="noreferrer">Servicio Georef (CC BY 4.0)</a>
        {isCaba && <>{" · "}<a className="underline" href="https://buenosaires.gob.ar/inicio/terminos-y-condiciones" target="_blank" rel="noreferrer">Gobierno de la Ciudad de Buenos Aires (CC BY 2.5 Argentina)</a></>}.
      </p>
      {error && <ErrorMessage>{error} Intentá nuevamente.</ErrorMessage>}
    </>
  );
}
