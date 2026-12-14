import { PageHeader } from "@/components/shell/app-shell";
import { getAppointmentDetail } from "@/modules/appointments/application/appointment.queries";
import { AppointmentDetail } from "@/modules/appointments/presentation/appointment-detail";

export const dynamic = "force-dynamic";

type AppointmentDetailPageProps = { params: Promise<{ appointmentId: string }> };

export default async function AppointmentDetailPage({ params }: AppointmentDetailPageProps) {
  const { appointmentId } = await params;
  const data = await getAppointmentDetail(appointmentId);
  return <div className="page">
    <PageHeader eyebrow="Appointment workspace" title="Appointment details"
      description="Customer context, assigned services, staff, and appointment status."/>
    <AppointmentDetail data={data}/>
  </div>;
}
