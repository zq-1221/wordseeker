import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import type { TranslationResult } from '../ipc/handlers';

type LLMProvider = 'openai' | 'anthropic' | 'deepseek';

const TRANSLATION_PROMPTS: Record<string, string> = {
  'zh-en': 'You are a professional simultaneous interpreter. Translate the following Chinese speech into natural, fluent English. Preserve tone and intent. Output only the translation.',
  'en-zh': '你是一名专业同声传译。将以下英语语音翻译成自然流畅的中文。保持语气和意图。只输出译文。',
  'ja-zh': '你是一名专业同声传译。将以下日语语音翻译成自然流畅的中文。保持语气和意图。只输出译文。',
  'zh-ja': 'あなたはプロの同時通訳者です。以下の中国語の音声を自然で流暢な日本語に翻訳してください。',
  'fr-en': 'You are a professional simultaneous interpreter. Translate the following French speech into natural, fluent English. Preserve tone and intent. Output only the translation.',
  'de-en': 'You are a professional simultaneous interpreter. Translate the following German speech into natural, fluent English. Preserve tone and intent. Output only the translation.',
  'ru-en': 'You are a professional simultaneous interpreter. Translate the following Russian speech into natural, fluent English. Preserve tone and intent. Output only the translation.',
  'ja-en': 'You are a professional simultaneous interpreter. Translate the following Japanese speech into natural, fluent English. Preserve tone and intent. Output only the translation.',
  'zh-fr': 'Tu es un interprète professionnel. Traduis le discours chinois suivant en français naturel et fluide. Préserve le ton et l\'intention. Ne produis que la traduction.',
  'zh-de': 'Du bist ein professioneller Simultandolmetscher. Übersetze die folgende chinesische Rede in natürliches, fließendes Deutsch. Bewahre Ton und Absicht. Gib nur die Übersetzung aus.',
  'zh-ru': 'Вы профессиональный синхронный переводчик. Переведите следующую китайскую речь на естественный, плавный русский язык. Сохраняйте тон и намерение. Выводите только перевод.',
  'en-ja': 'あなたはプロの同時通訳者です。以下の英語の音声を自然で流暢な日本語に翻訳してください。',
  'en-fr': 'You are a professional simultaneous interpreter. Translate the following English speech into natural, fluent French. Preserve tone and intent. Output only the translation.',
  'en-de': 'You are a professional simultaneous interpreter. Translate the following English speech into natural, fluent German. Preserve tone and intent. Output only the translation.',
  'en-ru': 'You are a professional simultaneous interpreter. Translate the following English speech into natural, fluent Russian. Preserve tone and intent. Output only the translation.',
};

const DEFAULT_PROMPT = 'You are a professional simultaneous interpreter. Translate the following speech into {{target}} naturally and fluently. Preserve tone and intent. Output only the translation.';
const CONTEXT_WINDOW_MAX = 5;

export class TranslationService {
  private provider: LLMProvider = 'deepseek';
  private client: OpenAI | Anthropic | null = null;
  private context: Array<{ original: string; translated: string }> = [];

  configure(provider: LLMProvider, apiKey: string, baseUrl?: string): void {
    this.provider = provider;

    if (provider === 'anthropic') {
      this.client = new Anthropic({ apiKey });
    } else {
      this.client = new OpenAI({
        apiKey,
        baseURL: baseUrl || (
          provider === 'deepseek'
            ? 'https://api.deepseek.com'
            : 'https://api.openai.com/v1'
        ),
      });
    }
  }

  async translate(text: string, sourceLang: string, targetLang: string): Promise<TranslationResult> {
    if (!this.client) {
      throw new Error('TranslationService not configured. Call configure() with an API key first.');
    }

    const systemPrompt = this.getPrompt(sourceLang, targetLang);
    const contextPrefix = this.buildContextPrefix();

    let translated = '';

    if (this.provider === 'anthropic') {
      const anthro = this.client as Anthropic;
      const msg = await anthro.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: 'user', content: `${contextPrefix}${text}` }],
      });
      translated = (msg.content[0] as { type: string; text?: string }).text ?? '';
    } else {
      const openai = this.client as OpenAI;
      const response = await openai.chat.completions.create({
        model: this.provider === 'deepseek' ? 'deepseek-chat' : 'gpt-4o',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `${contextPrefix}${text}` },
        ],
        max_tokens: 512,
        temperature: 0.1,
      });
      translated = response.choices[0]?.message?.content ?? '';
    }

    // Update context window
    this.context.push({ original: text, translated });
    if (this.context.length > CONTEXT_WINDOW_MAX) {
      this.context.shift();
    }

    return { original: text, translated: translated.trim(), sourceLang, targetLang };
  }

  async translateStream(
    text: string,
    sourceLang: string,
    targetLang: string,
    onChunk: (chunk: string) => void
  ): Promise<string> {
    if (!this.client) {
      throw new Error('TranslationService not configured. Call configure() with an API key first.');
    }

    const systemPrompt = this.getPrompt(sourceLang, targetLang);
    const contextPrefix = this.buildContextPrefix();
    let fullText = '';

    if (this.provider === 'anthropic') {
      const anthro = this.client as Anthropic;
      const stream = await anthro.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: 'user', content: `${contextPrefix}${text}` }],
        stream: true,
      });
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && (event as { delta?: { text?: string } }).delta?.text) {
          const chunk = (event as { delta: { text: string } }).delta.text;
          fullText += chunk;
          onChunk(chunk);
        }
      }
    } else {
      const openai = this.client as OpenAI;
      const stream = await openai.chat.completions.create({
        model: this.provider === 'deepseek' ? 'deepseek-chat' : 'gpt-4o',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `${contextPrefix}${text}` },
        ],
        max_tokens: 512,
        temperature: 0.1,
        stream: true,
      });
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content;
        if (delta) {
          fullText += delta;
          onChunk(delta);
        }
      }
    }

    // Update context window for translation continuity
    const translated = fullText.trim();
    this.context.push({ original: text, translated });
    if (this.context.length > CONTEXT_WINDOW_MAX) {
      this.context.shift();
    }

    return translated;
  }

  private getPrompt(sourceLang: string, targetLang: string): string {
    const key = `${sourceLang}-${targetLang}`;
    if (TRANSLATION_PROMPTS[key]) return TRANSLATION_PROMPTS[key];
    return DEFAULT_PROMPT.replace('{{target}}', targetLang);
  }

  private buildContextPrefix(): string {
    if (this.context.length === 0) return '';
    return this.context
      .map(c => `[Prev: "${c.original}" → "${c.translated}"]`)
      .join('\n') + '\n';
  }
}
