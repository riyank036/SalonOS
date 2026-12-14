import { PageHeader } from "@/components/shell/app-shell";
import { getAppointmentWorkspace } from "@/modules/appointments/application/appointment.queries";
import { AppointmentWorkspace } from "@/modules/appointments/presentation/appointment-workspace";

export const dynamic = "force-dynamic";

type AppointmentsPageProps = {
  searchParams: Promise<{ date?: string | string[]; customerQuery?: string | string[] }>;
};

export default async function AppointmentsPage({ searchParams }: AppointmentsPageProps) {
  const params = await searchParams;
  const date = typeof params.date === "string" ? params.date : undefined;
  const customerQuery = typeof params.customerQuery === "string" ? params.customerQuery : undefined;
  const data = await getAppointmentWorkspace(date, customerQuery);
  return <div className="page">
    <PageHeader eyebrow="Front desk" title="Appointments"
      description="Book, reschedule, check in, and track service progress for the active branch."/>
    <AppointmentWorkspace data={data}/>
  </div>;
}
