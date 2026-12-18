import { XiaohongshuQuickCreate } from "@/components/xiaohongshu/xiaohongshu-quick-create";
import { headers } from "next/headers";
import { canAccessXhsPublisher } from "@/lib/services/xhs-publisher-access";

export const dynamic = "force-dynamic";

export default function XiaohongshuPage({ searchParams }: { searchParams: { project?: string } }) {
  return <XiaohongshuQuickCreate key={searchParams.project ?? "new"} initialProjectId={searchParams.project} localPublisherEnabled={canAccessXhsPublisher(headers().get("host"))}/>;
}
