import "server-only";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

export const env = {
  get supabaseUrl() { return required("SUPABASE_URL"); },
  get supabaseKey() { return required("SUPABASE_PUBLISHABLE_KEY"); },
  get supabaseSecret() { return required("SUPABASE_SECRET_KEY"); },
  get openaiKey() { return process.env.OPENAI_API_KEY || null; },
  get openaiModel() { return process.env.OPENAI_MODEL || "gpt-6-luna"; },
};
