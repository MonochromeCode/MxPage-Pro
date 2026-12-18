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
        <div className="workbench-intro-copy">
          <p className="workbench-title">从商品原图开始</p>
          <p className="workbench-summary">{batch ? "上传多件商品的原图，分别核对提示词、确认样图和查看成品。" : "上传原图、核对商品资料。样图满意后，再生成整套主图和详情页。"}</p>
          <div role="group" aria-label="商品生成方式" className="workbench-mode">
            {[{ label: "单商品", icon: ImageIcon, value: false }, { label: "批量生成", icon: FolderOpen, value: true }].map(({ label, icon: Icon, value }) => (
              <button key={label} type="button" aria-pressed={batch === value} onClick={() => setBatch(value)}
                className="workbench-mode-button">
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
      <div hidden={batch}><QuickStartWorkspace active={!batch} /></div>
      <div hidden={!batch}><BatchDetailWorkspace active={batch} /></div>
    </>
  );
}
