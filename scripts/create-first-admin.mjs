// Creates the company and its first Admin in an empty database.
// Run: node --env-file=.env.local scripts/create-first-admin.mjs
import { randomInt } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
if (!url || !key) { console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY first. See .env.example."); process.exit(1); }

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split(/=(.*)/s).slice(0, 2)));
const rl = createInterface({ input: process.stdin, output: process.stdout });
const ask = async (key, label) => (args[key] ?? (await rl.question(`${label}: `))).trim();
const company = await ask("company", "Company name"), name = await ask("name", "Admin's full name"), email = (await ask("email", "Admin's email")).toLowerCase();
rl.close();
if (!company || !name || !/^\S+@\S+\.\S+$/.test(email)) { console.error("A company name, a full name and a valid email are all needed."); process.exit(1); }

const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const password = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join("")).join("-") + randomInt(10);
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { count, error: check } = await supabase.from("organizations").select("*", { count: "exact", head: true });
if (check) { console.error(`Could not read the database: ${check.message}\nHave the migrations been applied?`); process.exit(1); }
if (count) { console.error("A company already exists. Sign in as its Admin and add people under Members."); process.exit(1); }

const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
if (error) { console.error(`The sign-in account could not be created: ${error.message}`); process.exit(1); }
const { error: failed } = await supabase.rpc("bootstrap_company", { p_user: data.user.id, p_company: company, p_name: name });
if (failed) {
  await supabase.auth.admin.deleteUser(data.user.id);
  console.error(`The company could not be created: ${failed.message}`); process.exit(1);
}
console.log(`\n${company} is ready.\n\n  Email:               ${email}\n  Temporary password:  ${password}\n\nSign in, choose your own password, and finish the company setup.`);
