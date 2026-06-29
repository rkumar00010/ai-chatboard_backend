require('dotenv').config();
const OpenAI = require('openai');
const { GoogleGenerativeAI } = require('@google/generative-ai');

let client;

const getProvider = () => {
  const explicit = process.env.AI_PROVIDER?.trim().toLowerCase();

  if (explicit && explicit !== 'auto') {
    return explicit;
  }

  if (process.env.GEMINI_API_KEY?.trim()) return 'gemini';
  if (process.env.GROQ_API_KEY?.trim()) return 'groq';
  if (process.env.OPENAI_API_KEY?.trim()) return 'openai';

  return 'demo';
};

const getConfig = () => {
  const provider = getProvider();

  if (provider === 'demo') {
    return { provider: 'demo' };
  }

  if (provider === 'gemini') {
    if (!process.env.GEMINI_API_KEY?.trim()) {
      throw new Error(
        'GEMINI_API_KEY is not set. Get a FREE key at https://aistudio.google.com/apikey'
      );
    }
    return {
      provider: 'gemini',
      apiKey: process.env.GEMINI_API_KEY.trim(),
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    };
  }

  if (provider === 'groq') {
    if (!process.env.GROQ_API_KEY?.trim()) {
      throw new Error(
        'GROQ_API_KEY is not set. Get a FREE key at https://console.groq.com'
      );
    }
    return {
      provider: 'groq',
      apiKey: process.env.GROQ_API_KEY.trim(),
      baseURL: 'https://api.groq.com/openai/v1',
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    };
  }

  if (!process.env.OPENAI_API_KEY?.trim()) {
    throw new Error('OPENAI_API_KEY is not set in your .env file');
  }

  return {
    provider: 'openai',
    apiKey: process.env.OPENAI_API_KEY.trim(),
    baseURL: undefined,
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  };
};

const getClient = () => {
  if (!client) {
    const config = getConfig();

    if (config.provider === 'demo' || config.provider === 'gemini') {
      return config;
    }

    const openaiClient = new OpenAI({
      apiKey: config.apiKey,
      ...(config.baseURL && { baseURL: config.baseURL }),
    });
    openaiClient._model = config.model;
    openaiClient._provider = config.provider;
    client = openaiClient;
  }

  return client;
};

const generateGeminiResponse = async (messages, config) => {
  const genAI = new GoogleGenerativeAI(config.apiKey);
  const model = genAI.getGenerativeModel({ model: config.model });

  const history = messages.slice(0, -1).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const lastMessage = messages[messages.length - 1].content;
  const chat = model.startChat({ history });
  const result = await chat.sendMessage(lastMessage);

  return result.response.text();
};

const generateDemoResponse = (messages) => {
  const original = messages[messages.length - 1]?.content || '';

  return `Demo mode is ON. For real AI answers, add a FREE Gemini key:

1. Go to https://aistudio.google.com/apikey
2. Click "Create API key"
3. Paste it in .env as GEMINI_API_KEY=your_key
4. Set AI_PROVIDER=gemini
5. Restart backend (npm run dev)

Your question was: "${original}"`;
};

const generateResponse = async (messages) => {
  const ai = getClient();

  if (ai.provider === 'demo') {
    return generateDemoResponse(messages);
  }

  if (ai.provider === 'gemini') {
    return generateGeminiResponse(messages, ai);
  }

  const completion = await ai.chat.completions.create({
    model: ai._model,
    messages,
  });

  return completion.choices[0].message.content;
};

module.exports = { generateResponse };
