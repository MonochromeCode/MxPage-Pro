"use client";

import { useState } from "react";
import { FolderOpen, ImageIcon } from "lucide-react";
import { QuickStartWorkspace } from "./quick-start-workspace";
import { BatchDetailWorkspace } from "./batch-detail-workspace";

export function HomeCreateWorkspace({ initialBatch = false }: { initialBatch?: boolean }) {
  const [batch, setBatch] = useState(initialBatch);
  return (
    <>
      <div className="workbench-intro">
        <div className="grid gap-3">
          <p className="workbench-title">从商品原图开始</p>
          <p className="max-w-[36ch] text-sm leading-6 text-muted-foreground">{batch ? "上传商品文件夹，分别生成和查看每套图片。" : "核对商品资料，确认一张样图，再生成整套主图和详情页。"}</p>
          <div role="group" aria-label="商品生成方式" className="workbench-mode">
            {[{ label: "单商品", icon: ImageIcon, value: false }, { label: "批量生成", icon: FolderOpen, value: true }].map(({ label, icon: Icon, value }) => (
              <button key={label} type="button" aria-pressed={batch === value} onClick={() => setBatch(value)}
                className="workspace-nav-link flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-accent">
                <Icon size={16} aria-hidden="true" />{label}
              </button>
            ))}
          </div>
        </div>
        <figure className="workbench-proof">
          <div className="workbench-proof-images">
            <img src="/ecommerce-references/cobalt-campaign.jpg" alt="" width="150" height="150" />
            <img src="/ecommerce-references/olive-editorial.jpg" alt="" width="100" height="150" />
          </div>
          <figcaption>商品视觉参考</figcaption>
        </figure>
      </div>
      <div hidden={batch}><QuickStartWorkspace /></div>
      <div hidden={!batch}><BatchDetailWorkspace /></div>
    </>
  );
}
