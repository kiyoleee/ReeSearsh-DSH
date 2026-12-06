/** Weekly/monthly review composition from recorded facts only. */
import { expandRange, summarize } from './agenda.js';
import { describeRecurrence } from './recurrence.js';
import {
  addDays,
  endOfWeek,
  isoWeekNumber,
  monthRange,
  nowIso,
  startOfWeek,
  weekdayShort,
} from './util.js';

export const REPORT_KINDS = ['week', 'month'];

/** The calendar span a review covers, and its display title. */
export function periodFor(kind, anchor, weekStartsOn = 1) {
  const safeKind = kind === 'month' ? 'month' : 'week';
  if (safeKind === 'month') {
    const { start, end } = monthRange(anchor);
    return {
      kind: safeKind,
      start,
      end,
      title: `${anchor.slice(0, 4)} 年 ${Number(anchor.slice(5, 7))} 月`,
      label: `${start} ~ ${end}`,
    };
  }
  const start = startOfWeek(anchor, weekStartsOn);
  const end = endOfWeek(anchor, weekStartsOn);
  return {
    kind: safeKind,
    start,
    end,
    title: `${anchor.slice(0, 4)} 年第 ${isoWeekNumber(anchor)} 周`,
    label: `${start} ~ ${end}`,
  };
}

function shortDate(iso) {
  return iso.slice(5);
}

function timePrefix(item) {
  return item.time ? `${item.time} · ` : '';
}

function topicSuffix(item) {
  return item.topicName ? `（${item.topicName}）` : '';
}

function statusMark(item) {
  switch (item.status) {
    case 'done':
      return '✅ 已完成';
    case 'doing':
      return '🟡 进行中';
    case 'missed':
      return '❌ 未完成';
    case 'canceled':
      return '⤼ 已取消';
    default:
      return item.overdue ? '⚠️ 逾期未完成' : '☐ 未开始';
  }
}

function itemLine(item) {
  return `- ${statusMark(item)} · ${shortDate(item.date)} ${weekdayShort(item.date)} · ${timePrefix(item)}${item.title}${topicSuffix(item)}${item.movedTo ? `（已延期至 ${item.movedTo}）` : ''}`;
}

function noteBlock(item, indent = '  ') {
  if (!item.note) return [];
  const lines = item.note.split('\n').map((line) => `${indent}> ${line}`.trimEnd());
  return [`${indent}- 执行备注：`, ...lines];
}

function section(lines, title) {
  lines.push(`## ${title}`);
  lines.push('');
}

/** Dates in the period with neither a planned item nor a daily log. */
export function missingDates(days) {
  return days.filter((day) => day.items.length === 0 && !day.daily).map((day) => day.date);
}

/**
 * Deterministic Markdown draft. This is both the review fallback and the only
 * evidence handed to an optional model pass: every line comes from stored data.
 */
