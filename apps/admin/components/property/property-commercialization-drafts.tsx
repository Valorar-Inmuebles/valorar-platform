"use client";

import { useRef, useState } from "react";
import { parseMoneyInput } from "@repo/shared-types/format-money";
import { Button } from "@repo/ui/button";
import { ErrorMessage } from "@repo/ui/form-field";
import { SidePanel, SidePanelContent, SidePanelDescription, SidePanelFooter, SidePanelHeader, SidePanelTitle } from "@repo/ui/side-panel";
import { PropertyCommercialDraftFields } from "./property-commercial-draft-fields";
import { PropertyCommercialCard, PropertyCommercialSection } from "./property-commercial-card";
import { PropertyInfoState } from "./property-info-state";
import { formatPrice } from "@/lib/format/price";
import { emptyCommercialDraft, validateCommercialDraft, validateCommercialDrafts, type CommercialDraft } from "@/lib/property/commercial-drafts";
import { focusInvalidField } from "@/lib/ui/field-validation";

type Props = { drafts: CommercialDraft[]; onChange: (drafts: CommercialDraft[]) => void; disabled?: boolean };

export function PropertyCommercializationDrafts({ drafts, onChange, disabled }: Props) {
  const serial = useRef(0);
  const [panelDraft, setPanelDraft] = useState<CommercialDraft | null>(null);
  const [error, setError] = useState("");

  const confirm = () => {
    if (!panelDraft) return;
    const next = drafts.some(draft => draft.id === panelDraft.id)
      ? drafts.map(draft => draft.id === panelDraft.id ? panelDraft : draft)
      : [...drafts, panelDraft];
    const message = validateCommercialDraft(panelDraft) || validateCommercialDrafts(next);
    if (message) {
      setError(message);
      if (message.includes("Ya agregaste")) requestAnimationFrame(() => {
        const control = document.getElementById("field-listingType");
        if (control) focusInvalidField(control);
      });
      return;
    }
    onChange(next);
    setPanelDraft(null);
    setError("");
  };

  return <>
    <PropertyCommercialSection disabled={disabled || drafts.length >= 3} onAdd={() => {
      setError(""); setPanelDraft(emptyCommercialDraft(`draft-${++serial.current}`));
    }}>
      {drafts.length === 0
        ? <PropertyInfoState>Sin comercializaciones. Podés guardar la propiedad y agregarlas después.</PropertyInfoState>
        : <div className="space-y-3">{drafts.map(draft => {
            const primary = draft.prices[draft.primaryIndex];
            const amount = primary && parseMoneyInput(primary.amount);
            const otherPrices = draft.prices.filter((_, index) => index !== draft.primaryIndex)
              .map(price => price.currency && parseMoneyInput(price.amount)
                ? formatPrice(parseMoneyInput(price.amount)!, price.currency) : "Consultar precio").join(" · ");
            return <PropertyCommercialCard key={draft.id}
              listingType={draft.values.listingType || "SALE"} status={draft.values.status || "DRAFT"}
              primaryPrice={primary?.currency && amount ? formatPrice(amount, primary.currency) : "Consultar precio"}
              count={draft.prices.length} otherPrices={otherPrices || undefined}
              isFeatured={draft.values.isFeatured} publicationEnabled={false} visible={false} disabled={disabled}
              onEdit={() => { setError(""); setPanelDraft(draft); }}
              onRemove={() => onChange(drafts.filter(item => item.id !== draft.id))} />;
          })}</div>}
    </PropertyCommercialSection>
    <SidePanel open={panelDraft != null} onClose={() => { if (!disabled) setPanelDraft(null); }} width="lg">
      <SidePanelHeader><SidePanelTitle>{panelDraft && drafts.some(item => item.id === panelDraft.id) ? "Editar comercialización" : "Agregar comercialización"}</SidePanelTitle>
        <SidePanelDescription>Operación, expensas y precios; sin publicación automática.</SidePanelDescription></SidePanelHeader>
      <SidePanelContent>{panelDraft && <PropertyCommercialDraftFields draft={panelDraft} onChange={next => { setError(""); setPanelDraft(next); }} onSubmit={confirm} disabled={disabled}
        typeError={error.includes("Ya agregaste") ? error : undefined} />}
        {error && !error.includes("Ya agregaste") && <ErrorMessage>{error}</ErrorMessage>}</SidePanelContent>
      <SidePanelFooter><Button type="button" variant="secondary" onClick={() => setPanelDraft(null)} disabled={disabled}>Cancelar</Button><Button type="submit" form="commercial-draft-form" disabled={disabled}>Confirmar</Button></SidePanelFooter>
    </SidePanel>
  </>;
}
