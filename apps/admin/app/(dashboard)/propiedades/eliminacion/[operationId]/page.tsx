import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { PageShell } from "@/components/shared/page-shell";
import { PropertyDeletionOperationPanel } from "@/components/property/property-deletion-panel";

export default async function DeletionOperationPage({
  params,
}: {
  params: Promise<{ operationId: string }>;
}) {
  const session = await requireSession();
  if (session.user.role !== "TENANT_ADMIN") notFound();
  const { operationId } = await params;
  return (
    <PageShell
      title="Seguimiento de eliminación"
      description="Estado durable de la operación. La ejecución desde Admin continúa bloqueada."
    >
      <PropertyDeletionOperationPanel
        key={operationId}
        operationId={operationId}
      />
    </PageShell>
  );
}
