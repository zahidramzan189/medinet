import { PageHeader } from "@/components/ui/data";
import { PharmacyTable } from "../../PharmacyTable";
export default function Approvals() {
  return <><PageHeader title="Pharmacy approval queue" subtitle="Review documents, accept or reject them, then approve. Approval requires an accepted drug sale licence and pharmacist registration." /><PharmacyTable status="pending" /></>;
}
