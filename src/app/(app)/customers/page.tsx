import { PageHeader } from "@/components/shell/app-shell";
import { getCustomerWorkspace } from "@/modules/customers/application/customer.queries";
import { CustomerWorkspace } from "@/modules/customers/presentation/customer-workspace";

export const dynamic = "force-dynamic";

type CustomersPageProps = {
  searchParams: Promise<{ q?: string | string[]; status?: string | string[] }>;
};

export default async function CustomersPage({ searchParams }: CustomersPageProps) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q : "";
  const status = typeof params.status === "string" ? params.status : "active";
  const data = await getCustomerWorkspace(query, status);
  return <div className="page">
    <PageHeader eyebrow="Customer relationship management" title="Customers"
      description="Find customer records, maintain branch preferences, and capture notes and contact consent."/>
    <CustomerWorkspace data={data}/>
  </div>;
}

