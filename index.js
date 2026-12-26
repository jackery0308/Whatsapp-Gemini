const { Client } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { GoogleGenerativeAI } = require("@google/generative-ai");
require('dotenv').config()

const client = new Client();

client.on('qr', (qr) => {
  qrcode.generate(qr, {small: true});
});

client.on('ready', () => {
  console.log('Client is ready!');
});

client.initialize();

// Set Gemini API key from environment variable
const genAI = new GoogleGenerativeAI(process.env.Gemini_API_KEY);

// Only messages starting with # are questions for the bot. Anything else is a normal chat
// and must never get an automatic reply.
client.on('message', async message => {
  const question = message.body.startsWith('#') ? message.body.slice(1).trim() : '';
  if (!question) return;
  try {
    await message.reply(await runCompletion(question));
  } catch (error) {
    console.error(error);
  }
});

async function runCompletion (message) {
  const model = genAI.getGenerativeModel({ model: process.env.GEMINI_MODEL || "gemini-flash-latest" });

  try {
    const result = await model.generateContent(message);
    const response = await result.response;

    // Check for successful generation
    if (!response.promptFeedback?.blockReason) {   // absent on a normal answer
      const text = response.text();
      console.log(text);
      return text;
    } else {
      // Handle specific error types
      if (response.promptFeedback.blockReason === "SAFETY") {
        console.error("Text blocked due to safety concerns. Please rephrase your prompt.");
        return "Your request generated content that violates safety guidelines. Please try again with a different prompt.";
      } else if (response.promptFeedback.blockReason === "MODEL_UNAVAILABLE") {
        console.error("Model unavailable. Please try again later.");
        return "The model is currently unavailable. Please try again later.";
      } else {
        // General error handling
        console.error("Generation failed", response.error);
        return `An error occurred while generating content: ${response.error.message}`;
      }
    }
  } catch (Ex) {
    console.error(Ex);
    return "Sorry, I couldn't answer that just now.";   // details stay in the console
  }
}