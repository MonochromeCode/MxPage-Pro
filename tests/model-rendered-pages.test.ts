import {test} from "node:test";
import assert from "node:assert/strict";
import {brief,strategy,direction} from "./v5-fixtures";
import {compileModelPrompt,modelDirectionPrompt,modelDesignRules} from "../lib/detail-runs/v5/model-prompts";
import {pageContentRequirements,pageContentIssues} from "../lib/detail-runs/v5/page-content";
import {conciseProductObservation} from "../lib/detail-runs/product-observations";
import {completeImageDirection} from "../lib/detail-runs/v5/direction-batch";

test("generation facts omit image and packaging source prefixes",()=>{
 assert.equal(conciseProductObservation("外盒标注：净含量 500 mL"),"净含量 500 mL");
 assert.equal(conciseProductObservation("图片底部标注型号 AB-12"),"型号 AB-12");
 assert.equal(conciseProductObservation("图片中可见：黑色机身"),"黑色机身");
});

function modelPage(index:number){const p=direction(index);p.copyBlocks=p.textBlocks.map(({id,role,text,factIds,step})=>({id,role,text,factIds,step}));p.textBlocks=[];p.avoid=["不虚构参数"];return p;}
test("packaging claim assessments stay off the image while sourced limits and specifications remain", () => {
 const s = strategy(), p = modelPage(0);
 const guard = "清洁前先断电，机身不可浸水。";
 const disclaimer = "「美白」是包装上的卖点，不能据此判断会白多少。";
 const safetyAssessment = "「98% 天然来源」是盒身标示，不代表更安全或更有效。";
 const product = { ...brief, facts: [...brief.facts,
   { id: "packagingClaim", label: "美白", value: disclaimer, sourceId: "description", use: "specification" as const },
   { id: "care", label: "清洁条件", value: guard, sourceId: "description", use: "operation" as const },
 ] };
 s.pages[0].conclusion = "包装卖点，不等于使用效果";
 s.pages[0].factIds = ["packagingClaim", "capacity", "care"];
 p.copyBlocks![0].text = s.pages[0].conclusion;
 p.copyBlocks!.push(
   { id: "unverified", role: "body", text: disclaimer, factIds: ["packagingClaim"], step: null },
   { id: "assessment", role: "footnote", text: safetyAssessment, factIds: [], step: null },
   { id: "caution", role: "footnote", text: guard, factIds: ["care"], step: null },
   { id: "volume", role: "specification", text: brief.facts[0].value, factIds: ["capacity"], step: null },
 );
 const requirement = pageContentRequirements(s)[0];
 const cleaned = completeImageDirection(product, s, 0, requirement, p);
 assert.equal(cleaned.copyBlocks![0].text, "容量");
 assert.equal(cleaned.copyBlocks!.find(block => block.id === "caution")?.text, guard);
 assert.equal(cleaned.copyBlocks!.find(block => block.id === "volume")?.text, brief.facts[0].value);
 const prompt = compileModelPrompt(product, s, cleaned, requirement);
 assert.doesNotMatch(prompt, /包装卖点|不能据此判断|盒身标示|美白|98%/);
 assert.doesNotMatch(compileModelPrompt(product, s, completeImageDirection(product, s, 0, requirement), requirement), /美白|不能据此判断/);
});

