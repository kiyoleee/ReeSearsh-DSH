/** Model-backed paper analysis. Uses the configured DSH LLM route, never a separate API key. */
import { truncate } from './util.js';

const SYSTEM_PROMPT = `你是一位严谨的计算机科学论文阅读助手。你的读者是正在精读论文的研究者。
规则：
1. 只根据提供的论文正文、元数据和检索到的外部信息作答；不要编造数据、实验数字或引用。
2. 区分「论文原文」与「外部检索」与「你的推断」。推断必须标注为推断。
3. 引用原文时给出章节名或可定位的短语；不要虚构页码。
4. 使用简体中文，保留必要的英文术语、方法名、数据集名和指标名。
5. 输出 Markdown。结构清楚、信息密度高，避免空话。表格只在确实更适合对比时使用。
6. 如果提供的内容不足以回答，直接说明缺什么，不要用常识补全。`;

const TASK_PROMPTS = {
  overview: `请完成「论文总览」分析：
- 研究问题与动机（1 段）
- 核心方法（用 4–6 步说明 pipeline）
- 主要贡献（3–5 条，区分方法/实验/资源贡献）
- 主要结论与适用边界
- 5 条速读要点
- 你认为最值得追问的 2 个问题
每条关键结论后用括号标注依据章节。`,
  innovation: `请完成「创新点分析」：
- 用表格对比：已有方法 / 局限 / 本文做法 / 为什么可能有效
- 提炼 3–6 个创新点，按重要性排序
- 区分「作者声称的创新」与「从方法/实验中可验证的创新」
- 指出哪些创新只是工程组合，哪些具有方法层面的新意
- 给出验证这些创新所需的关键消融或对照`,
  experiments: `请完成「实验设计分析」：
- 数据集与任务设置（规模、划分、领域）
- 基线选择是否合理
- 评价指标与主结果（尽量用表格，保留原始数字与单位）
- 消融实验覆盖了哪些设计选择
- 计算成本、实现细节与可复现性
- 威胁效度（数据泄漏、基线调参、评测偏差、统计显著性）
- 结论：实验是否足以支撑论文主张？缺口在哪里？`,
  results: `请完成「实验结果分析」：
- 最重要的 5 个数字及提升幅度
- 在哪些设置/数据集/模型规模下有效，哪些情况下失效
- 与最强基线的差异是否具有实际意义
- 结果对研究假设的支持程度
- 论文未报告但读者会关心的结果
用表格整理关键对比，并指出图表中容易误读的地方。`,
  background: `请完成「论文背景介绍」：
- 研究领域与问题背景（面向有 CS 基础但非本方向的读者）
- 作者团队与机构（仅使用提供的信息；缺失就说明缺失）
- 相关工作的技术脉络（3–5 条路线）
- 本文在脉络中的位置
- 推荐进一步阅读的 3–5 篇工作及理由
明确区分论文原文、OpenAlex/GitHub 外部信息与推断。`,
  citations: `请完成「引用文献结论归纳」：
- 从提供的引用文献中挑出与本文论点最相关的 5–8 篇
- 每篇给出：解决什么问题、主要结论、与本文的关系
- 如果只有标题没有摘要，明确标注「仅标题，无法确认结论」
- 最后总结本文建立在哪些已有结论之上、又挑战了哪些结论`,
  terms: `请生成「术语与方法步骤」：
- 8–15 个关键术语/缩写：英文、中文、本文语境定义、首次出现位置
- 方法步骤：按执行顺序列出，每步说明输入、操作、输出
- 公式/符号：解释关键符号含义（如果正文可辨认）
- 易混淆概念：指出本文与相邻领域的同名不同义术语`,
  algorithm: `请完成「算法分析」：
- 定位论文的核心算法：名字、解决的目标问题、在整体 pipeline 中的位置
- 逐步说明算法流程：每步给出输入、操作、输出，并标注对应公式或行号（伪代码/Algorithm 环境）
- 形式化：目标函数、关键约束、更新规则（用 LaTeX 行内公式）
- 复杂度：时间与空间复杂度，说明各符号含义
- 关键设计选择及替代方案：为什么这样设计，换一种做法会怎样
- 与基线的算法差异
- 局限性：算法在什么条件下会失效
只使用论文中的信息，不要补充论文未提到的步骤。`,
};

