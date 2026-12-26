import { GoogleGenAI } from "@google/genai";

const key = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
console.log("key present:", Boolean(key), "| key length:", key ? key.length : 0, "| model:", model);
if (!key) process.exit(1);

const ai = new GoogleGenAI({ apiKey: key });
const clean = (e) => String(e?.message ?? e).split(key).join("***").slice(0, 400);

async function attempt(label, config, contents) {
  try {
    const r = await ai.models.generateContent({ model, contents, config });
    console.log(label, "OK -> text:", JSON.stringify(r.text), "| finish:", r.candidates?.[0]?.finishReason, "| usage:", JSON.stringify(r.usageMetadata));
  } catch (e) {
    console.log(label, "FAILED -> status:", e?.status ?? "?", "|", clean(e));
  }
}

await attempt("plain call", { maxOutputTokens: 200 }, "Reply with the single word OK.");
await attempt("json call ", {
  maxOutputTokens: 200,
  responseMimeType: "application/json",
  responseJsonSchema: { type: "object", properties: { answerable: { type: "boolean" }, answer: { type: "string" } }, required: ["answerable", "answer"] },
}, 'Return answerable=true and answer="ok".');

try {
  const names = [];
  const pager = await ai.models.list();
  for await (const m of pager) { if (/flash/i.test(m.name)) names.push(m.name.replace("models/", "")); if (names.length >= 15) break; }
  console.log("flash models your key can see:", names.join(", "));
} catch (e) { console.log("model list failed:", clean(e)); }
