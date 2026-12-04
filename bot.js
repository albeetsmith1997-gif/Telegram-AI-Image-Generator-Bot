
import "dotenv/config";
import { Bot, InputFile } from "grammy";

const token = process.env.BOT_TOKEN;
const apiKey = process.env.POLLINATIONS_API_KEY;

if (!token || !apiKey) {
  throw new Error("BOT_TOKEN or POLLINATIONS_API_KEY is missing.");
}

const bot = new Bot(token);

bot.command("start", async (ctx) => {
  await ctx.reply(
    "🎨 Welcome to AI Image Generator!\n\n" +
    "Send me a text prompt and I will create an AI image.\n\n" +
    "Example:\nA beautiful village in Bangladesh at sunset."
  );
});

bot.command("help", async (ctx) => {
  await ctx.reply(
    "📌 How to use:\n\n" +
    "1. Send an image description.\n" +
    "2. Wait while AI creates your image.\n" +
    "3. Receive your generated image!\n\n" +
    "You can write prompts in Bengali or English."
  );
});

bot.on("message:text", async (ctx) => {
  const prompt = ctx.message.text.trim();

  if (prompt.startsWith("/")) return;

  if (prompt.length < 3 || prompt.length > 1000) {
    return ctx.reply("Please send a prompt between 3 and 1000 characters.");
  }

  await ctx.reply("⏳ Creating your AI image. Please wait...");

  try {
    await ctx.replyWithChatAction("upload_photo");

    const url =
      "https://gen.pollinations.ai/image/" +
      encodeURIComponent(prompt) +
      "?model=black-forest-labs/flux.1-schnell&width=1024&height=1024";

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`
      },
      signal: AbortSignal.timeout(120000)
    });

    if (!response.ok) {
      throw new Error(`Image API error: ${response.status}`);
    }

    const contentType = response.headers.get("content-type") || "";

    if (!contentType.startsWith("image/")) {
      throw new Error("The API did not return an image.");
    }

    const imageBuffer = Buffer.from(await response.arrayBuffer());

    if (imageBuffer.length > 10 * 1024 * 1024) {
      throw new Error("Image is too large for Telegram.");
    }

    await ctx.replyWithPhoto(
      new InputFile(imageBuffer, "ai-image.jpg"),
      { caption: "✨ Your AI image is ready!" }
    );

  } catch (error) {
    console.error(error);
    await ctx.reply(
      "❌ Image generation failed. Please try again later."
    );
  }
});

bot.catch((error) => {
  console.error("Bot error:", error);
});

bot.start();
console.log("AI Image Generator Bot is running!");
