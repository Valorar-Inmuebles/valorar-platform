import { technicalIdentifier } from "./catalog-view";
import type { CatalogItem, CatalogPayload, Section } from "@/lib/api/real-estate-catalog-types";

export function validateCatalogForm(section: Section, form: CatalogPayload, creating: boolean, groups: CatalogItem[], sets: CatalogItem[], types: CatalogItem[]): string | null {
  if (section === "history") return "No se pueden modificar los registros del historial.";
  const name = String(form.name ?? "").trim();
  if (name.length < 2 || name.length > 120) return "Ingresá una denominación de 2 a 120 caracteres.";
  if (form.sortOrder !== undefined && (!Number.isInteger(form.sortOrder) || Number(form.sortOrder) < 0 || Number(form.sortOrder) > 100000)) return "El orden debe ser un número entero entre 0 y 100000.";
  if (creating) {
    const identifier = technicalIdentifier(name, section);
    if (identifier.length < 2 || identifier.length > 100) return "La denominación debe generar un identificador válido de 2 a 100 caracteres.";
    if (section === "subtypes" && !(form.propertyTypes as string[] | undefined)?.length) return "Seleccioná al menos un tipo de inmueble para el subtipo.";
    if (section === "features" && !["GENERAL", "SERVICE", "ROOM", "AMENITY"].includes(String(form.category ?? ""))) return "Seleccioná una categoría histórica válida.";
    if (section === "option-sets" && !["SINGLE", "MULTIPLE"].includes(String(form.selectionMode ?? ""))) return "Seleccioná un modo de selección.";
  }
  if (section === "features" || section === "option-sets") {
    const groupId = String(form.groupId ?? "");
    if ((creating || form.groupId !== undefined) && !groups.some(group => group.id === groupId)) return "Seleccioná un grupo válido antes de guardar.";
    if (section === "features" && form.optionSetId) {
      const optionSet = sets.find(set => set.id === form.optionSetId);
      if (!optionSet || optionSet.groupId !== groupId) return "El conjunto de opciones debe pertenecer al grupo seleccionado.";
    }
  }
  if (section === "subtypes" && (form.propertyTypes as string[] | undefined)?.some(code => !types.some(type => type.code === code))) return "Seleccioná únicamente tipos de inmueble válidos.";
  if (section === "features" && (form.applicability as Array<{ context: string; propertyType: string | null }> | undefined)?.some(row => row.context === "PROPERTY" ? !types.some(type => type.code === row.propertyType) : row.propertyType !== null)) return "Revisá los tipos y contextos de aplicabilidad.";
  return null;
}
