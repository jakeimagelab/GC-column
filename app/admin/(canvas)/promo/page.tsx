import type { Metadata } from "next";
import { AdminCard, AdminLink } from "@/app/admin/ui";
import { requireAdminPage } from "@/lib/adminColumnStore";
import { readPublicSiteContent } from "@/lib/contentStore";
import { getAdminPromo, promoContact } from "@/lib/promoRepo";
import { PromoEditor } from "./PromoEditor";

export const metadata: Metadata = { title: "프로모션 편집" };
export const dynamic = "force-dynamic";

export default async function PromoEditorPage() {
  await requireAdminPage();
  const [promo, content] = await Promise.all([getAdminPromo().catch(() => null), readPublicSiteContent()]);
  if (!promo) return <AdminCard>
    <p>프로모션 페이지를 불러오지 못했습니다. 잠시 후 다시 열어 주세요.</p>
    <AdminLink href="/admin/promotions">프로모션으로 돌아가기</AdminLink>
  </AdminCard>;
  return <PromoEditor initial={promo.data} initialSavedAt={promo.savedAt} contact={promoContact(content)} />;
}
