"use client";
import { AdminCheckbox } from "@/components/shared/admin-checkbox";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@repo/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@repo/ui/card";
import {
  ErrorMessage,
  FormField,
  HelperText,
  Label,
} from "@repo/ui/form-field";
import { Input } from "@repo/ui/input";
import { CopyInput } from "@repo/ui/copy-input";
import { Tabs } from "@repo/ui/tabs";
import { Textarea } from "@repo/ui/textarea";
import { AdminQuantityInput } from "@/components/shared/admin-quantity-input";
import { AdminInternalCodeField } from "@/components/shared/admin-internal-code-field";
import { AdminLocationEditor } from "@/components/shared/admin-location-editor";
import { AdminValidatedField } from "@/components/shared/admin-validated-field";
import { focusInvalidField, useFieldValidation } from "@/lib/ui/field-validation";
import type { LocationSearchField } from "@/lib/property/location-search-validation";
import { DevelopmentCommercialFields } from "@/components/development/development-commercial-fields";
import { PropertyCatalogPicker } from "@/components/property/property-catalog-picker";
import { PropertyInfoState } from "@/components/property/property-info-state";
import { featureAssignmentPayload } from "@/lib/property/catalog-selection";
import { replaceDevelopmentFeatureAssignmentsAction } from "@/lib/api/development-feature-actions";
import type { AdminPropertyFeature, AdminPropertyFeatureAssignment } from "@/lib/api/types/property-feature";
import type { CatalogItem } from "@/lib/api/real-estate-catalog-types";
import { DevelopmentPublicationSaveRegistration } from "@/components/development/development-publication-control";
import { Select } from "@repo/ui/select";
import { useToast } from "@repo/ui/toast";
import {
  PropertyLocationFields,
  type PropertyLocationValue,
} from "@/components/property/property-location-fields";
import {
  createDevelopmentAction,
  updateDevelopmentAction,
} from "@/lib/api/development-actions";
import type { AdminDevelopment } from "@/lib/api/types/development";
import type { DevelopmentFormValues } from "@/lib/api/types/development";
import type { DevelopmentCommercializationFormValues } from "@/lib/api/types/development";
import { DEVELOPMENT_STATUS_OPTIONS } from "@/lib/development/format/development-status-labels";
import {
  developmentToFormValues,
  emptyDevelopmentFormValues,
  formValuesToCreatePayload,
  formValuesToUpdatePayload,
  slugifyTitle,
  validateDevelopmentFormValues,
  validateDevelopmentGeoFields,
  commercializationFormValuesToUpdatePayload,
  developmentToCommercializationFormValues,
  validateDevelopmentCommercializationFormValues,
} from "@/lib/development/form";

type DevelopmentFormProps = {
  mode: "create" | "edit";
  development?: AdminDevelopment;
  catalog: AdminPropertyFeature[];
  assignments?: AdminPropertyFeatureAssignment[];
  groups: CatalogItem[];
  features: CatalogItem[];
  sets: CatalogItem[];
};