/** The algorithm task also has to return a machine-readable flow graph so the
    reader can draw a flowchart; a prose answer alone cannot drive a diagram. */
const ALGORITHM_GRAPH_INSTRUCTION = `
最后，在正文之后追加一个流程图数据块，供阅读器直接渲染。格式必须严格如下，
使用 \`\`\`json 代码块，键名固定：

\`\`\`json
{
  "title": "算法名称",
  "nodes": [
    { "id": "s1", "label": "步骤简述", "detail": "输入/输出/公式", "kind": "start" },
    { "id": "s2", "label": "步骤简述", "detail": "…", "kind": "process" },
    { "id": "d1", "label": "判断条件", "kind": "decision" },
    { "id": "e1", "label": "结束", "kind": "end" }
  ],
  "edges": [
    { "from": "s1", "to": "s2", "label": "" },
    { "from": "d1", "to": "e1", "label": "是" },
    { "from": "d1", "to": "s2", "label": "否" }
  ]
}
\`\`\`

要求：
- 节点 4–15 个，按执行顺序编号（s1 起点，e1 终点）。
- kind 只能是 start、process、decision、io、end 之一。
- 每个 decision 节点必须有至少两条出边，并给出「是/否」这类分支标签。
- 每条边的 from/to 必须是已声明的节点 id。
- 只描述论文中确实存在的步骤；论文未说明的顺序不要臆造。`;

const TASK_SECTION_HINTS = {
  overview: ['abstract', 'introduction', 'method', 'approach', 'experiment', 'evaluation', 'result', 'conclusion'],
  innovation: ['introduction', 'related', 'background', 'method', 'approach', 'discussion', 'conclusion'],
  experiments: ['method', 'experiment', 'evaluation', 'result', 'ablation', 'analysis', 'discussion'],
  results: ['experiment', 'evaluation', 'result', 'ablation', 'analysis', 'discussion', 'conclusion'],
  background: ['introduction', 'related', 'background', 'conclusion'],
  citations: ['introduction', 'related', 'background', 'discussion', 'conclusion'],
  algorithm: ['method', 'approach', 'algorithm', 'methodology', 'model', 'framework', 'implementation', 'pseudo'],
  terms: [],
};

function splitSections(fulltext) {
  if (typeof fulltext !== 'string' || fulltext.trim() === '') return [];
  const known = /^(?:abstract|introduction|related work|background|preliminaries|problem (?:setup|formulation)|method(?:ology)?|approach|model|framework|system design|experiments?|evaluation|results?|analysis|ablation(?: studies?)?|discussion|conclusion(?:s)?|limitations?|future work|references|appendix)\b/iu;
  const numbered = /^(?:\d+(?:\.\d+)*\.?\s+)([A-Z][^\n]{1,90})$/u;
  const lines = fulltext.replace(/\r\n/gu, '\n').split('\n');
  const sections = [];
  let current = { title: 'Front matter', text: '' };
  for (const rawLine of lines) {
    const line = rawLine.trim();
    const headingCandidate = /^[A-Z][A-Za-z0-9 &/,-]{2,80}$/u.test(line)
      && (known.test(line) || /^(?:\d+(?:\.\d+)*\.?\s+)/u.test(line));
    const numberedMatch = numbered.exec(line);
    const isKnown = known.test(line) && line.length < 90 && !/[.;]$/u.test(line);
    if (headingCandidate || isKnown || numberedMatch) {
      if (current.text.trim().length > 20) sections.push(current);
      current = { title: line, text: '' };
    } else {
      current.text += `${rawLine}\n`;
    }
  }
  if (current.text.trim().length > 20) sections.push(current);
  return sections;
}

