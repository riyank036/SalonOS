import { PageHeader } from "@/components/shell/app-shell";
import { getWalkInWorkspace } from "@/modules/walk-ins/application/walk-in.queries";
import { WalkInWorkspace } from "@/modules/walk-ins/presentation/walk-in-workspace";

export const dynamic = "force-dynamic";

export default async function WalkInsPage() {
  const data = await getWalkInWorkspace();
  return <div className="page">
    <PageHeader eyebrow="Front desk" title="Walk-ins"
      description={`Confirm arrivals and follow their service progress at ${data.branchName}.`}/>
    <WalkInWorkspace data={data}/>
  </div>;
}