export function DevelopmentForm({ mode, development, catalog, assignments = [], groups, features, sets }: DevelopmentFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [values, setValues] = useState<DevelopmentFormValues>(() =>
    development
      ? developmentToFormValues(development)
      : emptyDevelopmentFormValues(),
  );
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<keyof DevelopmentFormValues | null>(null);
  const [geoApiError, setGeoApiError] = useState<{ field: "countryId" | "provinceId" | "departmentId" | "localityId" | "neighborhoodId" | "subNeighborhoodId"; message: string } | null>(null);
  const [searchFieldErrors, setSearchFieldErrors] = useState<Partial<Record<LocationSearchField, string>>>({});
  const [commercial, setCommercial] = useState<DevelopmentCommercializationFormValues>(() => development
    ? developmentToCommercializationFormValues(development)
    : { priceFrom: "", currency: "", hasFinancing: "no", financingDescription: "" });
  const [savedCommercial, setSavedCommercial] = useState(commercial);
  const [savedValues, setSavedValues] = useState(values);
  const [selectedFeatureIds, setSelectedFeatureIds] = useState(() => new Set(assignments.map(item => item.featureId)));
  const [savedFeatureIds, setSavedFeatureIds] = useState(() => new Set(assignments.map(item => item.featureId)));
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [uncertainCreate, setUncertainCreate] = useState(false);
  const saving = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [savePhase, setSavePhase] = useState<"idle" | "saving" | "navigating">("idle");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [isPending, startTransition] = useTransition();
  const locked = isPending || savePhase !== "idle";
  const preserveLegacy = mode === "edit" && !values.departmentId &&
    values.localityId === savedValues.localityId && values.provinceId === savedValues.provinceId;
  const geoValidation = useFieldValidation(() => validateDevelopmentGeoFields(values, preserveLegacy));
  const geoErrors = { ...geoValidation.errors, ...searchFieldErrors, ...(geoApiError ? { [geoApiError.field]: geoApiError.message } : {}) };

  const reportSaveError = (result: { error: string; field?: "countryId" | "provinceId" | "departmentId" | "localityId" | "neighborhoodId" | "subNeighborhoodId" }) => {
    if (result.field) {
      setGeoApiError({ field: result.field, message: result.error });
      requestAnimationFrame(() => {
        const control = formRef.current?.querySelector<HTMLElement>(`#field-${result.field} [aria-invalid='true']`);
        if (control) focusInvalidField(control);
      });
    } else { setError(result.error); toast.error(result.error); }
  };

  const updateField = <K extends keyof DevelopmentFormValues>(
    key: K,
    value: DevelopmentFormValues[K],
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
    if (invalidField === key) setInvalidField(null);
    if (key === "street" || key === "streetNumber" || key === "postalCode")
      setSearchFieldErrors(current => ({ ...current, [key]: undefined }));
  };

  const handleTitleChange = (title: string) => {
    setValues((current) => ({
      ...current,
      title,
      slug: slugTouched ? current.slug : slugifyTitle(title),
    }));
  };

  const updateLocation = (location: PropertyLocationValue) => {
    setGeoApiError(null);
    setSearchFieldErrors({});
    setValues((current) => ({
      ...current,
      provinceId: location.provinceId,
      countryId: location.countryId ?? "",
      departmentId: location.departmentId ?? "",
      departmentName: location.departmentName ?? "",
      provinceName: location.provinceName,
      province: location.provinceName,
      localityId: location.localityId,
      localityName: location.localityName,
      city: location.localityName,
      neighborhoodId: location.neighborhoodId,
      subNeighborhoodId: location.subNeighborhoodId ?? "",
      neighborhoodName: location.neighborhoodName,
      neighborhood: location.neighborhoodName,
    }));
  };

  const save = (nextStep: "stay" | "tipologias" | "imagenes" | "publish"): Promise<string | null> => {
    if (saving.current || uncertainCreate) return Promise.resolve(null);
    setError(null);
    setGeoApiError(null);

    const validationError = validateDevelopmentFormValues(
      values,
      preserveLegacy,
      mode === "edit" ? savedValues.internalCode : "",
    );
    const geoValid = geoValidation.check(formRef.current);
    const errorMessage = validationError && !geoValid && ["Seleccioná un país.", "Seleccioná una provincia.", "Seleccioná un partido, departamento o comuna.", "Seleccioná una localidad."].includes(validationError)
      ? null : validationError ?? validateDevelopmentCommercializationFormValues(commercial);
    if (errorMessage) {
      setError(errorMessage);
      const field = errorMessage.includes("título") ? "title" : errorMessage.includes("slug") ? "slug"
        : errorMessage.includes("descripción corta") ? "shortDescription"
        : errorMessage.includes("descripción") ? "description"
        : errorMessage.includes("código interno") ? "internalCode"
        : errorMessage.includes("latitud") ? "latitude"
        : errorMessage.includes("longitud") ? "longitude"
        : errorMessage.includes("cocheras") ? "parkingSpacesCount" : null;
      setInvalidField(field);
      requestAnimationFrame(() => {
        const first = field ? formRef.current?.querySelector<HTMLElement>(`[data-development-field="${field}"] input, [data-development-field="${field}"] textarea`)
          : formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']") ?? formRef.current?.querySelector<HTMLElement>("input, textarea");
        first?.scrollIntoView({ block: "center", behavior: "smooth" });
        first?.focus({ preventScroll: true });
      });
      return Promise.resolve(null);
    }
    if (!geoValid) return Promise.resolve(null);

    saving.current = true;
    setSavePhase("saving");
    return new Promise(resolve => startTransition(async () => {
      let navigating = false;
      let completedId: string | null = null;
      try {
        let id = development?.id ?? createdId;
        const wasNew = !id;
        if (!id) {
          const result = await createDevelopmentAction(formValuesToCreatePayload(values));
          if (!result.ok || !result.id) {
            const message = result.ok ? "No se recibió el identificador. Comprobá el listado antes de reintentar." : result.error;
            setUncertainCreate(true);
            setError(`${message} Comprobá el listado antes de reintentar para evitar duplicados.`);
            return;
          }
          id = result.id;
          setCreatedId(id);
          setSavedValues(values);
          toast.success("Borrador del emprendimiento creado. No está publicado.");
        }
        // The newly created record already contains its general fields.
        const updates = wasNew ? {} : formValuesToUpdatePayload(values, savedValues);
        const commercialPatch = JSON.stringify(commercial) !== JSON.stringify(savedCommercial)
          ? commercializationFormValuesToUpdatePayload(commercial) : {};
        if (Object.keys(updates).length || Object.keys(commercialPatch).length) {
          const result = await updateDevelopmentAction(id, { ...updates, ...commercialPatch });
          if (!result.ok) { reportSaveError(result); return; }
          setSavedValues(values);
          setSavedCommercial(commercial);
        }
        const featuresDirty = selectedFeatureIds.size !== savedFeatureIds.size ||
          [...selectedFeatureIds].some(featureId => !savedFeatureIds.has(featureId));
        if (featuresDirty) {
          const result = await replaceDevelopmentFeatureAssignmentsAction(id, {
            features: featureAssignmentPayload(selectedFeatureIds, assignments),
          });
          if (!result.ok) {
            const message = `Se guardaron los datos generales, pero faltan características: ${result.error}. Reintentá sin crear otro emprendimiento.`;
            setError(message); toast.error(message); return;
          }
          setSavedFeatureIds(new Set(selectedFeatureIds));
        }
        completedId = id;
        if (nextStep !== "stay" || mode === "create") {
          const suffix = nextStep === "tipologias" ? "/tipologias" : nextStep === "imagenes" ? "/imagenes" : "";
          const query = nextStep === "publish" ? "?publication=review" : "";
          const destination = `/emprendimientos/${id}${suffix}${query}`;
          setSavePhase("navigating"); navigating = true;
          router.push(destination);
          const timeout = setTimeout(() => {
            if (formRef.current && document.contains(formRef.current) && `${window.location.pathname}${window.location.search}` !== destination) {
              setSavePhase("idle");
              setError("No se pudo abrir la siguiente sección. Los cambios guardados se conservan; reintentá la navegación.");
            }
          }, 15000);
          if (typeof timeout === "object" && "unref" in timeout) timeout.unref();
        } else { toast.success("Emprendimiento actualizado correctamente."); router.refresh(); }
      } catch {
        setError("No se pudo completar el guardado. Comprobá el listado antes de reintentar.");
      } finally {
        saving.current = false;
        if (!navigating) setSavePhase("idle");
        resolve(completedId);
      }
    }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (event.target !== event.currentTarget) return;
    const publicationIntent = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("data-publication-intent") === "review";
    void save(publicationIntent ? "publish" : "stay");
  };

  return (
    <form id="development-form" ref={formRef} onSubmit={handleSubmit} className="space-y-6" noValidate>
      {mode === "edit" && <DevelopmentPublicationSaveRegistration onSave={() => save("stay")} />}
      <Tabs id="development-form-tabs" ariaLabel="Secciones del emprendimiento" value="general"
        items={[{ value: "general", label: "Datos generales" }, { value: "tipologias", label: "Unidades" }, { value: "imagenes", label: "Imágenes" }]}
        onChange={value => { if (value !== "general") void save(value as "tipologias" | "imagenes"); }} />
      <Card>
        <CardHeader>
          <CardTitle>Identificación</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <FormField className="md:col-span-2" data-development-field="title" state={invalidField === "title" ? "error" : undefined}>
            <Label required>Título</Label>
            <Input
              value={values.title}
              aria-invalid={invalidField === "title"}
              onChange={(event) => handleTitleChange(event.target.value)}
              placeholder="Torre Palermo"
              disabled={isPending}
            />
          </FormField>

          <FormField data-development-field="slug" state={invalidField === "slug" ? "error" : undefined}>
            <Label required>Slug</Label>
            <CopyInput
              copyLabel="Copiar slug"
              value={values.slug}
              aria-invalid={invalidField === "slug"}
              onChange={(event) => {
                setSlugTouched(true);
                updateField("slug", event.target.value);
              }}
              placeholder="torre-palermo"
              disabled={isPending}
            />
            <HelperText>
              URL pública: /emprendimientos/{values.slug || "..."}
            </HelperText>
          </FormField>

          <AdminInternalCodeField value={values.internalCode} original={mode === "edit" ? savedValues.internalCode : ""}
            onChange={value => updateField("internalCode", value)} disabled={locked} />

          <FormField data-development-field="shortDescription" state={invalidField === "shortDescription" ? "error" : undefined}>
            <Label>Estado de la obra</Label>
            <Select
              value={values.status || undefined}
              onChange={(value) =>
                updateField(
                  "status",
                  (value ?? "") as DevelopmentFormValues["status"],
                )
              }
              placeholder="Sin definir"
              disabled={isPending}
              options={[
                { value: "", label: "Sin definir" },
                ...DEVELOPMENT_STATUS_OPTIONS,
              ]}
            />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Descripción</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormField>
            <Label required>Descripción corta</Label>
            <Input
              value={values.shortDescription}
              aria-invalid={invalidField === "shortDescription"}
              onChange={(event) =>
                updateField("shortDescription", event.target.value)
              }
              disabled={isPending}
              placeholder="Resumen comercial del emprendimiento"
            />
          </FormField>

          <FormField data-development-field="description" state={invalidField === "description" ? "error" : undefined}>
            <Label required>Descripción</Label>
            <Textarea
              value={values.description}
              aria-invalid={invalidField === "description"}
              onChange={(event) =>
                updateField("description", event.target.value)
              }
              disabled={isPending}
              rows={5}
              placeholder="Descripción completa del emprendimiento"
            />
          </FormField>

          <FormField>
            <Label>¿Tiene cocheras?</Label>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="radio"
                  name="hasParkingSpaces"
                  checked={values.hasParkingSpaces === "yes"}
                  onChange={() => updateField("hasParkingSpaces", "yes")}
                  disabled={locked}
                  className="size-4 accent-primary"
                />
                Sí
              </label>
              <label className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="radio"
                  name="hasParkingSpaces"
                  checked={values.hasParkingSpaces === "no"}
                  onChange={() => {
                    updateField("hasParkingSpaces", "no");
                    updateField("parkingSpacesCount", "");
                  }}
                  disabled={locked}
                  className="size-4 accent-primary"
                />
                No
              </label>
            </div>
          </FormField>

          {values.hasParkingSpaces === "yes" ? (
            <div data-development-field="parkingSpacesCount"><AdminQuantityInput label="Cantidad de cocheras" value={values.parkingSpacesCount}
              onChange={value => updateField("parkingSpacesCount", value)} min={1} max={2147483647} disabled={locked} />
            </div>
          ) : null}
        </CardContent>
      </Card>

      <section id="comercializacion" className="scroll-mt-28 space-y-6">
        <DevelopmentCommercialFields values={commercial} disabled={locked}
          onChange={(key, value) => setCommercial(current => ({ ...current, [key]: value }))} />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Ubicación</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <AdminValidatedField name="street" error={searchFieldErrors.street}>
            <Label>Calle</Label>
            <Input
              value={values.street}
              onChange={(event) => updateField("street", event.target.value)}
              disabled={isPending}
            />
          </AdminValidatedField>

          <AdminValidatedField name="streetNumber" error={searchFieldErrors.streetNumber}>
            <Label>Número</Label>
            <Input
              value={values.streetNumber}
              onChange={(event) =>
                updateField("streetNumber", event.target.value)
              }
              disabled={isPending}
            />
          </AdminValidatedField>

          <PropertyLocationFields
            errors={geoErrors}
            value={{
              countryId: values.countryId,
              provinceId: values.provinceId,
              provinceName: values.provinceName,
              departmentId: values.departmentId,
              departmentName: values.departmentName,
              localityId: values.localityId,
              localityName: values.localityName,
              neighborhoodId: values.neighborhoodId,
              subNeighborhoodId: values.subNeighborhoodId,
              neighborhoodName: values.neighborhoodName,
            }}
            disabled={isPending}
            historical={mode === "edit"}
            onChange={updateLocation}
          />

          <AdminValidatedField name="postalCode" error={searchFieldErrors.postalCode}>
            <Label>Código postal</Label>
            <Input
              value={values.postalCode}
              onChange={(event) =>
                updateField("postalCode", event.target.value)
              }
              disabled={isPending}
            />
          </AdminValidatedField>

          <AdminLocationEditor subject="emprendimiento"
            onSearchFieldError={(field, message) => {
              setSearchFieldErrors(current => ({ ...current, [field]: message ?? undefined }));
              if (message) requestAnimationFrame(() => {
                const control = formRef.current?.querySelector<HTMLElement>(`#field-${field} [aria-invalid='true']`);
                if (control) focusInvalidField(control);
              });
            }}
            coordinateErrors={{ latitude: invalidField === "latitude" ? error ?? undefined : undefined, longitude: invalidField === "longitude" ? error ?? undefined : undefined }}
            address={{ street: values.street, streetNumber: values.streetNumber, provinceId: values.provinceId,
              localityId: values.localityId, neighborhoodId: values.neighborhoodId, province: values.provinceName || values.province,
              city: values.localityName || values.city, neighborhood: values.neighborhoodName || values.neighborhood,
              postalCode: values.postalCode, country: "AR" }}
            latitude={values.latitude} longitude={values.longitude} disabled={locked}
            onConfirm={coordinates => setValues(current => ({ ...current, ...coordinates }))} />
        </CardContent>
      </Card>

      <Card id="caracteristicas" className="scroll-mt-28">
        <CardHeader><CardTitle>Características</CardTitle></CardHeader>
        <CardContent>
          {features.length || catalog.length || assignments.length ?
            <PropertyCatalogPicker context="DEVELOPMENT" propertyType="" groups={groups}
              features={features.length ? features : catalog.map(item => ({ ...item, ruleState: "LEGACY" }))}
              sets={sets} assignments={assignments} selected={selectedFeatureIds}
              onChange={setSelectedFeatureIds} disabled={locked} /> :
            <PropertyInfoState>No hay características configuradas para este emprendimiento.</PropertyInfoState>}
        </CardContent>
      </Card>

      {mode === "edit" ? (
        <Card>
          <CardHeader>
            <CardTitle>Estado</CardTitle>
          </CardHeader>
          <CardContent>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <AdminCheckbox
                checked={values.isActive}
                onChange={(event) =>
                  updateField("isActive", event.target.checked)
                }
                disabled={isPending}
              />
              Emprendimiento activo
            </label>
            <HelperText>
              Desactivá solo si querés restaurar un emprendimiento archivado.
              Para archivar usá el botón del listado.
            </HelperText>
          </CardContent>
        </Card>
      ) : null}

      {error ? (
        <FormField state="error">
          <ErrorMessage>{error}</ErrorMessage>
        </FormField>
      ) : null}

      <CardFooter className="flex justify-end gap-2 px-0">
        <Link
          href={
            mode === "edit" && development
              ? `/emprendimientos/${development.id}`
              : "/emprendimientos"
          }
        >
          <Button type="button" variant="secondary" disabled={isPending}>
            Cancelar
          </Button>
        </Link>
        <Button type="submit" variant="secondary" loading={locked} disabled={locked}>
          {mode === "create" ? "Guardar borrador" : "Guardar cambios"}
        </Button>
        <Button type="button" loading={locked} disabled={locked} onClick={() => void save("tipologias")}>Guardar y continuar a Unidades</Button>
      </CardFooter>
    </form>
  );
}