function selectSections(task, sections, fulltext, maxChars) {
  if (sections.length === 0) return truncate(fulltext, maxChars);
  const hints = TASK_SECTION_HINTS[task] ?? TASK_SECTION_HINTS.overview;
  const scored = sections.map((section, index) => {
    const title = section.title.toLowerCase();
    let score = 0;
    for (const [hintIndex, hint] of hints.entries()) {
      if (title.includes(hint)) score = Math.max(score, hints.length - hintIndex + 4);
    }
    if (index === 0) score += 3;
    if (/references|bibliography|appendix/iu.test(title)) score -= 20;
    return { ...section, score, index };
  });
  scored.sort((left, right) => right.score - left.score || left.index - right.index);
  const chosen = [];
  let used = 0;
  for (const section of scored) {
    if (used >= maxChars) break;
    if (section.score <= 0 && chosen.length > 0) continue;
    const budget = Math.min(maxChars - used, Math.max(1500, Math.floor(maxChars / Math.max(2, Math.min(scored.length, 6)))));
    const text = truncate(section.text.trim(), budget);
    if (!text) continue;
    chosen.push({ title: section.title, text });
    used += text.length;
  }
  if (chosen.length === 0) return truncate(fulltext, maxChars);
  return chosen
    .sort((left, right) => sections.findIndex((section) => section.title === left.title) - sections.findIndex((section) => section.title === right.title))
    .map((section) => `\n[章节：${section.title}]\n${section.text}`)
    .join('\n');
}

function metadataBlock(detail) {
  const item = detail?.item ?? {};
  return JSON.stringify(
    {
      title: item.title,
      authors: (detail?.creators ?? []).map((creator) => creator.name),
      year: item.year,
      venue: item.publicationTitle || item.publisher || item.repository,
      doi: item.DOI,
      url: item.url,
      tags: item.tags,
      abstract: item.abstractNote,
    },
    null,
    2,
  );
}

function contextAroundQuote(fulltext, quote, maxChars) {
  if (!quote) return truncate(fulltext, maxChars);
  const normalized = fulltext.replace(/\s+/gu, ' ');
  const needle = quote.replace(/\s+/gu, ' ').trim().slice(0, 160);
  const index = needle.length >= 12 ? normalized.toLowerCase().indexOf(needle.toLowerCase()) : -1;
  if (index < 0) return truncate(fulltext, maxChars);
  const start = Math.max(0, index - Math.floor(maxChars / 3));
  return truncate(normalized.slice(start, start + maxChars), maxChars);
}

function taskPrompt(task, request, extras) {
  if (task === 'custom') return request.question?.trim() || '请对这篇论文做一个批判性阅读，指出最值得关注的三点。';
  if (task === 'explain') {
    const quote = String(request.quote ?? '').slice(0, 4000);
    return `请解释下面这段论文文字。先给通俗解释，再说明它在论文论证中的作用，并解释其中出现的术语。\n\n【选中文字】\n${quote}\n\n【论文全文上下文】\n${extras.context}`;
  }
  if (task === 'translate') {
    const quote = String(request.quote ?? '').slice(0, 6000);
    return `请翻译下面这段论文文字。要求：
1. 先给出准确、通顺的中文翻译，保留英文术语、方法名、数据集名和指标名不译（可在括号内附中文）。
2. 公式保持原样，不要把数学符号译成文字。
3. 如果原文有歧义或术语在本文有特殊含义，在翻译之后用一到两句说明。
4. 不要添加原文没有的内容。

【选中文字】
${quote}`;
  }
  const base = TASK_PROMPTS[task] ?? TASK_PROMPTS.overview;
  if (task === 'algorithm') return `${base}\n${ALGORITHM_GRAPH_INSTRUCTION}`;
  if (task === 'background' && extras.background) {
    return `${base}\n\n【外部背景检索（OpenAlex/GitHub）】\n${extras.background}`;
  }
  if (task === 'citations' && extras.citations) {
    return `${base}\n\n【引用文献检索结果】\n${extras.citations}`;
  }
  if (task === 'terms' && extras.context) {
    return `${base}\n\n【论文全文（节选）】\n${extras.context}`;
  }
  return base;
}

