/**
 * Demo dataset shared by the preview harness: a realistic month of work.
 * Returns plain data only (the static preview bundles the state as JSON).
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { PlannerStore } from '../../src/host/store.js';
import { addDays, todayISO } from '../../src/host/util.js';

export function createPreviewData() {
  const today = todayISO();
  const stateDir = mkdtempSync(join(tmpdir(), 'planner-preview-'));
  const store = new PlannerStore({ stateDir });
  const demoFolder = join(stateDir, 'demo-topic');
  mkdirSync(demoFolder, { recursive: true });
  const readme = '# 多模态检索增强\n\n## 课题简介\n\n研究跨模态检索与生成式重排的结合。\n\n## 研究目标\n\n- 完成检索基线\n- 设计重排模块\n- 完成消融实验\n';
  const progress = '# 当前进度\n\n## 阶段目标\n\n- [x] 数据预处理\n- [ ] 重排模块实现\n\n## 进行中的工作\n\n- 重排模块的离线评测\n\n## 待解决的问题\n\n- 长尾类目召回不足\n';
  const notes = '# 研究笔记\n\n- 检索器对中文长查询敏感\n- 负采样比例需要重调\n';
  writeFileSync(join(demoFolder, 'README.md'), readme, 'utf8');
  writeFileSync(join(demoFolder, 'progress.md'), progress, 'utf8');
  writeFileSync(join(demoFolder, 'research-notes.md'), notes, 'utf8');

  const multi = store.addTopic({
    name: '多模态检索增强',
    color: '#6d4aff',
    status: 'active',
    priority: 1,
    goal: '完成检索基线、重排模块与消融实验，投出一篇会议论文。',
    description: '研究跨模态检索与生成式重排的结合，关注中文长查询与长尾类目。',
    startDate: addDays(today, -40),
    folder: demoFolder,
  });
  store.setTopicFocus(multi.id, true);
  const survey = store.addTopic({
    name: '时序预测综述',
    color: '#12a67f',
    status: 'active',
    priority: 2,
    goal: '整理 2023–2026 年的时序基础模型进展，形成综述初稿。',
    description: '按模型结构与应用场景梳理时序基础模型。',
    startDate: addDays(today, -25),
  });
  store.setTopicFocus(survey.id, true);
  const course = store.addTopic({
    name: '图神经网络课程',
    color: '#d18a17',
    status: 'paused',
    priority: 3,
    description: '为一门研究生课程准备的 GNN 讲义。',
    startDate: addDays(today, -60),
  });
  store.addTopic({
    name: '旧项目归档',
    color: '#8a86a0',
    status: 'archived',
    priority: 3,
    startDate: addDays(today, -200),
  });

  const reading = store.addRoutine({
    title: '读文献',
    topicId: multi.id,
    recurrence: { kind: 'daily' },
    start: addDays(today, -20),
    time: '09:00',
    durationMinutes: 45,
    priority: 2,
    note: '每天至少精读一篇，记录方法与实验设置。',
  });
  store.addRoutine({
    title: '组会',
    topicId: multi.id,
    recurrence: { kind: 'weekly', weekdays: [1] },
    start: addDays(today, -30),
    time: '14:00',
    durationMinutes: 90,
    priority: 1,
  });
  store.addRoutine({
    title: '实验记录整理',
    topicId: multi.id,
    recurrence: { kind: 'weekly', weekdays: [5] },
    start: addDays(today, -30),
    time: '17:00',
    durationMinutes: 60,
    priority: 2,
  });
  store.addRoutine({
    title: '综述写作',
    topicId: survey.id,
    recurrence: { kind: 'interval', everyDays: 3 },
    start: addDays(today, -12),
    time: '10:00',
    durationMinutes: 120,
    priority: 2,
  });
  store.addRoutine({
    title: '课程讲义（已暂停）',
    topicId: course.id,
    recurrence: { kind: 'weekly', weekdays: [3] },
    start: addDays(today, -40),
    active: false,
  });

  store.addTask({ title: '跑通检索基线', date: today, topicId: multi.id, priority: 1, durationMinutes: 180 });
  store.addTask({ title: '整理消融实验表格', date: today, topicId: multi.id, priority: 3, durationMinutes: 60 });
  store.addTask({ title: '回复审稿意见', date: addDays(today, -1), topicId: multi.id, priority: 1, durationMinutes: 90 });
  store.addTask({ title: '写综述提纲', date: addDays(today, 1), topicId: survey.id, priority: 2, durationMinutes: 120 });
  store.addTask({ title: '准备组会幻灯片', date: addDays(today, 2), topicId: multi.id, priority: 2 });
  store.addTask({ title: '整理课程作业反馈', date: addDays(today, -2), topicId: course.id, priority: 3 });

  for (let offset = 1; offset <= 4; offset += 1) {
    store.setOccurrence({
      routineId: reading.id,
      date: addDays(today, -offset),
      status: offset === 3 ? 'missed' : 'done',
      note: offset === 3 ? '下午被会议占满，只读了摘要。' : `读完 ${offset + 1} 篇，记录了检索指标。`,
    });
  }
  store.setOccurrence({ routineId: reading.id, date: today, status: 'doing', note: '正在读第三篇。' });
  const review = store.state.tasks.find((task) => task.title === '回复审稿意见');
  if (review) store.setTaskStatus(review.id, 'missed', '时间不够，顺延到下周。');
  const feedback = store.state.tasks.find((task) => task.title === '整理课程作业反馈');
  if (feedback) store.setTaskStatus(feedback.id, 'done', '已整理 32 份作业。');

  store.setDaily(addDays(today, -1), {
    done: '完成检索基线的数据加载与评测脚本；复现了论文的主实验结果。',
    problems: '长尾类目的召回率仍然偏低，需要调整重排阶段的负采样。',
    progress: '重排模块的输入格式确定，开始接入离线评测。',
    unfinished: '消融实验表格还没整理。',
    tomorrow: '跑通重排模块，补齐消融表格。',
    topicIds: [multi.id],
  });
  store.setDaily(addDays(today, -3), {
    done: '读完三篇时序基础模型论文，整理成对比表。',
    progress: '综述的结构基本确定。',
    topicIds: [survey.id],
  });
  store.saveReport({
    kind: 'week',
    start: addDays(today, -10),
    end: addDays(today, -4),
    title: '上周周报',
    text: '# 上周周报\n\n## 一、本周概况\n\n- 计划任务 12 项，完成 8 项，完成率 67%。\n\n## 二、各课题进展\n\n### 多模态检索增强\n\n- 完成 6/9 项，重排模块的离线评测已跑通。\n',
    source: 'draft',
    snapshot: { stats: { total: 12, done: 8, rate: 67 }, dailyDates: [addDays(today, -9)] },
  });

  // Period plans for the current week and month.
  store.savePlan({
    kind: 'week',
    start: addDays(today, -9),
    end: addDays(today, -3),
    goal: '完成重排模块第一版，跑通离线评测并与基线对比。',
    objectives: [
      { text: '跑通重排模块的离线评测', done: true },
      { text: '整理消融实验表格', done: false },
      { text: '把对比结果写进 progress.md', done: false },
    ],
    notes: '长尾类目的负采样比例还需要再调一轮；算力只在夜间空闲。',
    topicIds: [multi.id],
  });
  store.savePlan({
    kind: 'month',
    start: `${today.slice(0, 7)}-01`,
    end: `${today.slice(0, 7)}-28`,
    goal: '本月完成投稿初稿，并把综述结构定稿。',
    objectives: [
      { text: '完成消融实验', done: false },
      { text: '写完方法与实验章节初稿', done: false },
    ],
    topicIds: [multi.id, survey.id],
  });

  const files = [
    { path: 'README.md', name: 'README.md', size: Buffer.byteLength(readme), updatedAt: new Date().toISOString(), mtimeMs: Date.now() - 7200_000 },
    { path: 'progress.md', name: 'progress.md', size: Buffer.byteLength(progress), updatedAt: new Date().toISOString(), mtimeMs: Date.now() - 3600_000 },
    { path: 'research-notes.md', name: 'research-notes.md', size: Buffer.byteLength(notes), updatedAt: new Date().toISOString(), mtimeMs: Date.now() - 600_000 },
  ];
  const topicFiles = { [multi.id]: { files, problem: null } };
  const topicFileMap = {
    [`${multi.id}:README.md`]: { path: 'README.md', name: 'README.md', text: readme, mtimeMs: files[0].mtimeMs, size: files[0].size, updatedAt: files[0].updatedAt },
    [`${multi.id}:progress.md`]: { path: 'progress.md', name: 'progress.md', text: progress, mtimeMs: files[1].mtimeMs, size: files[1].size, updatedAt: files[1].updatedAt },
    [`${multi.id}:research-notes.md`]: { path: 'research-notes.md', name: 'research-notes.md', text: notes, mtimeMs: files[2].mtimeMs, size: files[2].size, updatedAt: files[2].updatedAt },
  };

  return { today, state: store.state, topicFiles, topicFileMap };
}