import { llamarClaude } from "@/lib/llm/cliente";

export const nombre = "anthropic";
export const disponible = true; // proveedor por defecto — siempre disponible

export async function llamar(args) {
  return llamarClaude(args);
}