export class PaperAnalyzer {
  constructor(ctx, { zotero, store, research, config }) {
    this.ctx = ctx;
    this.zotero = zotero;
    this.store = store;
    this.research = research;
    this.config = config;
    this.modelCache = undefined;
    this.modelCacheTime = 0;
  }

  async providersAndModels() {
    const llm = this.ctx.get('llm');
    if (!llm) return { providers: [], models: [], error: 'The DSH LLM service is not mounted in this profile.' };
    const providers = [];
    const models = [];
    for (const provider of llm.listProviders()) {
      const id = provider.id ?? provider.provider ?? provider.name;
      if (!id) continue;
      providers.push({ id, name: provider.name ?? id });
      try {
        for (const model of await llm.listModels(id)) {
          models.push({ provider: id, id: model.id, name: model.name ?? model.id, description: model.description });
        }
      } catch {
        // A provider can be visible while its credentials are not configured.
      }
    }
    return { providers, models };
  }

  async resolveModel(requested = {}) {
    const now = Date.now();
    if (!requested.provider && !requested.model && this.modelCache && now - this.modelCacheTime < 60_000) {
      return this.modelCache;
    }
    const defaultModel = this.ctx.get('agentDefaultModel');
    const current = defaultModel?.currentSelection?.();
    const stored = this.store.state.settings ?? {};
    const provider = requested.provider
      || this.config.provider
      || stored.provider
      || current?.provider;
    const model = requested.model
      || this.config.model
      || stored.model
      || current?.model;

    const catalog = await this.providersAndModels();
    if (provider && model) {
      const resolved = { provider, model, reasoningEffort: requested.reasoningEffort ?? current?.reasoningEffort };
      this.modelCache = resolved;
      this.modelCacheTime = now;
      return resolved;
    }
    const preferredProvider = provider ?? catalog.providers[0]?.id;
    if (!preferredProvider) throw new Error('No DSH model provider is available. Configure a model in DSH Settings first.');
    const candidates = catalog.models.filter((entry) => entry.provider === preferredProvider);
    const selected = model
      ? candidates.find((entry) => entry.id === model)
      : candidates[0];
    if (!selected) {
      throw new Error(`No model is available for provider "${preferredProvider}". Configure a model in DSH Settings first.`);
    }
    const resolved = { provider: preferredProvider, model: selected.id, reasoningEffort: current?.reasoningEffort };
    this.modelCache = resolved;
    this.modelCacheTime = now;
    return resolved;
  }

  async buildPaperContext(detail, task, request) {
    const attachment = detail.attachments?.find((entry) => entry.available) ?? detail.attachments?.[0];
    let fulltext = '';
    if (attachment) {
      try {
        fulltext = (await this.zotero.fulltext(attachment.key)).content;
      } catch {
        fulltext = '';
      }
    }
    if (!fulltext.trim()) fulltext = detail.item?.abstractNote ?? '';
    const maxChars = Number(this.config.maxPaperChars) > 0 ? Number(this.config.maxPaperChars) : 60000;
    if (task === 'explain' || task === 'translate') {
      return {
        fulltext,
        context: contextAroundQuote(fulltext, request.quote, Math.min(maxChars, 32000)),
        attachment,
      };
    }
    const sections = splitSections(fulltext);
    const context = selectSections(task, sections, fulltext, maxChars);
    return { fulltext, context, attachment, sections };
  }

