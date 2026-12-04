
import "dotenv/config";
import { Bot, InputFile } from "grammy";
import { createServer } from "node:http";

const TOKEN = process.env.BOT_TOKEN;
const API_KEY = process.env.POLLINATIONS_API_KEY;
const PORT = process.env.PORT || 10000;

if (!TOKEN || !API_KEY) {
  throw new Error("BOT_TOKEN or POLLINATIONS_API_KEY missing!");
}

const bot = new Bot(TOKEN);

// Render Web Server
const server = createServer((req, res) => {
  res.writeHead(200, {
    "Content-Type": "text/plain"
  });
  res.end("BD AI Image Generator is Running!");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});

// Start command
bot.command("start", async (ctx) => {
  await ctx.reply(
    "🎨 Welcome to BD AI Image Generator!\n\nSend me a prompt and I will create an AI image for you.\n\nExample:\nA beautiful sunset over Bangladesh"
  );
});

// Help command
bot.command("help", async (ctx) => {
  await ctx.reply("Send your image prompt in Bengali or English.");
});

// Image generation
bot.on("message:text", async (ctx) => {
  const prompt = ctx.message.text.trim();

  if (!prompt || prompt.startsWith("/")) return;

  await ctx.reply("⏳ Creating your AI image. Please wait...");

  try {
    const url =
      `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?width=1024&height=1024&model=flux`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${API_KEY}`
      },
      signal: AbortSignal.timeout(120000)
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`);
    }

    const buffer = Buffer.from(
      await response.arrayBuffer()
    );

    await ctx.replyWithPhoto(
      new InputFile(buffer, "ai-image.png"),
      {
        caption: "✨ Created by BD AI Image Generator"
      }
    );

  } catch (error) {
    console.error(error);
    await ctx.reply(
      "❌ Image generation failed. Please try again later."
    );
  }
});

// Error handling
bot.catch((err) => {
  console.error("Bot error:", err);
});

// Start bot
bot.start({
  onStart: (info) => {
    console.log(`Bot started: @${info.username}`);
  }
}).catch(console.error);
