import { PageHeader } from "@/components/shell/app-shell";
import { StaffWorkspace } from "@/modules/staff/presentation/staff-workspace";
import { getStaffWorkspace } from "@/modules/staff/application/staff.queries";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const data = await getStaffWorkspace();
  return <div className="page">
    <PageHeader
      eyebrow="Team"
      title="Staff"
      description="Manage employee profiles, branch assignments, weekly hours, breaks, and leave."
    />
    <StaffWorkspace data={data}/>
  </div>;
}
