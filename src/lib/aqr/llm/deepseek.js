import { llamarDeepSeek } from "@/lib/llm/deepseek";

export const nombre = "deepseek";
export const disponible = Boolean(process.env.DEEPSEEK_API_KEY);

export async function llamar(args) {
  return llamarDeepSeek(args);
}