export function draftMarkdown({ period, days, stats, state, today, nextDays, plan = null, restDays = [] }) {
  const lines = [];
  const kindLabel = period.kind === 'week' ? '周报' : '月报';
  const scopeLabel = period.kind === 'week' ? '本周' : '本月';
  const nextLabel = period.kind === 'week' ? '下周' : '下月';

  lines.push(`# ${period.title} ${kindLabel}`);
  lines.push('');
  lines.push(`> 周期：${period.start} ~ ${period.end}　·　由「计划本」按任务计划、实际完成状态、执行备注与手写日报自动汇总。`);
  lines.push('> 本文只依据已记录的数据整理；未记录的进展不会被补充或推测。');
  lines.push('');

  section(lines, `一、${scopeLabel}概况`);
  lines.push(
    `- 计划任务 **${stats.total}** 项：已完成 **${stats.done}** 项、进行中 **${stats.doing}** 项、未开始 **${stats.todo}** 项、未完成 **${stats.missed}** 项、已取消 **${stats.canceled}** 项${stats.overdue ? `（其中逾期未完成 **${stats.overdue}** 项）` : ''}。`,
  );
  lines.push(`- 完成率：**${stats.rate}%**（已取消的任务不计入分母）。`);
  lines.push(`- 有执行备注的任务 **${stats.withNotes}** 项；手写日报 **${stats.dailyCount}** 篇。`);
  if (stats.byTopic.length > 0) {
    lines.push(
      `- 按课题：${stats.byTopic
        .map((topic) => `${topic.name} ${topic.done}/${topic.total}${topic.canceled ? `（取消 ${topic.canceled}）` : ''}`)
        .join('；')}。`,
    );
  }
  // The user's own period plan (if any), kept distinct from actual execution.
  if (plan) {
    const doneObjectives = plan.objectives.filter((objective) => objective.done).length;
    lines.push(`- ${scopeLabel}计划目标：${plan.goal ? plan.goal : '（只列了目标清单，未写总体目标）'}`);
    if (plan.objectives.length > 0) {
      lines.push(`- 目标清单自评完成：**${doneObjectives}/${plan.objectives.length}**（由用户在计划中勾选，不代表任务自动完成）。`);
    }
    for (const objective of plan.objectives) {
      lines.push(`  - ${objective.done ? '✅' : '☐'} ${objective.text}`);
    }
    if (plan.notes) {
      lines.push(`- 计划备注：${plan.notes.replace(/\n+/g, ' / ').slice(0, 400)}`);
    }
  } else {
    lines.push(`- ${scopeLabel}没有创建计划（计划目标与目标清单均为空）。`);
  }
  if (restDays.length > 0) {
    lines.push(`- 休息日：${restDays.join('、')}（当天不安排常规计划，因此不参与完成率统计）。`);
  }
  lines.push('');

  section(lines, '二、各课题进展（仅列实际记录）');
  const byTopic = stats.byTopic.filter((topic) => topic.total > 0 || topic.canceled > 0);
  if (byTopic.length === 0) {
    lines.push(`${scopeLabel}没有安排任何任务。`);
    lines.push('');
  }
  for (const topic of byTopic) {
    lines.push(`### ${topic.name}`);
    lines.push('');
    lines.push(`- 完成 ${topic.done}/${topic.total} 项${topic.missed ? `，未完成 ${topic.missed} 项` : ''}${topic.canceled ? `，取消 ${topic.canceled} 项` : ''}。`);
    const items = days.flatMap((day) => day.items).filter((item) => (item.topicId ?? null) === topic.topicId);
    for (const item of items) {
      if (item.status === 'canceled' && !item.note) continue;
      lines.push(itemLine(item));
      lines.push(...noteBlock(item));
    }
    lines.push('');
  }

  section(lines, '三、每日记录');
  let printedAnyDay = false;
  for (const day of days) {
    if (day.items.length === 0 && !day.daily) continue;
    printedAnyDay = true;
    lines.push(`### ${day.date} ${weekdayShort(day.date)}`);
    lines.push('');
    for (const item of day.items) {
      lines.push(itemLine(item));
      lines.push(...noteBlock(item));
    }
    if (day.daily) {
      const daily = day.daily;
      const blocks = [
        ['今日完成工作', daily.done],
        ['遇到的问题', daily.problems],
        ['研究进展', daily.progress],
        ['尚未完成', daily.unfinished],
        ['明日计划', daily.tomorrow],
        ['其他备注', daily.notes],
      ].filter(([, value]) => value);
      if (blocks.length === 0) {
        lines.push('- 日报：已创建但内容为空。');
      } else {
        lines.push('- 手写日报：');
        lines.push('');
        for (const [label, value] of blocks) {
          lines.push(`  **${label}**：`);
          for (const line of String(value).split('\n')) lines.push(`  ${line}`);
          lines.push('');
        }
      }
    }
    lines.push('');
  }
  if (!printedAnyDay) {
    lines.push(`${scopeLabel}没有任何任务或日报记录。`);
    lines.push('');
  }

  const notes = days.flatMap((day) => day.items.filter((item) => item.note));
  section(lines, '四、重要工作成果（来自任务完成记录与备注）');
  const achievements = notes.filter((item) => item.status === 'done');
  if (achievements.length === 0) {
    lines.push('没有已完成且带备注的任务记录，因此不列出成果。');
  } else {
    for (const item of achievements) {
      lines.push(itemLine(item));
      lines.push(...noteBlock(item, '  '));
    }
  }
  lines.push('');

  section(lines, '五、问题、风险与未完成事项');
  const problems = days.flatMap((day) =>
    day.items
      .filter((item) => item.note && (item.status === 'missed' || item.status === 'doing' || item.overdue))
      .map((item) => ({ date: day.date, item })),
  );
  const dailyProblems = days.filter((day) => day.daily?.problems).map((day) => ({ date: day.date, text: day.daily.problems }));
  if (problems.length === 0 && dailyProblems.length === 0) {
    lines.push('没有记录问题或未完成原因。');
  } else {
    for (const entry of problems) {
      lines.push(itemLine(entry.item));
      lines.push(...noteBlock(entry.item, '  '));
    }
    for (const entry of dailyProblems) {
      lines.push(`- ${shortDate(entry.date)} 日报记录的问题：${entry.text.replace(/\n/g, ' / ')}`);
    }
  }
  lines.push('');

  const unfinished = days.flatMap((day) => day.items).filter((item) => item.status === 'todo' || item.status === 'doing');
  section(lines, `六、${nextLabel}待办`);
  if (unfinished.length === 0) lines.push(`${scopeLabel}没有遗留未开始或进行中的任务。`);
  else for (const item of unfinished) lines.push(itemLine(item));
  const upcoming = (nextDays ?? []).flatMap((day) => day.items).filter((item) => item.status !== 'canceled');
  if (upcoming.length > 0) {
    lines.push('');
    lines.push(`**${nextLabel}已计划的常规安排（计划，不代表已完成）：**`);
    for (const item of upcoming) lines.push(`- ${shortDate(item.date)} ${weekdayShort(item.date)} · ${item.title}${topicSuffix(item)}`);
  }
  lines.push('');

  section(lines, '七、数据来源与缺失记录');
  lines.push(`- 统计范围：${period.start} ~ ${period.end}，共 ${days.length} 天。`);
  lines.push(`- 数据来源：任务实例 ${stats.total + stats.canceled} 条、执行备注 ${stats.withNotes} 条、手写日报 ${stats.dailyCount} 篇。`);
  const missing = missingDates(days);
  if (missing.length === 0) {
    lines.push('- 每天都有任务或日报记录。');
  } else {
    lines.push(`- 以下 ${missing.length} 天没有任务，也没有日报，因此没有可汇总的内容：${missing.map(shortDate).join('、')}。`);
  }
  lines.push(`- 汇总生成时间：${today ?? nowIso()}。`);
  lines.push('');

  return lines.join('\n');
}

