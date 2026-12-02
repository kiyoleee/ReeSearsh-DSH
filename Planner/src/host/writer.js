/**
 * Model-backed review writing.
 *
 * Uses the profile's configured DSH LLM route (`ctx.get('llm')`), so no extra
 * API key is needed and the user's model choice is respected. When no model is
 * available the deterministic draft is returned instead.
 */
import { buildPrompt, cleanGenerated } from './reports.js';

export class ReportWriter {
  constructor(ctx, config = {}) {
    this.ctx = ctx;
    this.config = config;
    this.cached = undefined;
    this.cachedAt = 0;
  }

  async catalog() {
    const llm = this.ctx.get('llm');
    if (!llm) return { models: [], providers: [], error: 'The DSH LLM service is not mounted in this profile.' };
    const models = [];
    let providers = [];
    try {
      providers = llm.listProviders();
    } catch (error) {
      return { models: [], providers: [], error: error instanceof Error ? error.message : String(error) };
    }
    for (const provider of providers) {
      const id = typeof provider === 'string' ? provider : provider?.id;
      if (!id) continue;
      try {
        for (const model of await llm.listModels(id)) {
          models.push({ provider: id, id: model.id, name: model.name ?? model.id });
        }
      } catch {
        /* a provider that cannot list models is skipped */
      }
    }
    return { models, providers: providers.map((p) => (typeof p === 'string' ? p : p?.id)).filter(Boolean) };
  }

  async resolveModel() {
    const now = Date.now();
    if (this.cached && now - this.cachedAt < 60_000) return this.cached;
    const explicitProvider = this.config.provider;
    const explicitModel = this.config.model;
    const current = this.ctx.get('agentDefaultModel')?.currentSelection?.();
    const catalog = await this.catalog();
    if (catalog.models.length === 0) {
      throw new Error(catalog.error ?? 'No DSH model is available. Configure a model in Settings first.');
    }
    const provider = explicitProvider ?? current?.provider ?? catalog.models[0].provider;
    const model =
      (explicitModel && catalog.models.find((m) => m.provider === provider && m.id === explicitModel)?.id) ??
      (current?.model && catalog.models.find((m) => m.provider === provider && m.id === current.model)?.id) ??
      catalog.models.find((m) => m.provider === provider)?.id ??
      catalog.models[0].id;
    this.cached = { provider, model };
    this.cachedAt = now;
    return this.cached;
  }

  /** Stream a completion and return the joined text. */
  async complete({ messages, signal }) {
    const llm = this.ctx.get('llm');
    if (!llm) throw new Error('The DSH LLM service is not available in this profile.');
    const { provider, model } = await this.resolveModel();
    const maxTokens = Number(this.config.maxOutputTokens) > 0 ? Number(this.config.maxOutputTokens) : 3200;

    let content = '';
    let failure;
    for await (const chunk of llm.stream({ provider, model, messages, maxTokens, signal })) {
      if (chunk?.type === 'text') content += chunk.text;
      else if (chunk?.type === 'finish') {
        const reason = chunk.reason ?? {};
        if (reason.kind === 'error' || reason.kind === 'aborted') {
          failure = reason.failure ?? {
            code: reason.kind,
            message: reason.kind === 'aborted' ? 'Generation was cancelled' : 'Model generation failed',
          };
        }
      }
    }
    if (failure) throw new Error(failure.message ?? failure.code ?? 'Model generation failed');
    if (content.trim() === '') throw new Error('The model returned an empty answer.');
    return { text: cleanGenerated(content), model: `${provider}/${model}` };
  }
}