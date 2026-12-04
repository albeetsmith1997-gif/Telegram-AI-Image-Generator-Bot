import { Bot, InlineKeyboard, InputFile } from "grammy";
import "dotenv/config";
import fs from "node:fs/promises";

const token = process.env.BOT_TOKEN;
const adminId = Number(process.env.ADMIN_ID || 0);
const bot = new Bot(token);
const DATA_FILE = "./data.json";
const FREE_DAILY_LIMIT = Number(process.env.FREE_DAILY_LIMIT || 3);
const IMAGE_TIMEOUT_MS = 120000;

if (!token) throw new Error("BOT_TOKEN is missing in .env");
if (!adminId) console.warn("ADMIN_ID is not set. Admin approval commands will be unavailable.");

let db = { users: {}, payments: {} };
try { db = JSON.parse(await fs.readFile(DATA_FILE, "utf8")); } catch {}
async function save() { await fs.writeFile(DATA_FILE, JSON.stringify(db, null, 2)); }
function today() { return new Date().toISOString().slice(0, 10); }
function userFor(id) {
  const key = String(id);
  db.users[key] ??= { credits: 0, premiumUntil: 0, usedDate: today(), used: 0 };
  const u = db.users[key];
  if (u.usedDate !== today()) { u.usedDate = today(); u.used = 0; }
  return u;
}
function isPremium(u) { return u.premiumUntil > Date.now(); }
function canGenerate(u) { return isPremium(u) || u.credits > 0 || u.used < FREE_DAILY_LIMIT; }
function spend(u) {
  if (isPremium(u)) return;
  if (u.credits > 0) u.credits--;
  else u.used++;
}
function menu() {
  return new InlineKeyboard()
    .text("🎨 ছবি তৈরি", "make").row()
    .text("💳 প্যাকেজ ও পেমেন্ট", "plans")
    .text("👤 আমার অ্যাকাউন্ট", "account").row()
    .text("ℹ️ সাহায্য", "help");
}
bot.command("start", async ctx => {
  userFor(ctx.from.id); await save();
  await ctx.reply("স্বাগতম! 🎨\\nআমাকে ছবির বর্ণনা (prompt) পাঠান, আমি ছবি তৈরি করার চেষ্টা করব।", { reply_markup: menu() });
});
bot.command("help", ctx => ctx.reply("একটি ছবির বর্ণনা লিখে পাঠান। উদাহরণ: cinematic portrait of a Bengal tiger in a misty forest.\\n\\nFree: প্রতিদিন সীমিত ছবি। প্যাকেজ কিনতে /plans লিখুন।"));
bot.command("plans", ctx => showPlans(ctx));
bot.command("account", async ctx => {
  const u = userFor(ctx.from.id); await save();
  ctx.reply(`আপনার হিসাব\\nআজ ফ্রি ব্যবহার: ${u.used}/${FREE_DAILY_LIMIT}\\nক্রেডিট: ${u.credits}\\nPremium: ${isPremium(u) ? "সক্রিয়" : "নেই"}`);
});
bot.callbackQuery("make", async ctx => { await ctx.answerCallbackQuery(); await ctx.reply("কেমন ছবি বানাতে চান? বিস্তারিত বর্ণনা লিখে পাঠান।"); });
bot.callbackQuery("plans", async ctx => { await ctx.answerCallbackQuery(); await showPlans(ctx); });
bot.callbackQuery("account", async ctx => {
  await ctx.answerCallbackQuery(); const u = userFor(ctx.from.id);
  await ctx.reply(`আজ ফ্রি ব্যবহার: ${u.used}/${FREE_DAILY_LIMIT}\\nক্রেডিট: ${u.credits}\\nPremium: ${isPremium(u) ? "সক্রিয়" : "নেই"}`);
});
bot.callbackQuery("help", async ctx => { await ctx.answerCallbackQuery(); await ctx.reply("ছবি তৈরি করতে আপনার prompt পাঠান। প্যাকেজ দেখতে /plans লিখুন।"); });

