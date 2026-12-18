import { XiaohongshuQuickCreate } from "@/components/xiaohongshu/xiaohongshu-quick-create";
import { env } from "@/lib/utils/env";

export const dynamic = "force-dynamic";

export default function XiaohongshuPage({ searchParams }: { searchParams: { project?: string } }) {
  return <XiaohongshuQuickCreate initialProjectId={searchParams.project} localPublisherEnabled={env.APP_RUNTIME === "desktop"}/>;
}
