import { isLocalXhsPublisherEnabled, isLocalXhsPublishRequest } from "@/lib/detail-runs/xhs-publish";
import { env } from "@/lib/utils/env";

export function canUseXhsPublisher() {
  return isLocalXhsPublisherEnabled(env.APP_RUNTIME, process.env.MXPAGE_LOOPBACK_RUNTIME, process.env.XHS_LOCAL_WEB_PUBLISH);
}

export function canAccessXhsPublisher(host: string | null) {
  return canUseXhsPublisher() && isLocalXhsPublishRequest(host);
}
