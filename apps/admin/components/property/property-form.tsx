"use client";
import { AdminCheckbox } from "@/components/shared/admin-checkbox";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useRef, useState, useTransition, type ComponentProps, type FormEvent } from "react";
import { GARAGE_TYPE_ATTRIBUTE } from "@repo/shared-types";
import { Button } from "@repo/ui/button";
import { Tabs } from "@repo/ui/tabs";
import { Badge } from "@repo/ui/badge";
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
import { AdminInternalCodeField } from "@/components/shared/admin-internal-code-field";
import { Modal, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@repo/ui/modal";
import { AdminLocationEditor } from "@/components/shared/admin-location-editor";
import { Select } from "@repo/ui/select";
import { PropertyStructuredField } from "./property-structured-field";
import { PropertyCatalogPicker } from "./property-catalog-picker";
import { PropertyCommercializationDrafts } from "./property-commercialization-drafts";
import { PropertyCommercializationView } from "./property-commercialization-view";
import { PropertyCommercialSection } from "./property-commercial-card";
import { PropertyInfoState } from "./property-info-state";
import { PropertyPublicationSaveRegistration } from "./property-publication-control";
import { rememberInitialPublication } from "@/lib/property/initial-publication-session";
import { AdminValidatedField } from "@/components/shared/admin-validated-field";
import { focusInvalidField, useFieldValidation } from "@/lib/ui/field-validation";
import type { LocationSearchField } from "@/lib/property/location-search-validation";
import { createPropertyListingAction } from "@/lib/api/property-listing-actions";
import { createPropertyPriceAction } from "@/lib/api/property-price-actions";
import { markPropertyPricePrimaryAction } from "@/lib/api/property-price-actions";
import { updatePropertyListingAction } from "@/lib/api/property-listing-actions";
import { initialListingStatusTransitions } from "@/lib/property/commercial-drafts";
import { validateCommercialDrafts, type CommercialDraft } from "@/lib/property/commercial-drafts";
import { formValuesToCreatePayload as listingCreatePayload } from "@/lib/property/listing-form";
import { formValuesToCreatePayload as priceCreatePayload } from "@/lib/property/price-form";
import type { CatalogItem } from "@/lib/api/real-estate-catalog-types";
import { featureAssignmentPayload, subtypeAfterTypeChange } from "@/lib/property/catalog-selection";
import { useToast } from "@repo/ui/toast";
import {
  createPropertyAction,
  readPropertyDraftProgressAction,
  updatePropertyAction,
} from "@/lib/api/property-actions";
import { replacePropertyFeatureAssignmentsAction } from "@/lib/api/property-feature-actions";
import type { AssignableUserOption } from "@/lib/api/types/organization";
import type { AdminProperty } from "@/lib/api/types/property";
import type {
  AdminPropertyFeature,
  AdminPropertyFeatureAssignment,
} from "@/lib/api/types/property-feature";
import { PROPERTY_TYPE_OPTIONS, getPropertyTypeLabel } from "@/lib/format/property-labels";
import {
  applicableFields,
  additionalFields,
  fieldsAffectedByTypeChange,
  FIELD_LABELS,
  type StructuredField,
} from "@/lib/property/field-applicability";
import {
  emptyPropertyFormValues,
  formValuesToCreatePayload,
  formValuesToUpdatePayload,
  propertyToFormValues,
  slugifyTitle,
  validatePropertyFormFields,
} from "@/lib/property/form";
import type { PropertyFormValues } from "@/lib/api/types/property";
import { hectaresToSquareMetres, squareMetresToHectares } from "@/lib/property/area-units";
import {
  PropertyLocationFields,
  type PropertyLocationValue,
} from "@/components/property/property-location-fields";

type PropertyFormProps = {
  mode: "create" | "edit";
  property?: AdminProperty;
  assignableUsers?: AssignableUserOption[];
  featureCatalog?: AdminPropertyFeature[];
  featureAssignments?: AdminPropertyFeatureAssignment[];
  catalogTypes?: CatalogItem[];
  catalogSubtypes?: CatalogItem[];
  catalogGroups?: CatalogItem[];
  catalogFeatures?: CatalogItem[];
  catalogSets?: CatalogItem[];
  commercialization?: ComponentProps<typeof PropertyCommercializationView>;
};

const SPECIFIC_ATTRIBUTE_SLUGS = new Set<string>(
  GARAGE_TYPE_ATTRIBUTE.options.map((option) => option.slug),
);

export function PropertyForm({
  mode,
  property,
  assignableUsers = [],
  featureCatalog = [],
  featureAssignments = [],
  catalogTypes = [], catalogSubtypes = [], catalogGroups = [], catalogFeatures = [], catalogSets = [], commercialization,
}: PropertyFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [values, setValues] = useState<PropertyFormValues>(() =>
    property ? propertyToFormValues(property) : emptyPropertyFormValues(),
  );
  const [savedValues, setSavedValues] = useState(values);
  const [selectedGarageTypeSlugs, setSelectedGarageTypeSlugs] = useState<
    Set<string>
  >(
    () =>
      new Set(
        featureAssignments
          .filter((assignment) => SPECIFIC_ATTRIBUTE_SLUGS.has(assignment.slug))
          .map((assignment) => assignment.slug),
      ),
  );
  const [error, setError] = useState<string | null>(null);
  const [savedGarageTypeSlugs, setSavedGarageTypeSlugs] = useState(
    selectedGarageTypeSlugs,
  );
  const [selectedFeatureIds, setSelectedFeatureIds] = useState(() => new Set(featureAssignments.filter(item => !SPECIFIC_ATTRIBUTE_SLUGS.has(item.slug)).map(item => item.featureId)));
  const [savedFeatureIds, setSavedFeatureIds] = useState(selectedFeatureIds);
  const [pendingType, setPendingType] = useState<PropertyFormValues["propertyType"] | null>(null);
  const [commercialDrafts, setCommercialDrafts] = useState<CommercialDraft[]>([]);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [uncertainCreate, setUncertainCreate] = useState(false);
  const [searchFieldErrors, setSearchFieldErrors] = useState<Partial<Record<LocationSearchField, string>>>({});
  const [isPending, startTransition] = useTransition();
  const [savePhase, setSavePhase] = useState<"idle" | "saving" | "navigating">("idle");
  const [savedCommercialDraftSnapshot, setSavedCommercialDraftSnapshot] = useState<string | null>(null);
  const saving = useRef(false);
  const initialPublicationRecordedId = useRef<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const locked = isPending || savePhase !== "idle";
  const validation = useFieldValidation(() => {
    const errors = validatePropertyFormFields(values,
      mode === "edit" && !values.departmentId && values.localityId === savedValues.localityId && values.provinceId === savedValues.provinceId,
      mode === "edit" ? savedValues.internalCode : "");
    if (mode === "create" && !createdId && values.subtypeId && !catalogSubtypes.some(item =>
      item.id === values.subtypeId && item.isActive && item.types?.some(type => type.propertyType === values.propertyType)))
      errors.subtypeId = "El subtipo no corresponde al tipo elegido. Seleccioná otro subtipo.";
    return errors;
  });

  const updateField = <K extends keyof PropertyFormValues>(
    key: K,
    value: PropertyFormValues[K],
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
    if (key === "street" || key === "streetNumber" || key === "postalCode")
      setSearchFieldErrors(current => ({ ...current, [key]: undefined }));
  };

  const updatePropertyType = (
    propertyType: PropertyFormValues["propertyType"],
  ) => {
    if (propertyType === values.propertyType) return;
    if (propertyType && (fieldsAffectedByTypeChange(values, propertyType).length > 0 ||
      (values.propertyType === GARAGE_TYPE_ATTRIBUTE.propertyType && selectedGarageTypeSlugs.size > 0))) {
      setPendingType(propertyType);
      return;
    }
    setValues((current) => ({ ...current, propertyType,
      subtypeId: subtypeAfterTypeChange(current.subtypeId, propertyType, mode === "edit" || createdId ? savedValues.subtypeId : null, catalogSubtypes) }));
  };

  const renderStructuredField = (field: StructuredField) => {
    if (field === "totalArea") {
      const hectares = values.propertyType === "FIELD" && values.totalAreaUnit === "HA";
      const historical = mode === "edit" && property?.totalArea != null && property.totalAreaUnit == null;
      return <div key={field} className="space-y-2">
        <PropertyStructuredField
          field={field}
          label={historical ? "Superficie total (dato histórico; alcance sin acreditar)" :
            values.propertyType === "LAND" || values.propertyType === "FIELD"
              ? `Superficie del terreno (${hectares ? "ha" : "m²"})` : undefined}
          value={hectares ? values.totalAreaHa : values.totalArea}
          onChange={(value) => setValues(current => {
            if (hectares) return { ...current, totalAreaHa: value,
              totalArea: value === "" ? "" : hectaresToSquareMetres(value) ?? current.totalArea };
            return { ...current, totalArea: value };
          })}
          decimalScale={hectares ? 6 : 2}
           disabled={locked} error={hectares ? validation.errors.totalAreaHa : validation.errors.totalArea}
        />
        {values.propertyType === "FIELD" && <FormField><Label>Unidad de superficie del terreno</Label><Select
          value={hectares ? "HA" : "M2"}
          onChange={unit => setValues(current => ({ ...current,
            totalAreaUnit: unit === "HA" ? "HA" : "M2",
            totalAreaHa: unit === "HA" ? squareMetresToHectares(current.totalArea.replace(",", ".")) : current.totalAreaHa,
          }))}
          options={[{ value: "M2", label: "Metros cuadrados (m²)" }, { value: "HA", label: "Hectáreas (ha)" }]}
           disabled={locked}
        /></FormField>}
        {historical && <HelperText>El valor anterior se conserva sin atribuirle una superficie de terreno ni una unidad de captura nueva.</HelperText>}
      </div>;
    }
    return <PropertyStructuredField key={field} field={field} value={values[field]}
       onChange={(value) => updateField(field, value)} disabled={locked} error={validation.errors[field]} />;
  };

  const quantities = applicableFields(values.propertyType, "quantities");
  const surfaces = applicableFields(values.propertyType, "surfaces");
  const physical = applicableFields(values.propertyType, "physical");
  const extraFields = (["quantities", "surfaces", "physical"] as const)
    .flatMap((group) => additionalFields(values, savedValues, group));
  const extraGarageSlugs = values.propertyType !== GARAGE_TYPE_ATTRIBUTE.propertyType
    ? [...new Set([...selectedGarageTypeSlugs, ...savedGarageTypeSlugs])] : [];
  const affectedFields = pendingType
    ? fieldsAffectedByTypeChange(values, pendingType) : [];
  const affectedGarage = pendingType && values.propertyType === GARAGE_TYPE_ATTRIBUTE.propertyType &&
    selectedGarageTypeSlugs.size > 0;

  const toggleGarageType = (slug: string, checked: boolean) => {
    setSelectedGarageTypeSlugs((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(slug);
      } else {
        next.delete(slug);
      }
      return next;
    });
  };

  const saveSpecificAttributes = async (propertyId: string) => {
    const otherUnchanged = selectedFeatureIds.size === savedFeatureIds.size && [...selectedFeatureIds].every(id => savedFeatureIds.has(id));
    if (
      (mode === "edit" || createdId !== null) &&
      otherUnchanged &&
      selectedGarageTypeSlugs.size === savedGarageTypeSlugs.size &&
      [...selectedGarageTypeSlugs].every((slug) =>
        savedGarageTypeSlugs.has(slug),
      )
    ) {
      return { ok: true as const };
    }
    const featureBySlug = new Map(
      featureCatalog.map((feature) => [feature.slug, feature]),
    );
    const selectedFeatures = Array.from(selectedGarageTypeSlugs)
      .map((slug) => featureBySlug.get(slug)?.id ?? featureAssignments.find((assignment) => assignment.slug === slug)?.featureId)
      .filter((id): id is string => Boolean(id));

    const shouldReplace =
      !otherUnchanged ||
      selectedGarageTypeSlugs.size > 0 ||
      values.propertyType === GARAGE_TYPE_ATTRIBUTE.propertyType ||
      featureAssignments.some((assignment) =>
        SPECIFIC_ATTRIBUTE_SLUGS.has(assignment.slug),
      );

    if (!shouldReplace) {
      return { ok: true as const };
    }

    const result = await replacePropertyFeatureAssignmentsAction(propertyId, {
      features: featureAssignmentPayload(new Set([...selectedFeatureIds, ...selectedFeatures]), featureAssignments),
    });
    if (result.ok) { setSavedGarageTypeSlugs(new Set(selectedGarageTypeSlugs)); setSavedFeatureIds(new Set(selectedFeatureIds)); }
    return result;
  };

  const handleTitleChange = (title: string) => {
    setValues((current) => ({
      ...current,
      title,
      slug: mode === "edit" ? current.slug : slugifyTitle(title),
    }));
  };

  const updateLocation = (location: PropertyLocationValue) => {
    setSearchFieldErrors({});
    setValues((current) => ({
      ...current,
      countryId: location.countryId ?? "",
      provinceId: location.provinceId,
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

  const save = (destination: "images" | "stay" | "publish"): Promise<string | null> => {
    if (saving.current || pendingType || (mode === "create" && !createdId && uncertainCreate)) return Promise.resolve(null);
    setError(null);
    const reportSaveError = (message: string) => { setError(message); toast.error(message); };

    const changes = mode === "edit" && property ? formValuesToUpdatePayload(values, savedValues) : null;
    const createChanges = mode === "create" && createdId ? formValuesToUpdatePayload(values, savedValues) : null;
    const featuresDirty = [...selectedFeatureIds].some(id => !savedFeatureIds.has(id)) || selectedFeatureIds.size !== savedFeatureIds.size ||
      [...selectedGarageTypeSlugs].some(slug => !savedGarageTypeSlugs.has(slug)) || selectedGarageTypeSlugs.size !== savedGarageTypeSlugs.size;
    if (destination === "publish" && property && changes && Object.keys(changes).length === 0 && !featuresDirty)
      return Promise.resolve(property.id);

    if (!validation.check(formRef.current)) return Promise.resolve(null);
    if (mode === "create") {
      const commercialError = validateCommercialDrafts(commercialDrafts);
      if (commercialError) { reportSaveError(commercialError); return Promise.resolve(null); }
    }

    saving.current = true;
    setSavePhase("saving");
    return new Promise(resolve => startTransition(async () => {
      let completedId: string | null = null;
      let navigating = false;
      const navigateToImages = (id: string) => {
        const href = `/propiedades/${id}/imagenes`;
        setSavePhase("navigating");
        router.push(href);
        navigating = true;
        const timeout = setTimeout(() => {
          if (formRef.current && document.contains(formRef.current) && window.location.pathname !== href) {
            saving.current = false;
            setSavePhase("idle");
            reportSaveError("No se pudo abrir Imágenes. Los datos guardados se conservan; reintentá la navegación.");
          }
        }, 15000);
        // The guard belongs to the mounted form; do not keep test/SSR workers alive.
        if (typeof timeout === "object" && "unref" in timeout) timeout.unref();
      };
      try {
      if (destination === "images" && ((property && changes && Object.keys(changes).length === 0 && !featuresDirty) ||
        (createdId && createChanges && Object.keys(createChanges).length === 0 && !featuresDirty &&
          savedCommercialDraftSnapshot === JSON.stringify(commercialDrafts)))) {
        const id = property?.id ?? createdId;
        if (id) {
          navigateToImages(id);
          completedId = id;
        }
        return;
      }
      if (mode === "create") {
        let id = createdId;
        let newlySavedListingIds: string[] = [];
        if (!id) {
          const result = await createPropertyAction(formValuesToCreatePayload(values));
          if (!result.ok || !result.id) {
            const uncertain = result.ok || result.retrySafe !== true;
            setUncertainCreate(uncertain);
            const message = result.ok
              ? "No se recibió el identificador. Comprobá el listado antes de reintentar para evitar un duplicado."
              : `${result.error}${uncertain ? " Comprobá el listado antes de reintentar: la creación podría haberse completado." : ""}`;
            reportSaveError(message); return;
          }
          id = result.id;
          setCreatedId(id);
          setSavedValues(values);
        } else {
          // A previous attempt may have committed its last request before losing the response.
          const patch = formValuesToUpdatePayload(values, savedValues);
          if (Object.keys(patch).length > 0) {
            const result = await updatePropertyAction(id, patch);
            if (!result.ok) { reportSaveError(result.error); return; }
            setSavedValues(values);
          }
        }

        const attributeResult = await saveSpecificAttributes(id);
        if (!attributeResult.ok) {
          const message = `Se guardó la propiedad, pero faltan características: ${attributeResult.error}. Reintentá sin crear otra propiedad.`;
          reportSaveError(message);
          return;
        }

        if (commercialDrafts.length > 0) {
          const progress = await readPropertyDraftProgressAction(id);
          if (!progress.ok) {
            reportSaveError(`Se guardó la propiedad, pero no se pudo comprobar la comercialización: ${progress.error}. Reintentá cuando esté disponible.`);
            return;
          }
           for (const draft of commercialDrafts) {
            if (!draft.values.listingType) { reportSaveError("Seleccioná un tipo de operación."); return; }
            let operation = progress.operations.find(item => item.listingType === draft.values.listingType);
            if (!operation) {
              const listingResult = await createPropertyListingAction(id, listingCreatePayload(draft.values));
              if (!listingResult.ok || !listingResult.id) {
                const message = listingResult.ok ? "La operación pudo haberse creado sin devolver su identificador." : listingResult.error;
                reportSaveError(`La propiedad se guardó, pero falta comercialización: ${message} Reintentá para comprobarla sin duplicarla.`);
                return;
              }
              const newOperation = { id: listingResult.id, listingType: draft.values.listingType, status: "DRAFT" as const, prices: [] as typeof progress.operations[number]["prices"] };
              progress.operations.push(newOperation);
              operation = newOperation;
            }
            for (const price of draft.prices) {
              if (!price.currency) { reportSaveError("Seleccioná una moneda para el precio."); return; }
              const payload = priceCreatePayload(price);
              const previousPrice = operation.prices.find(item => item.currency === price.currency);
              if (previousPrice) {
                if (previousPrice.amount !== payload.amount || (previousPrice.label ?? "") !== (payload.label ?? "")) {
                  reportSaveError("Ya existe un precio de esa moneda con otros valores. Revisá la comercialización antes de reintentar.");
                  return;
                }
                continue;
              }
              const priceResult = await createPropertyPriceAction(id, operation.id, payload);
              if (!priceResult.ok) {
                reportSaveError(`Se guardó la propiedad y la operación, pero falta un precio: ${priceResult.error}. Reintentá para comprobar los precios antes de agregarlos.`);
                return;
              }
               if (!priceResult.id) { reportSaveError("Se creó un precio sin devolver su identificador. Reintentá para comprobarlo antes de continuar."); return; }
               operation.prices.push({ id: priceResult.id, currency: price.currency, amount: payload.amount, label: payload.label ?? null, isPrimary: operation.prices.length === 0 });
             }
             const primary = operation.prices.find(item => item.currency === draft.prices[draft.primaryIndex]?.currency);
             if (primary && !primary.isPrimary) {
               const result = await markPropertyPricePrimaryAction(id, operation.id, primary.id);
               if (!result.ok) { reportSaveError(`Se guardaron los precios pero falta marcar el principal: ${result.error}. Reintentá para comprobarlo.`); return; }
               operation.prices.forEach(item => { item.isPrimary = item.id === primary.id; });
             }
             if (operation.status !== draft.values.status) {
               if (operation.status !== "DRAFT") { reportSaveError("El estado de la comercialización cambió fuera del wizard. Revisalo antes de reintentar."); return; }
               for (const status of initialListingStatusTransitions(draft.values.status)) {
                 const result = await updatePropertyListingAction(id, operation.id, { status });
                 if (!result.ok) { reportSaveError(`Se guardó la propiedad, pero falta el estado comercial: ${result.error}. Reintentá para comprobarlo.`); return; }
                 operation.status = status;
               }
              }
           }
           newlySavedListingIds = progress.operations.filter(item =>
             commercialDrafts.some(draft => draft.values.listingType === item.listingType)).map(item => item.id);
         }

          if (initialPublicationRecordedId.current !== id) {
            rememberInitialPublication(id, newlySavedListingIds);
            initialPublicationRecordedId.current = id;
          }
          setSavedCommercialDraftSnapshot(JSON.stringify(commercialDrafts));
          toast.success(destination === "publish" ? "Propiedad guardada. Revisá la publicación." : "Propiedad guardada. Podés continuar con las imágenes.");
          completedId = id;
          if (destination === "images") navigateToImages(id);
        return;
      }

      if (!property) return;

      if (changes && Object.keys(changes).length > 0) {
        const result = await updatePropertyAction(property.id, changes);
        if (!result.ok) { reportSaveError(result.error); return; }
      }

      // Advance the baseline even if the subsequent attribute write fails.
      // Refresh preserves mounted client state; the diff must not use new props
      // against the old draft on retries or successive saves.
      setSavedValues(values);
      const attributeResult = await saveSpecificAttributes(property.id);
      if (!attributeResult.ok) {
        reportSaveError(attributeResult.error);
        return;
      }

      toast.success(destination === "publish" ? "Cambios guardados. Revisá la publicación." : "Propiedad actualizada correctamente.");
      completedId = property.id;
      if (destination === "images") navigateToImages(property.id);
      // The Server Actions revalidate the detail and return its fresh RSC tree.
      } catch {
        const message = "No se pudo completar el guardado. Conservamos los datos en pantalla; comprobá el resultado antes de reintentar.";
        reportSaveError(message);
      } finally {
        if (!navigating) { saving.current = false; setSavePhase("idle"); }
        resolve(completedId);
      }
    }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Portals bubble React events through their component ancestors even when
    // the SidePanel form lives outside this form in the DOM.
    if (event.target !== event.currentTarget) return;
    save("stay");
  };

  return (
     <form ref={formRef} onSubmit={handleSubmit} className="space-y-6" noValidate>
        <PropertyPublicationSaveRegistration onSave={() => save("publish")} busy={locked} />
      <Tabs id="property-form-tabs" ariaLabel="Secciones de la propiedad"
         items={[{ value: "general", label: "Datos generales" }, { value: "images", label: "Imágenes", disabled: locked }]}
        value="general" onChange={value => { if (value === "images") save("images"); }} />
      <div role="tabpanel" id="property-form-tabs-panel-0" aria-labelledby="property-form-tabs-tab-0" tabIndex={0} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Identificación</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
           <AdminValidatedField name="propertyType" error={validation.errors.propertyType}>
            <Label required>Tipo</Label>
            <Select
              value={values.propertyType || undefined}
              onChange={(value) => updatePropertyType(value as PropertyFormValues["propertyType"])}
              placeholder="Seleccionar tipo"
               disabled={locked}
              options={catalogTypes.length ? catalogTypes.filter(item => item.isActive || item.code === values.propertyType).map(item => ({ value: item.code!, label: item.label! })) : PROPERTY_TYPE_OPTIONS}
            />
           </AdminValidatedField>

           <AdminValidatedField name="subtypeId" error={validation.errors.subtypeId}>
            <Label>Subtipo</Label>
            <Select value={values.subtypeId} options={[{ value: "", label: "Sin subtipo" }, ...catalogSubtypes.filter(item =>
              (item.isActive && item.types?.some(type => type.propertyType === values.propertyType)) ||
              (mode === "edit" && item.id === values.subtypeId)).map(item => ({ value: item.id!, label: `${item.name}${!item.isActive || !item.types?.some(type => type.propertyType === values.propertyType) ? " (histórico)" : ""}` })),
              ...(mode === "edit" && values.subtypeId && !catalogSubtypes.some(item => item.id === values.subtypeId) ? [{ value: values.subtypeId, label: "Subtipo histórico" }] : [])]}
               disabled={locked || !values.propertyType} onChange={id => updateField("subtypeId", id)} />
            <HelperText>Opcional. Los subtipos históricos de esta propiedad se conservan al cambiar el tipo.</HelperText>
           </AdminValidatedField>

           <AdminValidatedField name="title" error={validation.errors.title} className="md:col-span-2">
            <Label required>Título</Label>
            <Input
              value={values.title}
              onChange={(event) => handleTitleChange(event.target.value)}
              placeholder="Departamento en Palermo"
               disabled={locked}
            />
           </AdminValidatedField>

           <AdminValidatedField name="slug" error={validation.errors.slug}>
            <Label required>Slug</Label>
            <CopyInput
              copyLabel="Copiar slug"
              readOnly
              value={values.slug}
              placeholder="departamento-palermo"
               disabled={locked}
            />
            <HelperText>
              URL pública: /propiedades/{values.slug || "..."}
              {mode === "create"
                ? " · Vista previa: si ya existe, se agregará un sufijo al guardar."
                : " · Se conserva para mantener los enlaces existentes."}
            </HelperText>
           </AdminValidatedField>

          <AdminInternalCodeField value={values.internalCode} original={mode === "edit" ? savedValues.internalCode : ""}
            onChange={value => updateField("internalCode", value)} disabled={locked} error={validation.errors.internalCode} />

        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Responsables</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {mode === "edit" && property?.createdBy ? (
            <FormField>
              <Label>Creada por</Label>
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface-alt/40 px-3 py-2 text-sm">
                <span className="min-w-0 truncate font-medium">
                  {property.createdBy.name?.trim() ||
                    property.createdBy.email ||
                    "—"}
                </span>
                {property.createdBy.name?.trim() && property.createdBy.email ? (
                  <span className="truncate text-xs text-muted">
                    {property.createdBy.email}
                  </span>
                ) : null}
                {!property.createdBy.isActive ? (
                  <Badge variant="neutral" title="Usuario inactivo">
                    Inactivo
                  </Badge>
                ) : null}
              </div>
              <HelperText>
                Autoría histórica. No se edita desde aquí ni al cambiar el
                responsable comercial.
              </HelperText>
            </FormField>
          ) : (
            <div className="space-y-2 text-sm">
              <p className="font-medium">Creada por</p>
              <p className="text-muted">
                {mode === "create"
                  ? "Se registrará al crear la propiedad."
                  : "Autoría no disponible."}
              </p>
            </div>
          )}

          {assignableUsers.length > 0 ? (
            <FormField>
              <Label>Responsable comercial</Label>
              <Select
                value={values.assignedToId || undefined}
                onChange={(value) => updateField("assignedToId", value ?? "")}
                placeholder="Sin asignar"
                 disabled={locked}
                options={[
                  { value: "", label: "Sin asignar (usa el creador)" },
                  ...assignableUsers.map((user) => ({
                    value: user.id,
                    label: user.name,
                  })),
                ]}
              />
              <HelperText>
                Si está vacío, el creador de la propiedad es el responsable
                operativo.
              </HelperText>
            </FormField>
          ) : null}
        </CardContent>
      </Card>

       {mode === "create" ? (
          <PropertyCommercializationDrafts drafts={commercialDrafts} onChange={setCommercialDrafts} disabled={locked} />
       ) : commercialization ? (
         <Suspense fallback={<PropertyCommercialSection><PropertyInfoState status>Cargando comercialización…</PropertyInfoState></PropertyCommercialSection>}>
           <PropertyCommercializationView {...commercialization} />
         </Suspense>
       ) : (
         <PropertyCommercialSection><ErrorMessage>No se pudo cargar la comercialización.</ErrorMessage></PropertyCommercialSection>
       )}

      <Card>
        <CardHeader>
          <CardTitle>Ubicación</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
           <AdminValidatedField name="street" error={searchFieldErrors.street} className="min-w-0">
            <Label>Calle</Label>
            <Input
              value={values.street}
              onChange={(event) => updateField("street", event.target.value)}
               disabled={locked}
            />
           </AdminValidatedField>

          <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">
             <AdminValidatedField name="streetNumber" error={searchFieldErrors.streetNumber} className="col-span-2 min-w-0 sm:col-span-1">
              <Label>Número</Label>
              <Input
                value={values.streetNumber}
                onChange={(event) =>
                  updateField("streetNumber", event.target.value)
                }
                 disabled={locked}
              />
             </AdminValidatedField>

            <FormField className="min-w-0">
              <Label>Piso</Label>
              <Input
                value={values.floor}
                onChange={(event) => updateField("floor", event.target.value)}
                 disabled={locked}
              />
            </FormField>

            <FormField className="min-w-0">
              <Label>Depto.</Label>
              <Input
                value={values.apartment}
                onChange={(event) => updateField("apartment", event.target.value)}
                 disabled={locked}
              />
            </FormField>
          </div>

           <PropertyLocationFields errors={{ ...validation.errors, ...searchFieldErrors }}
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
             disabled={locked}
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
               disabled={locked}
            />
           </AdminValidatedField>

           <AdminLocationEditor
             coordinateErrors={{ latitude: validation.errors.latitude, longitude: validation.errors.longitude }}
             onSearchFieldError={(field, message) => {
               setSearchFieldErrors(current => ({ ...current, [field]: message ?? undefined }));
               if (message) requestAnimationFrame(() => {
                 const control = formRef.current?.querySelector<HTMLElement>(`#field-${field}`);
                 if (control) focusInvalidField(control);
               });
             }}
            propertyId={mode === "edit" ? property?.id : undefined}
            address={{
              street: values.street,
              streetNumber: values.streetNumber,
              provinceId: values.provinceId,
              localityId: values.localityId,
              neighborhoodId: values.neighborhoodId,
              province: values.provinceName || values.province,
              city: values.localityName || values.city,
              neighborhood: values.neighborhoodName || values.neighborhood,
              postalCode: values.postalCode,
              country: "AR",
            }}
            latitude={values.latitude}
            longitude={values.longitude}
             disabled={locked}
            onConfirm={(coordinates) =>
              setValues((current) => ({ ...current, ...coordinates }))
            }
          />
        </CardContent>
      </Card>

      <Card id="caracteristicas" className="scroll-mt-8">
        <CardHeader><CardTitle>Características del inmueble</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          {values.propertyType === GARAGE_TYPE_ATTRIBUTE.propertyType && (
            <div className="space-y-3">
              <p className="text-sm font-medium">{GARAGE_TYPE_ATTRIBUTE.title}</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {GARAGE_TYPE_ATTRIBUTE.options.map(option => {
                  const feature = featureCatalog.find(item => item.slug === option.slug && item.isActive);
                  return <label key={option.slug} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm text-foreground">
                     <AdminCheckbox checked={selectedGarageTypeSlugs.has(option.slug)} disabled={locked || !feature}
                      onChange={event => toggleGarageType(option.slug, event.target.checked)} />
                    <span className="font-medium">{option.label}</span>
                  </label>;
                })}
              </div>
              {GARAGE_TYPE_ATTRIBUTE.options.some(option => !featureCatalog.some(feature => feature.slug === option.slug && feature.isActive)) &&
                <HelperText>Algunas opciones no están disponibles porque faltan en el catálogo global de características.</HelperText>}
            </div>
          )}
           {!values.propertyType ? (
             <PropertyInfoState>Seleccioná un tipo de inmueble para ver los campos disponibles.</PropertyInfoState>
           ) : (catalogFeatures.length > 0 || featureAssignments.some(item => !SPECIFIC_ATTRIBUTE_SLUGS.has(item.slug))) ? (
             <PropertyCatalogPicker propertyType={values.propertyType} features={catalogFeatures.filter(item => !SPECIFIC_ATTRIBUTE_SLUGS.has(item.slug ?? ""))} groups={catalogGroups} sets={catalogSets} assignments={featureAssignments.filter(item => !SPECIFIC_ATTRIBUTE_SLUGS.has(item.slug))} selected={selectedFeatureIds} onChange={setSelectedFeatureIds} disabled={locked} />
          ) : values.propertyType !== GARAGE_TYPE_ATTRIBUTE.propertyType ? (
             <PropertyInfoState>No hay características configuradas para este tipo.</PropertyInfoState>
          ) : null}
          {(extraFields.length > 0 || extraGarageSlugs.length > 0) && (
            <details className="rounded-lg border border-border bg-white" data-testid="property-additional-fields">
              <summary className="cursor-pointer rounded-lg px-5 py-4 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Datos adicionales</summary>
              <div className="space-y-4 border-t border-border px-5 py-5">
                <p className="text-sm text-muted">Datos informados fuera de los campos habituales de este tipo. Podés editarlos o vaciarlos explícitamente; cambiar de tipo no los elimina.</p>
                {extraFields.length > 0 && <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{extraFields.map(renderStructuredField)}</div>}
                {extraGarageSlugs.length > 0 && <div className="space-y-2">
                  <p className="text-sm font-medium">Tipo de cochera</p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {GARAGE_TYPE_ATTRIBUTE.options.filter(option => extraGarageSlugs.includes(option.slug)).map(option =>
                      <label key={option.slug} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm">
                         <AdminCheckbox checked={selectedGarageTypeSlugs.has(option.slug)} disabled={locked}
                          onChange={event => toggleGarageType(option.slug, event.target.checked)} />
                        <span>{option.label}</span>
                      </label>)}
                  </div>
                </div>}
              </div>
            </details>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Superficies</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {surfaces.length > 0 ? <>
            <p className="text-xs text-muted md:col-span-2 lg:col-span-3">Medidas propias del inmueble, no de espacios comunes. Hasta dos decimales en m² o seis en ha para Campo; podés usar coma o punto, sin separadores de miles.</p>
            {surfaces.map(renderStructuredField)}
           </> : <PropertyInfoState>{values.propertyType ? "No aplica para este tipo de inmueble." : "Seleccioná un tipo de inmueble para ver los campos disponibles."}</PropertyInfoState>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Distribución</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          {quantities.length > 0 ? quantities.map(renderStructuredField) :
             <PropertyInfoState>{values.propertyType ? "No aplica para este tipo de inmueble." : "Seleccioná un tipo de inmueble para ver los campos disponibles."}</PropertyInfoState>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Características físicas</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {physical.length > 0 ? physical.map(renderStructuredField) :
             <PropertyInfoState>{values.propertyType ? "No aplica para este tipo de inmueble." : "Seleccioná un tipo de inmueble para ver los campos disponibles."}</PropertyInfoState>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Descripción</CardTitle>
        </CardHeader>
        <CardContent>
          <FormField>
            <Label>Descripción</Label>
            <textarea
              value={values.description}
              onChange={(event) =>
                updateField("description", event.target.value)
              }
               disabled={locked}
              rows={5}
              className="min-h-32 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition-all duration-150 placeholder:text-zinc-400 focus:border-indigo-300 focus:ring-2 focus:ring-indigo-500/10 disabled:cursor-not-allowed disabled:bg-zinc-50"
              placeholder="Descripción comercial del inmueble"
            />
          </FormField>
        </CardContent>
      </Card>

      {error ? (
        <FormField state="error">
          <ErrorMessage>{error}</ErrorMessage>
        </FormField>
      ) : null}

      {mode === "create" && createdId && <p role="status" className="text-sm text-muted">Propiedad creada como borrador. Si falta algún dato, podés reintentar sin crear otra. <Link className="text-primary underline" href={`/propiedades/${createdId}`}>Abrir la propiedad</Link></p>}
      {mode === "create" && uncertainCreate && !createdId && <div role="alert" className="space-y-2 text-sm text-muted"><p>El resultado de la creación no se puede confirmar. Buscá esta propiedad en el listado antes de volver a crearla.</p><div className="flex flex-wrap items-center gap-3"><Link className="text-primary underline" href={`/propiedades?search=${encodeURIComponent(values.title)}`} target="_blank" rel="noopener noreferrer">Buscar en otra pestaña</Link><Button type="button" variant="secondary" onClick={() => setUncertainCreate(false)}>Comprobé que no se creó; reintentar</Button></div></div>}

      <CardFooter className="flex flex-wrap items-center justify-end gap-2 px-0">
        {savePhase !== "idle" && <p role="status" aria-live="polite" className="mr-auto text-sm text-muted">
          {savePhase === "saving" ? "Guardando propiedad…" : "Cargando imágenes…"}
        </p>}
        <Link
          href="/propiedades"
          aria-disabled={locked}
          tabIndex={locked ? -1 : undefined}
          onClick={event => { if (locked) event.preventDefault(); }}
        >
          <Button type="button" variant="secondary" disabled={locked}>
            Cancelar
          </Button>
        </Link>
        <Button type="submit" variant="secondary" loading={savePhase === "saving"} disabled={locked || uncertainCreate}>
          {mode === "create" ? "Guardar borrador" : "Guardar cambios"}
        </Button>
        <Button type="button" loading={savePhase !== "idle"} disabled={locked || uncertainCreate}
          onClick={() => { void save("images"); }}>
          {savePhase === "saving" ? "Guardando propiedad…" : savePhase === "navigating" ? "Cargando imágenes…" :
            mode === "create" ? "Cargar imágenes" : "Administrar imágenes"}
        </Button>
      </CardFooter>
      </div>
      <Modal open={pendingType !== null} onClose={() => setPendingType(null)} size="md">
        <ModalHeader><ModalTitle>Confirmar cambio de tipo</ModalTitle></ModalHeader>
        <ModalContent>
          <p>
            Al cambiar a {pendingType ? getPropertyTypeLabel(pendingType) : "otro tipo"},
            estos datos dejarán de aparecer en las secciones habituales:
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5">
            {affectedFields.map((field) => <li key={field}>{FIELD_LABELS[field]}</li>)}
            {affectedGarage ? <li>Tipo de cochera</li> : null}
          </ul>
          <p className="mt-3">Se conservarán y podrás consultarlos y editarlos en Datos adicionales.</p>
        </ModalContent>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={() => setPendingType(null)}>Cancelar</Button>
          <Button type="button" onClick={() => {
            if (pendingType) setValues((current) => ({ ...current, propertyType: pendingType,
              subtypeId: subtypeAfterTypeChange(current.subtypeId, pendingType, mode === "edit" || createdId ? savedValues.subtypeId : null, catalogSubtypes) }));
            setPendingType(null);
          }}>Cambiar tipo y conservar datos</Button>
        </ModalFooter>
      </Modal>
    </form>
  );
}
