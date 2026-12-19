const assert = require('node:assert/strict');

module.exports = async function optimization(browser, baseUrl, db) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const ok = (route, data) => route.fulfill({ json: { success: true, data } });
  const firstTopic = 'a'.repeat(20), secondTopic = 'b'.repeat(20);
  let topicMode = 'normal', releaseTopic;
  await page.route('**/api/xiaohongshu/topics?*', async route => {
    const recent = new URL(route.request().url()).searchParams.get('recent');
    if (topicMode === 'offline') return route.fulfill({ status: 503, json: { success: false } });
    if (topicMode === 'no-match') return ok(route, { topics: [] });
    if (topicMode === 'slow') await new Promise(resolve => { releaseTopic = resolve; });
    return ok(route, { topics: [recent ? { id: secondTopic, title: '旅行怎么打包', brief: '旅行怎么打包？' } : { id: firstTopic, title: '下班先做饭还是先休息', brief: '下班先做饭还是先休息？' }] });
  });
  let prepared = { status: 'idle' }, posts = 0;
  await page.route('**/api/projects/browser-copy-*', route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1);
    return ok(route, { id, sections: [{ id: 'image', title: '封面', imageUrl: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%221%22 height=%221%22/%3E' }], modelSnapshot: {
      socialPost: { title: `初稿 ${id}`, caption: '适合放在书桌旁', hashtags: ['收纳'] },
    } });
  });
  await page.route('**/api/projects/browser-copy-*/detail-runs', route => ok(route, { id: 'completed', status: 'COMPLETED', checkpoint: { images: [] } }));
  await page.route('**/api/xiaohongshu/publisher', route => {
    if (route.request().method() === 'GET') return ok(route, prepared);
    const data = route.request().postDataJSON();
    assert.equal(data.action, 'prepare', 'test must never submit a note');
    assert.equal(data.title, '亲测最好');
    posts++;
    prepared = { status: 'draft_ready', projectId: data.projectId, browserAttached: true, contentHash: 'mock-content-hash' };
    return ok(route, prepared);
  });
  const open = async id => {
    await page.goto(`${baseUrl}/xiaohongshu?project=${id}`);
    await page.getByRole('button', { name: '发布到小红书', exact: true }).click();
    return page.getByRole('dialog');
  };
  const title = () => page.getByRole('textbox', { name: '小红书发布标题' });
  let dialog = await open('browser-copy-one');
  await title().fill('亲测最好');
  await dialog.getByText(/疑似亲身体验/).waitFor();
  await dialog.getByRole('button', { name: '打开创作中心并填入内容' }).click();
  await dialog.getByRole('checkbox', { name: /我已检查/ }).check();
  assert.equal(await dialog.getByRole('button', { name: '确认发布' }).isEnabled(), true);
  dialog = await open('browser-copy-one');
  assert.equal(await title().inputValue(), '亲测最好');
  await dialog.getByRole('button', { name: '打开创作中心并填入内容' }).click();
  await dialog.getByRole('checkbox', { name: /我已检查/ }).check();
  await title().fill('书桌边的收纳盒');
  await dialog.getByRole('button', { name: '打开创作中心并填入内容' }).waitFor();
  assert.equal(await dialog.getByText(/疑似亲身体验/).count(), 0);
  dialog = await open('browser-copy-one');
  assert.equal(await title().inputValue(), '书桌边的收纳盒');
  await dialog.getByRole('button', { name: '打开创作中心并填入内容' }).waitFor();
  dialog = await open('browser-copy-two');
  assert.equal(await title().inputValue(), '初稿 browser-copy-two');
  dialog = await open('browser-copy-one');
  await dialog.getByRole('button', { name: '恢复生成初稿' }).click();
  assert.equal(await title().inputValue(), '初稿 browser-copy-one');
  assert.equal(posts, 2);

  await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  await page.getByRole('button', { name: '定时任务', exact: true }).click();
  const localTime = await page.evaluate(() => {
    const future = new Date(Date.now() + 120_000);
    return new Date(+future - future.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  await page.getByLabel('生成时间', { exact: true }).fill(localTime);
  await page.getByRole('button', { name: '预约生成', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: '保存模型密钥' }).waitFor();
  await page.evaluate(() => localStorage.setItem('mxpage:provider-credentials:v1', JSON.stringify({ apiKey: 'isolated-test-key' })));
  await page.getByRole('button', { name: '预约生成', exact: true }).click();
  await page.getByText(/生成 · .* · 等待执行/).waitFor();
  await page.reload();
  await page.getByRole('button', { name: '定时任务', exact: true }).click();
  await page.getByRole('button', { name: '取消预约', exact: true }).click();
  await page.getByText(/生成 · .* · 已取消/).waitFor();

  await page.goto(`${baseUrl}/xiaohongshu`);
  const brief = page.getByRole('textbox', { name: '创作要求' });
  await page.getByText('选题来源：百度热搜 · 下班先做饭还是先休息').waitFor();
  assert.equal(await brief.inputValue(), '下班先做饭还是先休息？');
  await page.reload();
  await page.getByText('选题来源：百度热搜 · 旅行怎么打包').waitFor();
  assert.equal(await brief.inputValue(), '旅行怎么打包？');
  await brief.fill('保留这份草稿');
  await page.getByRole('textbox', { name: '选题关键词' }).fill('旅行');
  await page.getByRole('button', { name: '搜索选题' }).click();
  const candidate = page.getByRole('button', { name: '旅行怎么打包', exact: true });
  await candidate.waitFor();
  assert.equal(await brief.inputValue(), '保留这份草稿');
  await candidate.click();
  topicMode = 'offline';
  await page.getByRole('button', { name: '换个选题' }).click();
  await page.getByText(/暂时没取到在线选题/).waitFor();
  assert.equal(await brief.inputValue(), '旅行怎么打包？');
  topicMode = 'slow';
  await page.getByRole('button', { name: '换个选题' }).click();
  await page.getByText('正在获取在线选题…').waitFor();
  await brief.fill('手动填写的选题');
  releaseTopic?.();
  assert.equal(await brief.inputValue(), '手动填写的选题');
  topicMode = 'no-match';
  await page.reload();
  const generate = page.getByRole('button', { name: '一键生成图文' });
  await page.getByText(/当前热榜没有匹配/).waitFor();
  assert.equal(await generate.isEnabled(), false, 'no hotspot and no input must not generate');
  topicMode = 'normal';
  await page.getByRole('button', { name: '换个选题' }).click();
  await page.getByText('选题来源：百度热搜 · 旅行怎么打包').waitFor();
  topicMode = 'no-match';
  await page.getByRole('textbox', { name: '选题关键词' }).fill('租房收纳');
  let fallbackDescription;
  let fallbackStarts = 0;
  await page.route('**/api/projects', route => {
    if (route.request().method() !== 'POST') return route.fallback();
    fallbackStarts++;
    fallbackDescription = route.request().postDataJSON().description;
    return route.fulfill({ status: 400, json: { success: false, error: { message: '已拦截测试请求' } } });
  });
  await page.getByRole('button', { name: '搜索选题' }).click();
  await page.getByRole('alert').filter({ hasText: '已拦截测试请求' }).waitFor();
  assert.match(fallbackDescription, /创作要求：围绕「租房收纳」/);
  assert.equal(fallbackStarts, 1);

  const project = await db.project.create({ data: { name: '任务回归样例', platform: 'general_ecommerce', style: 'test', sections: {
    create: { sectionKey: 'hero', type: 'HERO', title: '封面记录', goal: '', copy: '', visualPrompt: '', order: 0 },
  } }, include: { sections: true } });
  const sectionId = project.sections[0].id;
  await db.generationTask.create({ data: { projectId: project.id, sectionId, taskType: 'GENERATE', status: 'FAILED',
    createdAt: new Date('2025-01-01'), updatedAt: new Date('2025-01-01'), outputPayload: { imageOutcome: 'uncertain', imagePhase: 'submitted' },
  } });
  await db.generationTask.createMany({ data: Array.from({ length: 21 }, (_, i) => ({ projectId: project.id, id: `finished-browser-${i}`, status: 'SUCCESS', taskType: 'EXPORT' })) });
  await page.goto(`${baseUrl}/tasks`);
  const dashboard = page.getByRole('main');
  const row = dashboard.getByRole('row').filter({ hasText: '任务回归样例' });
  await row.waitFor();
  await dashboard.getByRole('button', { name: '查看图片调用记录' }).click();
  await dashboard.getByText('任务恢复记录', { exact: true }).waitFor();
  await dashboard.getByText(/单图处理 · 结果未确认/).waitFor();
  await dashboard.getByRole('button', { name: '已结束', exact: true }).click();
  await dashboard.getByRole('textbox', { name: '搜索任务或项目' }).fill('任务回归');
  await dashboard.getByRole('combobox', { name: '任务类型' }).selectOption('export');
  await dashboard.getByText('本页 20 项记录', { exact: true }).waitFor();
  await dashboard.getByRole('button', { name: '下一页' }).click();
  await dashboard.getByText('本页 1 项记录', { exact: true }).waitFor();
  await context.close();

  const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await desktop.goto(baseUrl);
  await desktop.getByRole('heading', { name: '上传商品素材' }).waitFor();
  await desktop.getByRole('button', { name: '批量生成', exact: true }).click();
  await desktop.getByRole('heading', { name: '批量详情页', exact: true }).waitFor();
  const paste = () => desktop.evaluate(() => {
    const clipboardData = new DataTransfer();
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));
    clipboardData.items.add(new File([png], 'clipboard.png', { type: 'image/png' }));
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  });
  await paste();
  await desktop.getByRole('button', { name: '单商品', exact: true }).click();
  await desktop.getByRole('heading', { name: '上传商品素材' }).waitFor();
  assert.equal(await desktop.getByRole('button', { name: /预览素材/ }).count(), 0);
  await desktop.locator('.workbench-proof img').last().evaluate(img => img.decode());
  await desktop.screenshot({ path: 'test-output/browser-regression/workbench-desktop.png', animations: 'disabled' });
  await paste();
  await desktop.getByRole('button', { name: /预览素材.*clipboard.png/ }).waitFor();
  await desktop.getByRole('button', { name: '批量生成', exact: true }).click();
  await desktop.getByRole('button', { name: '单商品', exact: true }).click();
  await desktop.getByRole('button', { name: /预览素材.*clipboard.png/ }).waitFor();
  await desktop.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '任务中心' }).click();
  await desktop.getByRole('heading', { name: '任务中心', exact: true }).waitFor();
  await desktop.route('**/api/xiaohongshu/topics?*', route => ok(route, { topics: [{ id: firstTopic, title: '选题示例', brief: '你买过哪些本以为会闲置，最后却每天都用的东西？' }] }));
  await desktop.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '小红书图文' }).click();
  const topicPane = desktop.locator('.xhs-topic-pane');
  await topicPane.getByRole('textbox', { name: '创作要求' }).waitFor();
  const topicBox = await topicPane.boundingBox();
  const materialsBox = await desktop.locator('.xhs-material-pane').boundingBox();
  assert.ok(topicBox && materialsBox && topicBox.x + topicBox.width <= materialsBox.x, 'desktop topic and materials should sit side by side');
  await desktop.screenshot({ path: 'test-output/browser-regression/workbench-xiaohongshu.png', animations: 'disabled', fullPage: true });
  await desktop.close();

  const mobile = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await mobile.addInitScript(() => localStorage.setItem('mxpage-theme', 'dark'));
  await mobile.route('**/api/xiaohongshu/topics?*', route => ok(route, { topics: [{ id: firstTopic, title: '选题示例', brief: '选题示例' }] }));
  await mobile.goto(baseUrl);
  const nav = mobile.getByRole('navigation', { name: '移动端主导航' });
  await nav.getByRole('link', { name: '一键详情页' }).waitFor();
  assert.equal(await mobile.locator('html').getAttribute('data-theme'), 'dark');
  const upload = await mobile.getByRole('button', { name: '选择商品图片' }).boundingBox();
  assert.ok(upload && upload.y + upload.height <= 812, 'upload action should fit in the first mobile screen');
  await mobile.screenshot({ path: 'test-output/browser-regression/workbench-mobile-dark.png', animations: 'disabled' });
  for (const name of ['详情页翻译', '小红书图文', '我的作品', '任务中心']) {
    await nav.getByRole('link', { name, exact: true }).click();
    await mobile.getByRole('heading', { name, exact: true, level: 1 }).waitFor();
    assert.equal(await nav.getByRole('link', { name, exact: true }).getAttribute('aria-current'), 'page');
    assert.equal(await mobile.locator('main').evaluate(main => main.scrollWidth <= main.clientWidth), true, name + ' overflows on mobile');
    if (name === '小红书图文') {
      const topic = await mobile.locator('.xhs-topic-pane').boundingBox();
      const materials = await mobile.locator('.xhs-material-pane').boundingBox();
      assert.ok(topic && materials && topic.y + topic.height <= materials.y, 'mobile materials should follow the topic');
      await mobile.screenshot({ path: 'test-output/browser-regression/workbench-xiaohongshu-mobile.png', animations: 'disabled', fullPage: true });
    }
  }
  await mobile.close();
};