/** Facts for one period, ready for the browser and for the model prompt. */
export function collectPeriod(state, period, today = null) {
  const days = expandRange(state, period.start, period.end, { today });
  const stats = summarize(days, today);
  const nextStart = addDays(period.end, 1);
  const nextEnd = addDays(period.end, period.kind === 'week' ? 7 : 31);
  const nextDays = expandRange(state, nextStart, nextEnd, { today, limitDays: 40 });
  const plan =
    (state.plans ?? []).find((entry) => entry.kind === period.kind && entry.start === period.start) ?? null;
  const restDays = days.filter((day) => day.rest).map((day) => day.date);
  const draft = draftMarkdown({ period, days, stats, state, today, nextDays, plan, restDays });
  return {
    period,
    days,
    stats,
    nextDays,
    plan,
    restDays,
    draft,
    missing: missingDates(days),
    dataSources: {
      period: { start: period.start, end: period.end },
      instances: stats.total + stats.canceled,
      notes: stats.withNotes,
      daily: stats.dailyCount,
      plan: plan ? plan.id : null,
      restDays,
      missingDates: missingDates(days),
    },
  };
}

const SYSTEM_PROMPT = `你是科研工作者的计划复盘助手，负责把「计划本」里的真实记录整理成周报或月报。

规则：
- 只使用给定的事实（计划目标与目标清单、任务、状态、备注、手写日报）。没有记录的内容不要编造，也不要替用户推断成果。
- 严格区分「计划」「用户自评的目标完成情况」与「任务实际完成」；未完成、取消、没有备注的事项要如实写出。
- 保留具体日期、任务名称、课题名称和数字。
- 输出中文 Markdown，不要输出代码块围栏，不要解释写作过程。
- 保留“数据来源与缺失记录”一节，不得删除。`;

export function buildPrompt({ kind, period, draft, stats }) {
  const label = kind === 'month' ? '月报' : '周报';
  return [
    { role: 'system', content: [{ type: 'text', text: SYSTEM_PROMPT }] },
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text: `请根据下面的记录，整理一份${label}。\n\n周期：${period.title}（${period.start} ~ ${period.end}）\n完成情况：计划 ${stats.total} 项，完成 ${stats.done} 项，进行中 ${stats.doing} 项，未完成 ${stats.missed} 项，取消 ${stats.canceled} 项，完成率 ${stats.rate}%。\n\n下面是唯一的事实来源（不要超出它写作）：\n\n${draft}`,
        },
      ],
    },
  ];
}

/** Strip an accidental Markdown fence from model output. */
export function cleanGenerated(text) {
  let value = String(text ?? '').trim();
  const fence = /^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i.exec(value);
  if (fence) value = fence[1].trim();
  return value;
}

export { describeRecurrence };