  async prepareAnalysis(request) {
    const task = TASK_PROMPTS[request.task] ? request.task : ['custom', 'explain', 'translate'].includes(request.task) ? request.task : 'overview';
    const key = String(request.paperKey ?? '');
    if (!key) throw new Error('paperKey is required');
    const detail = await this.zotero.item(key);
    const model = await this.resolveModel(request);
    const { context, attachment, fulltext } = await this.buildPaperContext(detail, task, request);
    let extras = { context };
    if (task === 'background') {
      try {
        const background = await this.research.background(detail, { fulltext });
        extras.background = JSON.stringify(
          {
            authors: background.authors,
            institutions: background.institutions,
            topic: background.topic,
            keywords: background.keywords,
            related: background.related.map((work) => ({
              title: work.title,
              year: work.year,
              authors: work.authors.map((author) => author.name),
              abstract: work.abstract,
            })),
            repos: background.repos,
          },
          null,
          2,
        );
      } catch {
        extras.background = '';
      }
    }
    if (task === 'citations') {
      try {
        const citations = await this.research.citations(detail, { fulltext });
        extras.citations = JSON.stringify(
          {
            references: citations.references.map((work) => ({
              title: work.title,
              year: work.year,
              authors: work.authors?.map((author) => author.name),
              abstract: work.abstract,
              url: work.url,
            })),
            bibliography: citations.bibliography.slice(0, 30),
          },
          null,
          2,
        );
      } catch {
        extras.citations = '';
      }
    }
    const instruction = taskPrompt(task, request, extras);
    const userText = [
      `【论文元数据】\n${metadataBlock(detail)}`,
      `【论文正文节选】\n${context}`,
      instruction,
    ].join('\n\n');
    return {
      task,
      key,
      detail,
      model,
      attachment,
      messages: [
        { role: 'system', content: [{ type: 'text', text: SYSTEM_PROMPT }] },
        { role: 'user', content: [{ type: 'text', text: userText }] },
      ],
    };
  }

  /** Async generator of normalized events consumed by the SSE route. */
  async *analyze(request, signal) {
    const prepared = await this.prepareAnalysis(request);
    const llm = this.ctx.get('llm');
    if (!llm) throw new Error('The DSH LLM service is not available in this profile.');
    yield {
      type: 'start',
      provider: prepared.model.provider,
      model: prepared.model.model,
      paper: { key: prepared.key, title: prepared.detail.item.title },
    };
    let content = '';
    let failure;
    const options = {
      provider: prepared.model.provider,
      model: prepared.model.model,
      messages: prepared.messages,
      maxTokens: Number(this.config.maxOutputTokens) > 0 ? Number(this.config.maxOutputTokens) : 4096,
      signal,
    };
    if (prepared.model.reasoningEffort) options.reasoningEffort = prepared.model.reasoningEffort;
    const stream = llm.stream(options);
    for await (const chunk of stream) {
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
        content += chunk.text;
        yield { type: 'delta', text: chunk.text };
      } else if (chunk.type === 'finish') {
        const reason = chunk.reason ?? {};
        if (reason.kind === 'error' || reason.kind === 'aborted') {
          failure = reason.failure ?? { code: reason.kind, message: reason.kind === 'aborted' ? 'Generation was cancelled' : 'Model generation failed' };
        }
      }
    }
    if (failure) {
      yield { type: 'error', message: failure.message ?? failure.code ?? 'Model generation failed', code: failure.code };
      return;
    }
    if (content.trim() === '') {
      yield { type: 'error', message: 'The model returned an empty answer.', code: 'EMPTY_ANSWER' };
      return;
    }
    let saved = false;
    // Selection-scoped answers belong to the passage, not to the paper's
    // saved analysis slots.
    if (prepared.task !== 'explain' && prepared.task !== 'translate') {
      try {
        await this.store.saveAnalysis(prepared.key, prepared.task, content, `${prepared.model.provider}/${prepared.model.model}`);
        saved = true;
      } catch {
        saved = false;
      }
    }
    yield {
      type: 'done',
      content,
      saved,
      provider: prepared.model.provider,
      model: prepared.model.model,
      task: prepared.task,
    };
  }
}

export { TASK_PROMPTS, SYSTEM_PROMPT };
