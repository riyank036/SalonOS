import { PageHeader } from "@/components/shell/app-shell";
import { ServiceCatalogWorkspace } from "@/modules/catalog/presentation/service-catalog";
import { getServiceCatalog } from "@/modules/catalog/application/service-catalog.queries";

export const dynamic = "force-dynamic";

export default async function ServicesPage() {
  const data = await getServiceCatalog();
  return <div className="page">
    <PageHeader
      eyebrow="Catalogue"
      title="Services"
      description="Manage the services your salon offers, how long they take, and where they are available."
    />
    <ServiceCatalogWorkspace data={data}/>
  </div>;
}
