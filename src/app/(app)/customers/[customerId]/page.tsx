import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shell/app-shell";
import { AppError } from "@/shared/errors";
import { getCustomerDetail } from "@/modules/customers/application/customer.queries";
import { CustomerDetail } from "@/modules/customers/presentation/customer-detail";

export const dynamic = "force-dynamic";

type CustomerDetailPageProps = { params: Promise<{ customerId: string }> };

export default async function CustomerDetailPage({ params }: CustomerDetailPageProps) {
  const { customerId } = await params;
  let data;
  try {
    data = await getCustomerDetail(customerId);
  } catch (error) {
    if (error instanceof AppError && error.code === "not_found") notFound();
    throw error;
  }
  return <div className="page">
    <PageHeader eyebrow="Customer relationship management" title={data.customer.displayName}
      description={`Customer profile for ${data.branchName}. Contact and notes follow organization and branch access rules.`}/>
    <CustomerDetail data={data}/>
  </div>;
}