async function showPlans(ctx) {
  const kb = new InlineKeyboard()
    .text("৫০ ক্রেডিট — ৳৫০", "buy_50").row()
    .text("১২০ ক্রেডিট — ৳১০০", "buy_100").row()
    .text("৩০০ ক্রেডিট — ৳২০০", "buy_200").row()
    .text("⭐ Telegram Stars", "stars_info");
  await ctx.reply("প্যাকেজ বেছে নিন। পেমেন্ট আপাতত bKash/Nagad ম্যানুয়াল যাচাইয়ের মাধ্যমে; Telegram Stars-ও সেটআপ করা যাবে।", { reply_markup: kb });
}
const packages = { buy_50: { amount: 50, credits: 50 }, buy_100: { amount: 100, credits: 120 }, buy_200: { amount: 200, credits: 300 } };
bot.callbackQuery(/^buy_(50|100|200)$/, async ctx => {
  const p = packages[ctx.callbackQuery.data];
  const id = `P${Date.now()}${ctx.from.id}`;
  db.payments[id] = { userId: ctx.from.id, ...p, status: "pending", createdAt: new Date().toISOString() };
  await save(); await ctx.answerCallbackQuery();
  const payText = `অর্ডার: ${id}\\nপরিমাণ: ৳${p.amount}\\nক্রেডিট: ${p.credits}\\n\\nbKash/Nagad নম্বর: ${process.env.PAYMENT_NUMBER || "এখনো সেট করা হয়নি"}\\nSend Money করার পর TrxID লিখে /paid ${id} TRXID পাঠান।`;
  await ctx.reply(payText);
});
bot.callbackQuery("stars_info", async ctx => {
  await ctx.answerCallbackQuery();
  await ctx.reply("Telegram Stars দিয়ে ডিজিটাল পণ্য বিক্রির জন্য BotFather/payment configuration ও Stars invoice flow আলাদাভাবে সক্রিয় করতে হবে। এই প্রাথমিক সংস্করণে Stars checkout এখনো চালু নয়।");
});
bot.command("paid", async ctx => {
  const parts = ctx.message.text.trim().split(/\s+/);
  const id = parts[1], trx = parts[2];
  const p = db.payments[id];
  if (!p || p.userId !== ctx.from.id || p.status !== "pending" || !trx) return ctx.reply("সঠিক অর্ডার ID ও TrxID দিন: /paid ORDER_ID TRXID");
  p.trxId = trx; p.status = "review";
  await save();
  await ctx.reply("পেমেন্ট তথ্য জমা হয়েছে। অ্যাডমিন যাচাই করে ক্রেডিট যোগ করবেন।");
  if (adminId) await bot.api.sendMessage(adminId, `পেমেন্ট যাচাই করুন\\nOrder: ${id}\\nUser: ${p.userId}\\nAmount: ৳${p.amount}\\nTrxID: ${trx}\\nApprove: /approve ${id}`);
});
bot.command("approve", async ctx => {
  if (ctx.from.id !== adminId) return ctx.reply("শুধু অ্যাডমিন এই কমান্ড ব্যবহার করতে পারবেন।");
  const id = ctx.message.text.trim().split(/\s+/)[1], p = db.payments[id];
  if (!p || p.status !== "review") return ctx.reply("এই অর্ডারটি যাচাইয়ের অপেক্ষায় নেই।");
  const u = userFor(p.userId); u.credits += p.credits; p.status = "approved";
  await save(); await ctx.reply(`সফল! ${p.credits} ক্রেডিট যোগ হয়েছে।`);
  await bot.api.sendMessage(p.userId, `আপনার পেমেন্ট অনুমোদিত হয়েছে! 🎉 ${p.credits} ক্রেডিট যোগ হয়েছে।`);
});

bot.on("message:text", async ctx => {
  const prompt = ctx.message.text.trim();
  if (prompt.startsWith("/")) return;
  if (prompt.length < 3) return ctx.reply("আরও বিস্তারিত prompt লিখুন।");
  if (prompt.length > 700) return ctx.reply("Prompt ৭০০ অক্ষরের মধ্যে রাখুন।");
  const u = userFor(ctx.from.id);
  if (!canGenerate(u)) return ctx.reply("আজকের ফ্রি সীমা শেষ। /plans লিখে ক্রেডিট কিনুন।");
  await ctx.reply("⏳ ছবি তৈরি হচ্ছে, একটু অপেক্ষা করুন...");
  try {
    const safePrompt = encodeURIComponent(prompt);
    const url = `https://image.pollinations.ai/prompt/${safePrompt}?width=1024&height=1024&nologo=true`;
    const response = await fetch(url, { signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Image service returned ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length) throw new Error("Empty image response");
    spend(u); await save();
    await ctx.replyWithPhoto(new InputFile(bytes, "ai-image.jpg"), { caption: "✨ আপনার AI ছবি তৈরি হয়েছে!" });
  } catch (err) {
    console.error(err);
    await ctx.reply("দুঃখিত, এখন ছবি তৈরি করা যাচ্ছে না। কিছুক্ষণ পর আবার চেষ্টা করুন। আপনার ক্রেডিট কাটা হয়নি।");
  }
});

bot.catch(err => console.error("Bot error:", err));
bot.start();
console.log("Telegram AI Image Bot is running.");