test("image model receives full rich copy, source identity and visual system without font coordinates",()=>{
 const s=strategy(),p=modelPage(1),requirement=pageContentRequirements(s)[1];
 const text=compileModelPrompt(brief,s,p,requirement,{version:"test",revision:0,sourceViews:[],sourceAssetIds:["source"],assetId:"card",approvedAt:"now"});
 for(const block of p.copyBlocks!)assert.ok(text.includes(block.text));
 assert.ok(text.includes("最高依据"));assert.ok(text.includes(s.visualSystem.lighting));assert.ok(text.includes("辅助画面"));
 assert.doesNotMatch(text,/fontSize|x=\d|750像素|字号\d|无新增文字底图/);
 assert.ok(modelDirectionPrompt.includes("不得"));assert.ok(modelDesignRules.includes("不得凭空编造"));
});
test("model text mode still rejects sparse content, invented numbers and missing parameter qualifiers",()=>{
 const s=strategy(),r=pageContentRequirements(s)[1],p=modelPage(1);
 assert.equal(pageContentIssues(p,brief,r).length,0);
 assert.throws(()=>compileModelPrompt(brief,s,{...p,contentUnits:[],supportingModules:[],copyBlocks:p.copyBlocks!.slice(0,1)},r),/内容不足|缺少解释/);
 p.copyBlocks!.push({id:"fake",role:"specification",text:"容量 999 L",factIds:[],step:null});
 assert.throws(()=>compileModelPrompt(brief,s,p,r),/事实|数字/);
});
test("image-model content uses bound display copy instead of a verbatim planning summary",()=>{
 const s=strategy(),p=modelPage(0),r=pageContentRequirements(s)[0];
 p.copyBlocks=[
  {id:"title",role:"headline",text:"浅色机身，深灰盖面",factIds:[],step:null},
  {id:"body",role:"body",text:"以原图外观呈现台式带盖机身。",factIds:[],step:null},
 ];
 p.contentUnits=[{id:"p0-u1",buyerQuestion:"这件商品的整体外观是什么样？",answer:"浅色台式机身顶部带盖，画面呈现前上方视角。",visual:"完整前上方视角呈现机身与顶部盖面",factIds:[],textBlockIds:["title","body"]}];
 const text=compileModelPrompt(brief,s,p,r);
 assert.ok(text.includes("浅色机身，深灰盖面 以原图外观呈现台式带盖机身。"));
 assert.ok(!text.includes(p.contentUnits[0].answer));
 p.contentUnits[0].answer="内部摘要中未采用的容量 999 L";
 assert.doesNotMatch(compileModelPrompt(brief,s,p,r),/999 L/);
 for(const textBlockIds of [[],["missing"],["title","missing"]]){
  p.contentUnits[0].textBlockIds=textBlockIds;
  assert.throws(()=>compileModelPrompt(brief,s,p,r),/信息没有落到实际排版文字/);
 }
 p.contentUnits[0].textBlockIds=["body"];p.copyBlocks[1].text=" ";
 assert.throws(()=>compileModelPrompt(brief,s,p,r),/信息没有落到实际排版文字/);
});
test("paraphrase tolerance retains actual-copy duplication, source, qualifier and step checks",()=>{
 const s=strategy(),r=pageContentRequirements(s)[1];
 const duplicate=modelPage(1);
 duplicate.contentUnits![1].answer="不同的摘要不能掩盖重复的实际文案";
 duplicate.copyBlocks!.find(b=>b.id==="note-1")!.text=duplicate.copyBlocks!.find(b=>b.id==="note-0")!.text;
 assert.throws(()=>compileModelPrompt(brief,s,duplicate,r),/职责或结论重复/);
 const spec=modelPage(1);
 spec.copyBlocks!.push({id:"spec",role:"specification",text:brief.facts[0].value,factIds:["capacity"],step:null});
 assert.ok(compileModelPrompt(brief,s,spec,r).includes("约 4 L（以说明书为准）"));
 spec.copyBlocks!.at(-1)!.text="4 L";
 assert.throws(()=>compileModelPrompt(brief,s,spec,r),/参数原文及限定/);
 const unknown=modelPage(1);unknown.copyBlocks![0].factIds=["missing-fact"];
 assert.throws(()=>compileModelPrompt(brief,s,unknown,r),/未知事实/);
 const step=modelPage(1);
 step.copyBlocks!.push({id:"step",role:"step",text:"核对容量",factIds:["capacity"],step:2});
 assert.throws(()=>compileModelPrompt(brief,s,step,r),/步骤编号必须从1开始连续/);
});
