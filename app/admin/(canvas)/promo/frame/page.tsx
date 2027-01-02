import { requireAdminPage } from "@/lib/adminColumnStore";
import { PromoFrame } from "./PromoFrame";

export const dynamic = "force-dynamic";

export default async function PromoFramePage() {
  await requireAdminPage();
  return <PromoFrame />;
}
