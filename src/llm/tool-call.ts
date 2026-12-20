import {
  chat,
  list,
  type Message,
  type ModelDetails,
  type ToolCall,
  type ToolSchema,
} from '@forge/llm';

const MAX_ATTEMPTS = 2;
const MAX_OUTPUT_TOKENS = 16_000;

export interface ToolRequest<T> {
  system: string;
  user: string;
  tool: ToolSchema;
  /** Validates the reply. Throw to ask the model once more. */
  parse: (toolCalls: ToolCall[]) => T;
}

/**
 * Asks the model to reply through one tool, and returns the validated result. A malformed reply is
 * retried once. Service errors, such as rate limits, are not retried here.
 */
export async function requestTool<T>({ system, user, tool, parse }: ToolRequest<T>): Promise<T> {
  const model = await chooseModel();
  const messages: Message[] = [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];

  for (let attempt = 1; ; attempt++) {
    // Tool choice stays automatic and temperature is left out: newer models reject both.
    const response = await chat({
      model,
      messages,
      tools: [tool],
      tool_choice: 'auto',
      max_completion_tokens: MAX_OUTPUT_TOKENS,
    });
    const { input_tokens: input, output_tokens: output } = response.usage ?? {};
    console.log(
      `${tool.function.name} used ${input ?? '?'} input and ${output ?? '?'} output tokens`,
    );
    try {
      return parse(response.choices.flatMap((choice) => choice.message.tool_calls ?? []));
    } catch (error) {
      if (attempt >= MAX_ATTEMPTS) throw error;
    }
  }
}

/** Returns the arguments of the named tool call, accepting objects or JSON text. */
export function toolArguments(toolCalls: ToolCall[], name: string): Record<string, unknown> {
  const call = toolCalls.find(({ function: fn }) => fn.name === name);
  if (!call) throw new Error(`The model did not reply through ${name}`);
  const raw: unknown = call.function.arguments;
  const parsed: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!isRecord(parsed))
    throw new Error(`The model replied through ${name} in an unexpected shape`);
  return parsed;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function optionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Uses PRECEDENT_MODEL if it is set, otherwise the cheapest active model. */
async function chooseModel(): Promise<string> {
  const configured = process.env.PRECEDENT_MODEL?.trim();
  if (configured) return configured;

  const price = ({ pricing }: ModelDetails) =>
    pricing.inputCreditsPerMillionTokens + pricing.outputCreditsPerMillionTokens;
  const { models } = await list();
  const [cheapest] = models
    .filter((model) => model.status === 'active')
    .sort((a, b) => price(a) - price(b));
  if (!cheapest) throw new Error('No active language model is available to this app');
  return cheapest.model;
}
