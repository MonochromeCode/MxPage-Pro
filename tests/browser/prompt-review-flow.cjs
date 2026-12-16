const assert = require('node:assert/strict');
const fs = require('node:fs');
const sharp = require('sharp');

const output = 'test-output/five-step-walkthrough';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, label) {
  for (let i = 0; i < 300; i++) { if (await check()) return; await sleep(200); }
  throw new Error(`Timeout: ${label}`);
}
exports.models = [
  { modelId: 'gpt-6-luna', label: 'Mock text', capabilities: { text: true, vision: true, structured_output: true }, roles: {}, isDefaultPlanning: true, isDefaultAnalysis: true },
  { modelId: 'gpt-image-2.5-flare', label: 'Mock image', capabilities: { image_gen: true, image_edit: true, real_image_edit: true }, roles: {}, isDefaultHeroImage: true, isDefaultDetailImage: true, isDefaultImageEdit: true },
];
function v5Brief(sourceId) { return { identity:'陶瓷杯', category:'home_lifestyle', subcategory:'陶瓷杯', targetUsers:['日常使用'], benefits:['饮水'], facts:[{id:'appearance',label:'外观',value:'圆形杯口，单侧杯柄',sourceId:'description',use:'appearance'}], visualConstraints:['保持杯口与杯柄'], forbiddenClaims:['不虚构容量'], missingFields:[{id:'finish',label:'杯面颜色',reason:'unreadable',sourceId},{id:'capacity',label:'容量',reason:'missing',sourceId:null}] }; }
function v5Strategy(input) { return { narrative:'外观到细节',visualSystem:{identity:'陶瓷杯',palette:['#F6F1E8','#8E7361'],lighting:'暖白背景，自然光',materials:'真实陶瓷反射',typography:'清晰中文标题',signature:'干净留白'},pages:input.slots.map(s=>({...s,role:['identity','visible_detail','scene'][s.index],editorial:{moduleId:['H1','D7','D10'][s.index],chapter:['attention','proof','experience'][s.index],contentForm:['promise','detail','scene'][s.index],newInformation:['日常饮水','杯口及杯柄造型','在餐桌上的摆放'][s.index],linkFromPrevious:s.index?'延续产品介绍':'介绍产品',differenceFromPrevious:['完整杯体','部位特写','生活场景'][s.index]},buyerQuestion:['整体是什么外观？','杯口和杯柄如何？','适合什么餐桌场景？'][s.index],conclusion:['温暖日常','看清杯口与杯柄细节','融入日常餐桌'][s.index],factIds:['appearance'],visualType:['product','macro','scene'][s.index],layout:['top','left','bottom'][s.index],mainVisual:'完整杯体与局部',supportingModules:[],substitutionReason:'未确认容量，不生成数值'})) }; }
function v5Directions(input) {
  const notes=['杯口的圆形边缘','杯柄位于单侧','餐桌上的饮水位置'];
  const visuals=['杯口俯视局部','杯柄侧面局部','杯子在餐桌上的场景'];
  return {pages:input.pageIndexes.map(index=>({index,subject:'陶瓷杯',camera:'三分之四角度',productScale:'55%',composition:'暖白背景，左侧文字右侧产品',scene:'自然光桌面',lighting:'柔光',materials:'陶瓷反光',readingOrder:'标题到产品和局部解释',supportingModules:visuals,contentUnits:notes.map((answer,i)=>({id:`unit-${i}`,buyerQuestion:['杯口形状？','杯柄位置？','日常场景？'][i],answer,visual:visuals[i],factIds:i<2?['appearance']:[],textBlockIds:[`note-${i}`]})),avoid:['不增加配件'],textBlocks:[{id:'title',role:'headline',text:index ? '看清杯口与杯柄细节':'给日常留一杯温度',factIds:[],step:null,x:5,y:5,width:90,height:12,fontSize:28,color:'#332F2A',background:'#F6F1E8',align:'left'},{id:'explanation',role:'body',text:'从杯口到杯柄，再看日常饮水时的摆放关系',factIds:[],step:null,x:5,y:22,width:90,height:10,fontSize:24,color:'#332F2A',background:null,align:'left'},...notes.map((text,i)=>({id:`note-${i}`,role:'label',text,factIds:i<2?['appearance']:[],step:null,x:5,y:70+i*8,width:90,height:6,fontSize:24,color:'#332F2A',background:null,align:'left'}))]}))};
}
async function sample(index) {
  // Deliberately labelled fixtures: these validate plumbing, not model image quality.
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="900">
    <rect width="720" height="900" fill="${index ? '#eee8df' : '#e7e8e7'}"/>
    <text x="48" y="65" font-family="sans-serif" font-size="22" fill="#74624e">MXPAGE / FLOW TEST</text>
    <text x="48" y="132" font-family="Microsoft YaHei,sans-serif" font-size="36" fill="#332f2a">${index ? '详情图 · 杯口与杯柄' : '主图 · 浅灰桌面'}</text>
    <ellipse cx="360" cy="640" rx="235" ry="35" fill="#bbb4ab" opacity="0.4"/>
    <path d="M470 360 C650 320 650 580 470 555" fill="none" stroke="#9e8670" stroke-width="36"/>
    <path d="M170 350 L200 600 Q330 680 470 600 L500 350Z" fill="#bca288"/>
    <ellipse cx="335" cy="350" rx="165" ry="42" fill="#8e7361"/>
    <ellipse cx="335" cy="350" rx="145" ry="28" fill="#dfcbb5"/>
    <text x="360" y="770" text-anchor="middle" font-family="Microsoft YaHei,sans-serif" font-size="32" fill="#51473c">模拟图片 · 非真实 AI 生成</text>
    <text x="360" y="820" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#74624e">Mock response / Page ${index + 1} / Cost: 0</text>
  </svg>`)).png().toBuffer();
}
exports.respond = async (req, res, { pending, calls, forbidden }) => {
  try {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    assert.equal(req.method, 'POST');
    if (req.url === '/v1/images/edits' || req.url === '/v1/images/generations') {
      const body = req.url.endsWith('/edits') ? Object.fromEntries(await new Response(bytes, { headers: { 'Content-Type': req.headers['content-type'] } }).formData()) : JSON.parse(bytes);
      assert.equal(body.model, 'gpt-image-2.5-flare');
      const index = body.prompt.includes('看清杯口与杯柄细节') ? 1 : 0;
      const png = await sample(index);
      calls.push({ kind: body.prompt.startsWith('为当前商品制作一张产品角色卡') ? 'IDENTITY' : 'IMAGE', model: body.model, prompt: body.prompt });
      pending.push(() => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ data: [{ b64_json: png.toString('base64') }] })); });
      return;
    }
    assert.equal(req.url, '/v1/chat/completions');
    const body = JSON.parse(bytes);
    assert.equal(body.model, 'gpt-6-luna');
    const system = body.messages[0].content;
    const input = JSON.parse(body.messages[1].content[0].text);
    assert.ok(!system.includes('页面检查模型'));
    const kind = input.field ? 'SOURCE_READ' : input.sourceIds ? 'BRIEF' : input.supplementSourceIds?'SUPPLEMENT':input.slots ? 'STRATEGY' : input.feedback?'FEEDBACK':input.pageIndexes ? 'DIRECTION' : 'UNEXPECTED';
    assert.notEqual(kind,'UNEXPECTED');
    const value = kind === 'SOURCE_READ' ? { value: '500 mL', evidence: '容量 500 mL' } :
      kind === 'BRIEF' ? v5Brief(input.sourceIds[0]) : kind==='SUPPLEMENT' ? {
        facts:[{id:'extra-appearance',label:'杯柄外观',value:'杯柄位于单侧',sourceId:input.supplementSourceIds[1],use:'appearance'}],
        answers:[{id:'finish',answer:'米白色',sourceIds:[input.supplementSourceIds[1]],evidence:'补充图中的杯面'}],
        conflicts:[{label:'容量',fieldId:null,use:'specification',options:[
          {value:'400 mL',sourceId:input.supplementSourceIds[1],evidence:'规格 400 mL'},
          {value:'500 mL',sourceId:input.supplementSourceIds[2],evidence:'容量 500 mL'},
        ]}],
      } : kind === 'STRATEGY' ? v5Strategy(input) : v5Directions(input);
    if (kind === 'SOURCE_READ') {
      const images = body.messages[1].content.filter(part => part.type === 'image_url');
      assert.equal(images.length, 1);
      const { width, height } = await sharp(Buffer.from(images[0].image_url.url.split(',')[1], 'base64')).metadata();
      assert.ok(width > 100 && width < 600 && height > 100 && height < 750);
    }
    if(kind==='BRIEF')value.sourceViews=input.sourceIds.map(assetId=>({assetId,views:['front']}));
    if(kind==='DIRECTION'||kind==='FEEDBACK')for(const page of value.pages){page.copyBlocks=page.textBlocks.map(({id,role,text,factIds,step})=>({id,role,text,factIds,step}));delete page.textBlocks;if(kind==='FEEDBACK')page.composition='暖白场景，三个不同细节及解释';}
    calls.push({ kind, model: body.model });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'isolated-mock', object: 'chat.completion', created: 1, model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify(value) }, finish_reason: 'stop' }], usage: { prompt_tokens: 20, completion_tokens: 10, total_tokens: 30 } }));
  } catch (error) {
    forbidden.push(`${req.url}: ${error.message}`);
    res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: { message: error.message } }));
  }
};

exports.check = async (browser, baseUrl, db, { providerUrl, pending, calls }) => {
  fs.mkdirSync(output, { recursive: true });
  const project = await db.project.create({ data: {
    name: '陶瓷杯 · 提示词流程验收', description: '陶瓷杯，圆形杯口，单侧杯柄。只展示已知外观。', platform: 'general_ecommerce', style: 'generic_clean',
    modelSnapshot: { creationBrief: { name: '陶瓷杯 · 提示词流程验收', description: '陶瓷杯，圆形杯口，单侧杯柄。只展示已知外观。', visualDirection: '暖白背景，自然光', uncertainties: [] }, previewConfig: { heroImageCount: 1, detailSectionCount: 2, quality: 'low', contentLanguage: 'ja-JP' } },
  } });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, deviceScaleFactor: 1 });
  await context.addInitScript(({ url }) => localStorage.setItem('mxpage:provider-credentials:v1', JSON.stringify({ apiKey: 'isolated-test-key', baseUrl: url })), { url: providerUrl });
  try {
    const page = await context.newPage(); page.setDefaultTimeout(60000);
    const errors = [], submissions = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', req => { if (req.method() === 'POST' && req.url().includes('/confirm-prompts')) submissions.push(req.postDataJSON()); });
    const upload = await page.request.post(`${baseUrl}/api/projects/${project.id}/assets/upload`, { data: { type: 'MAIN', fileName: 'cup-test-fixture.png', mimeType: 'image/png', base64Data: (await sample(0)).toString('base64') } });
    assert.equal(upload.status(), 201);
    await page.goto(`${baseUrl}/projects/${project.id}/configure`);
    await page.waitForURL(`**/projects/${project.id}/flow/product`);
    const start = page.getByRole('button', { name: '继续核对资料（共 3 张）', exact: true });
    await start.waitFor(); await until(() => start.isEnabled(), 'configuration ready');
    await start.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${output}/01-configure.png` });
    await start.click();
    await page.getByRole('button',{name:'确认资料，准备多视图与提示词',exact:true}).waitFor();
    await page.getByText('联网查询商品', { exact: true }).click();
    await page.getByLabel('品牌或商品名', { exact: true }).fill('测试陶瓷杯');
    await page.getByLabel('完整型号（选填）', { exact: true }).fill('C-20');
    const productSearch = page.getByRole('button', { name: '查询商品资料', exact: true });
    assert.equal(await productSearch.isEnabled(), false);
    await page.getByLabel('Brave Search API 密钥', { exact: true }).fill('browser-test-key');
    assert.equal(await productSearch.isEnabled(), true);
    const searchLink = await page.getByRole('link', { name: '在浏览器中搜索', exact: true }).getAttribute('href');
    assert.equal(new URL(searchLink).searchParams.get('q'), '"测试陶瓷杯" "C-20"');
    await page.getByText('联网查询商品', { exact: true }).click();
    await page.getByRole('button',{name:'查看原图',exact:true}).click();
    const colorSource = page.getByRole('dialog',{name:'核对原图 · 杯面颜色'});
    assert.match(await colorSource.getByRole('combobox').locator('option:checked').textContent(), /资料图 1/);
    await colorSource.getByRole('button',{name:'关闭原图'}).click();
    fs.writeFileSync(`${output}/supplement.png`,await sample(0));
    await page.getByLabel('上传补充资料图片').setInputFiles(`${output}/supplement.png`);
    await until(()=>page.getByRole('button',{name:'AI整理补充建议',exact:true}).isEnabled(),'supplement uploaded');
    await page.getByRole('button',{name:'AI整理补充建议',exact:true}).click();
    const finish=page.getByLabel('杯面颜色是什么？', { exact: true });
    await finish.fill('浅灰色');
    const suggestion=page.getByRole('button',{name:'采用建议 · 杯面颜色是什么？',exact:true});
    await suggestion.waitFor();
    const conflict=suggestion.locator('..');
    assert.match(await conflict.innerText(), /表单当前值\s+浅灰色/);
    assert.match(await conflict.innerText(), /AI 建议值\s+米白色/);
    const capacity = page.getByRole('region', { name: '资料冲突' });
    await capacity.getByRole('heading', { name: '容量是 400 mL 还是 500 mL？' }).waitFor();
    assert.equal(await page.getByLabel('容量是多少？', { exact: true }).count(), 0);
    const briefInput = page.getByRole('textbox', { name: '商品名称', exact: true });
    await briefInput.fill('手工核对的陶瓷杯');
    await capacity.getByRole('button', { name: '采用 400 mL', exact: true }).click();
    await capacity.getByRole('button', { name: '查看资料图 2 · 容量', exact: true }).click();
    const sourceDialog = page.getByRole('dialog', { name: '核对原图 · 容量' });
    assert.match(await sourceDialog.getByRole('combobox').locator('option:checked').textContent(), /资料图 2/);
    const originalPhoto = sourceDialog.getByRole('img', { name: '资料图 2' });
    await until(() => originalPhoto.evaluate(img => img.complete && img.naturalWidth > 0), 'source image loaded');
    await sourceDialog.getByRole('button', { name: '放大原图' }).click();
    const bounds = await originalPhoto.boundingBox();
    assert.ok(bounds.width >= 1200);
    await page.mouse.move(bounds.x + 100, bounds.y + 50);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 420, bounds.y + 320, { steps: 5 });
    await page.mouse.up();
    await sourceDialog.getByRole('button', { name: '识别框选区域' }).click();
    await sourceDialog.getByRole('button', { name: '采用局部识别结果' }).waitFor();
    await sourceDialog.getByText('用数字调整选区', { exact: true }).click();
    await sourceDialog.getByLabel('左边距 %').fill('12');
    await sourceDialog.getByText('当前选区待识别。', { exact: true }).waitFor();
    assert.equal(await sourceDialog.getByRole('button', { name: '采用局部识别结果' }).count(), 0);
    await sourceDialog.getByRole('button', { name: '返回上次识别选区' }).click();
    await sourceDialog.getByRole('button', { name: '采用局部识别结果' }).waitFor();
    await sourceDialog.getByRole('button', { name: '关闭原图' }).click();
    assert.equal(await capacity.getByLabel('确认值').inputValue(), '400 mL');
    assert.equal(await finish.inputValue(), '浅灰色');
    await page.getByText('资料草稿已保存在此浏览器，确认后才用于策划。', { exact: true }).waitFor();
    const draftKey = await page.evaluate(() => Object.keys(localStorage).find(key => key.startsWith('mxpage:detail-facts:v1:')));
    assert.ok(draftKey);
    await page.reload();
    await page.getByRole('region', { name: '最近一次局部识别' }).getByText('500 mL', { exact: true }).waitFor();
    await page.getByText('资料草稿已保存在此浏览器，确认后才用于策划。', { exact: true }).waitFor();
    assert.equal(await briefInput.inputValue(), '手工核对的陶瓷杯');
    assert.equal(await finish.inputValue(), '浅灰色');
    assert.equal(await capacity.getByLabel('确认值').inputValue(), '400 mL');
    await capacity.getByRole('button', { name: '采用 500 mL', exact: true }).click();
    assert.equal(await capacity.getByLabel('确认值').inputValue(), '500 mL');
    await page.getByRole('button',{name:'采用建议 · 杯柄外观',exact:true}).click();
    assert.equal(await finish.inputValue(), '浅灰色');
    await page.getByRole('button',{name:'确认资料，准备多视图与提示词',exact:true}).click();
    await page.waitForURL(`**/projects/${project.id}/flow/preview`);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), draftKey), null);
    await until(()=>calls.filter(c=>c.kind==='IDENTITY').length===1,'identity dispatched');
    assert.equal(calls.filter(c=>c.kind==='STRATEGY').length,0);
    await until(()=>pending.length===1,'identity response ready');pending.shift()();
    const confirmCard=page.getByRole('button',{name:'外观无误，生成整套提示词',exact:true});await confirmCard.waitFor();
    await until(()=>confirmCard.isEnabled(),'card image loaded');
    await page.screenshot({path:`${output}/01-identity.png`});
    await page.reload();await confirmCard.click();
    await page.waitForURL(`**/projects/${project.id}/flow/preview`);
    const panel = page.getByRole('region', { name: '生成前提示词确认' });
    await panel.waitFor();
    const run = await db.detailRun.findFirstOrThrow({ where: { projectId: project.id } });
    assert.equal(run.status, 'WAITING_PROMPTS');
    assert.equal(run.checkpoint.brief.facts.find(fact => fact.label === '容量').value, '500 mL');
    assert.match(run.checkpoint.brief.facts.find(fact => fact.id === 'answer-finish').sourceId, /^user:/);
    assert.equal(calls.filter(call => call.kind === 'IMAGE').length, 0);
    const hero = page.getByRole('textbox', { name: '第 1 页完整提示词', exact: true });
    const advanced = panel.getByText('高级 · 完整提示词', { exact: true }).filter({ visible: true });
    await advanced.click();
    const original = await hero.inputValue();
    assert.equal(original, run.checkpoint.promptReview.pages[0].prompt);
    assert.ok(original.includes('Japanese（ja-JP）'));
    assert.ok(!original.includes('全部中文文案'));
    await panel.getByRole('heading', { name: '策划分镜总览' }).waitFor();
    const proofIndex = run.checkpoint.samples.indexes[0] === 1 ? 2 : 1;
    const proof = run.checkpoint.promptReview.pages[proofIndex];
    const picker = panel.getByRole('combobox', { name: '风格样图页' });
    await picker.click();
    await page.getByRole('option', { name: `第 ${proofIndex + 1} 页 · ${proof.title}`, exact: true }).click();
    await panel.screenshot({ path: `${output}/02-hero-prompt.png` });
    const outline=panel.getByRole('navigation',{name:'逐页目录'});
    assert.equal(await outline.getByRole('button').count(),3);
    await outline.getByRole('button').nth(1).click();
    await advanced.click();
    assert.equal(await page.getByRole('textbox', { name: '第 2 页完整提示词', exact: true }).inputValue(), run.checkpoint.promptReview.pages[1].prompt);
    await panel.screenshot({ path: `${output}/03-detail-prompt.png` });
    await outline.getByRole('button').first().click();
    const heroTitle = panel.getByRole('textbox', { name: '标题', exact: true });
    await heroTitle.fill('餐桌上的日常一杯');
    const promptWithEditedCopy = await hero.inputValue();
    assert.match(promptWithEditedCopy, /headline：餐桌上的日常一杯/);
    const edited = `用户修改要求：主图改为浅灰桌面，保持杯子的外观。\n\n${promptWithEditedCopy.replaceAll('暖白背景', '浅灰桌面背景')}`;
    await hero.fill(edited);
    await outline.getByRole('button').nth(proofIndex).click();
    await panel.getByRole('textbox', { name: '标题', exact: true }).fill('从杯口看到杯柄');
    await panel.getByText('有未保存的修改；确认时会一并保存', { exact: true }).waitFor();
    await panel.screenshot({ path: `${output}/04-edited.png` });
    await page.getByRole('button', { name: '保存修改', exact: true }).click();
    await panel.getByText('已保存，尚未开始生图', { exact: true }).waitFor();
    await page.reload(); await panel.waitFor();
    assert.equal(await heroTitle.inputValue(), '餐桌上的日常一杯');
    await advanced.click();
    assert.equal(await hero.inputValue(), edited);
    assert.ok((await picker.innerText()).includes(proof.title));
    assert.equal(calls.filter(call => call.kind === 'IMAGE').length, 0);
    await panel.screenshot({ path: `${output}/05-reload-preserved.png` });

    const progressUrl = `${baseUrl}/api/projects/${project.id}/detail-runs/${run.id}?view=flow`;
    const compact = await (await page.request.get(progressUrl)).json();
    assert.equal(compact.data.run.status, 'WAITING_PROMPTS');
    assert.ok(!('requestTimings' in compact.data.run.checkpoint));
    assert.ok(compact.data.project.sections.length > 0);
    assert.ok(compact.data.project.sections.every(section => !('versions' in section) && !('visualPrompt' in section)));
    assert.ok(!('tasks' in compact.data.project));
    const pollRequests = [];
    page.on('request', request => {
      if (request.url() === progressUrl) pollRequests.push(request);
    });
    const setVisibility = state => page.evaluate(value => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
    await setVisibility('hidden');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const hiddenReads = pollRequests.length;
    let stalePoll, releasePoll;
    const delayed = new Promise(resolve => { releasePoll = resolve; });
    await page.route(progressUrl, async route => {
      if (stalePoll) return route.continue();
      stalePoll = route.request();
      await delayed;
      await route.fulfill({ json: compact }).catch(() => {});
    });
    assert.equal(pollRequests.length, hiddenReads);
    await setVisibility('visible');
    await until(() => Boolean(stalePoll), 'refresh on becoming visible');
    const staleResponse = page.waitForEvent('requestfailed', { predicate: request => request === stalePoll });
    await page.getByRole('button', { name: '确认提示词，生成一张风格图', exact: true }).click();
    releasePoll();
    await staleResponse;
    await page.unroute(progressUrl);
    await until(() => calls.filter(call => call.kind === 'IMAGE').length === 1, 'first image request');
    await until(() => panel.count().then(count => count === 0), 'approval panel closed');
    await page.waitForURL(`**/projects/${project.id}/flow/style`);
    await page.screenshot({ path: `${output}/06-generating.png` });
    await until(()=>pending.length===1,'style response ready');pending.shift()();
    // Multipart encoding standardizes line endings to CRLF; compare the text content.
    const prompts = calls.filter(call => call.kind === 'IMAGE').map(call => call.prompt.replaceAll('\r\n', '\n'));
    const approved = (await db.detailRun.findUniqueOrThrow({ where: { id: run.id } })).checkpoint;
    assert.match(prompts[0], /headline：从杯口看到杯柄/);
    assert.ok(prompts[0].startsWith(approved.promptReview.pages[proofIndex].prompt));
    assert.equal(approved.promptReview.pages[0].prompt, edited);
    assert.equal(approved.directions[proofIndex].copyBlocks[0].text, '从杯口看到杯柄');
    assert.equal(approved.brief.facts.find(item => item.id === 'answer-finish').value, '浅灰色');
    while (pending.length) pending.shift()();
    await until(async () => (await db.detailRun.findUniqueOrThrow({ where: { id: run.id } })).status === 'WAITING_SAMPLE_APPROVAL', 'sample approval gate');
    await page.reload();
    const approveSample = page.getByRole('button',{name:'确认样图，生成剩余 2 张',exact:true});
    await approveSample.waitFor();
    const sampleReview = page.getByRole('region', { name: '风格图确认' });
    await sampleReview.locator('aside').getByText('从杯口看到杯柄', { exact: true }).waitFor();
    const enlarge = sampleReview.getByRole('button', { name: /放大样图/ });
    await enlarge.click();
    const comparison = page.getByRole('dialog', { name: /样图对照/ });
    await comparison.getByRole('img', { name: '对照商品原图' }).waitFor();
    await comparison.getByRole('button', { name: '查看原尺寸' }).click();
    await comparison.getByRole('button', { name: '适应窗口' }).waitFor();
    await page.screenshot({path:`${output}/07-sample-comparison.png`});
    await page.keyboard.press('Escape');
    await comparison.waitFor({ state: 'hidden' });
    await page.screenshot({path:`${output}/07-sample-approval.png`});
    assert.equal(calls.filter(call=>call.kind==='IMAGE').length,1);
    await page.getByLabel('需要调整的地方').fill('增加局部说明，背景更温暖，不改变杯柄');
    await page.getByRole('button',{name:'按意见修改风格图（可能收费）',exact:true}).click();
    await until(()=>calls.filter(call=>call.kind==='IMAGE').length===2 && pending.length===1,'revised style');pending.shift()();
    await until(async()=>(await db.detailRun.findUniqueOrThrow({where:{id:run.id}})).status==='WAITING_SAMPLE_APPROVAL','new style approval');
    const revisedProgress = await (await page.request.get(progressUrl)).json();
    const historicalSample = revisedProgress.data.run.checkpoint.history[0].images[0];
    assert.ok(!('promptReview' in revisedProgress.data.run.checkpoint.history[0]));
    assert.ok(revisedProgress.data.project.assets.some(asset => asset.id === historicalSample.assetId && asset.url));
    await approveSample.click();
    await page.waitForURL(`**/projects/${project.id}/flow/results`);
    await until(()=>calls.filter(call=>call.kind==='IMAGE').length===4 && pending.length===2,'remaining images after approval');
    assert.ok(calls.some(call=>call.kind==='IMAGE' && call.prompt.replaceAll('\r\n','\n').startsWith(edited)));
    await page.screenshot({path:`${output}/08-remaining-generation.png`});
    while(pending.length)pending.shift()();
    await until(async () => (await db.detailRun.findUniqueOrThrow({ where: { id: run.id } })).status === 'COMPLETED', 'complete workflow');
    await page.waitForURL(`**/projects/${project.id}/flow/results`);
    await page.reload();
    await page.getByRole('link', { name: '下载已生成图片 ZIP', exact: true }).waitFor();
    await until(() => page.locator('main img').evaluateAll(images => images.length >= 2 && images.every(image => image.complete && image.naturalWidth > 0)), 'result images');
    const phone=page.getByRole('region',{name:'手机商品页预览',exact:true});
    await phone.waitFor();
    await page.screenshot({path:`${output}/09-result-phone.png`});
    assert.equal(await page.getByRole('button',{name:'手机预览',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await phone.getByTestId('phone-mockup-overlay').count(),1);
    assert.equal(await phone.getByTestId('phone-detail-images').locator('button').count(),2);
    await phone.getByRole('button',{name:/选择详情图：/}).first().click();
    const editRoute = '**/api/projects/*/sections/*/edit';
    let editedSection;
    await page.route(editRoute,async route=>{
      editedSection=route.request().url().split('/').at(-2);
      assert.deepEqual(route.request().postDataJSON(),{editMode:'repaint',instruction:'调亮背景'});
      await route.fulfill({json:{success:true,data:{}}});
    });
    await page.getByLabel('描述想调整的内容').fill('调亮背景');
    await page.getByRole('button',{name:'按要求修改',exact:true}).click();
    await page.getByText('修改请求已提交。',{exact:true}).waitFor();
    assert.equal(editedSection,run.checkpoint.promptReview.pages.find(p=>p.kind==='DETAIL').sectionId);
    await page.unroute(editRoute);
    await page.getByRole('button',{name:'放大当前图片',exact:true}).click();
    await page.getByRole('dialog').waitFor();
    assert.ok(await page.getByRole('dialog').getByRole('link',{name:'下载此图',exact:true}).getAttribute('href'));
    await page.getByRole('button',{name:'关闭原图',exact:true}).click();
    await page.getByRole('button',{name:'图片列表',exact:true}).click();
    assert.equal(await page.getByRole('link',{name:'下载此图',exact:true}).count(),3);
    await page.getByRole('button',{name:'手机预览',exact:true}).click();
    await page.getByRole('combobox',{name:'预览外观',exact:true}).click();
    await page.getByRole('option',{name:'通用 · 纯图片预览',exact:true}).click();
    await phone.getByRole('button',{name:'查看详情',exact:true}).click();
    assert.equal(await phone.getByTestId('phone-detail-images').locator('button').count(),2);
    await page.getByRole('combobox',{name:'预览外观',exact:true}).click();
    await page.getByRole('option',{name:'淘宝 · 参考界面',exact:true}).click();
    await page.getByRole('region', { name: '详情页生成工作区', exact: true }).screenshot({ path: `${output}/07-completed.png` });
    await page.getByRole('link', { name: '下载详情长图', exact: true }).waitFor();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('link', { name: '下载已生成图片 ZIP', exact: true }).click();
    const download = await downloadPromise;
    await download.saveAs(`${output}/result-images.zip`);
    assert.equal(await download.failure(), null);
    const longPromise=page.waitForEvent('download');
    await page.getByRole('link',{name:'下载详情长图',exact:true}).click();
    const longDownload=await longPromise;await longDownload.saveAs(`${output}/detail-long-image.png`);assert.equal(await longDownload.failure(),null);
    assert.equal(await page.getByRole('navigation',{name:'详情页生成步骤'}).getByText('导出成品').count(),1);
    assert.deepEqual(errors, []);
    assert.equal(await db.detailRun.count({ where: { projectId: project.id } }), 1);
    assert.equal(submissions.length, 1);
    assert.equal(calls.filter(call => call.kind === 'IMAGE').length, 4);
    assert.equal(calls.filter(call => call.kind === 'IDENTITY').length, 1);
    assert.equal(calls.filter(call => call.kind === 'BRIEF').length, 1);
    assert.equal(calls.filter(call => call.kind === 'STRATEGY').length, 1);
    assert.equal(calls.filter(call => call.kind === 'DIRECTION').length, 1);
    assert.equal(calls.filter(call => call.kind === 'FEEDBACK').length, 1);
    assert.equal(calls.filter(call => call.kind === 'SUPPLEMENT').length, 1);
    assert.equal(calls.filter(call => call.kind === 'SOURCE_READ').length, 1);
    const finalRun=await db.detailRun.findUniqueOrThrow({where:{id:run.id}});
    assert.ok(finalRun.checkpoint.images.every(image=>image.assetId===image.rawAssetId));
    assert.ok(calls.filter(call=>call.kind==='IMAGE').every(call=>!call.prompt.includes('fontSize')&&!call.prompt.includes('无新增文字底图')));
    assert.equal(calls.filter(call => ['IMAGE_REVIEW', 'SET_REVIEW'].includes(call.kind)).length, 0);
    assert.equal(await page.getByRole('region', { name: '设计检查', exact: true }).count(), 0);
    assert.equal(await page.getByText('质量检查耗时', { exact: true }).count(), 0);
    const batchId = 'e9e03eb1-ea78-499b-afc5-812ea1271740';
    await db.detailRun.update({ where: { id: run.id }, data: { input: { ...finalRun.input, idempotencyKey: `batch:${batchId}` } } });
    const items = [
      { projectId: project.id, name: '待核对的杯子', status: 'WAITING_INPUT', images: [] },
      { projectId: 'another-product', name: '待校样的杯子', status: 'WAITING_SAMPLE_APPROVAL', images: [] },
    ];
    await context.route(`**/api/detail-batches/${batchId}`, route => route.fulfill({ json: { success: true, data: { id: batchId, status: 'WAITING_SAMPLE_APPROVAL', items } } }));
    await page.goto(`${baseUrl}/?batch=${batchId}`);
    const todos = page.getByRole('region', { name: '批量待办' });
    await todos.getByRole('heading', { name: '待核对资料（1）' }).waitFor();
    await todos.getByRole('heading', { name: '待确认样图（1）' }).waitFor();
    await todos.getByRole('link', { name: '处理下一个' }).click();
    await page.waitForURL(`**/projects/${project.id}/flow/results`);
    await page.route('**/projects/another-product/editor', route => route.fulfill({ contentType: 'text/html', body: '<main>下一件商品</main>' }));
    await page.getByRole('navigation', { name: '批次导航' }).getByRole('button', { name: '处理下一个' }).click();
    await page.waitForURL('**/projects/another-product/editor');
    const result = { status: 'PASS', isolated: true, paidRequests: 0, initialStyleImages:1, feedbackRevisions:1, remainingImagesAfterSampleApproval:2, generatedTextByImageModel:true, exactEditedPromptSent: true, draftSurvivedReload: true, finalStatus: 'COMPLETED', zipDownloaded: true, longImageDownloaded:true, errors, calls: calls.map(({ kind, model }) => ({ kind, model })), screenshots: fs.readdirSync(output).filter(name => name.endsWith('.png')) };
    fs.writeFileSync(`${output}/results.json`, JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  } finally { await context.close(); }
};
