const Conversation = require('../models/Conversation');
const { generateResponse } = require('../services/openai');

const generateTitle = (message) => {
  const trimmed = message.trim();
  if (trimmed.length <= 40) return trimmed;
  return `${trimmed.slice(0, 40)}...`;
};

const sendMessage = async (req, res) => {
  try {
    const { conversationId, message } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ message: 'Message is required' });
    }

    let conversation;

    if (conversationId) {
      conversation = await Conversation.findOne({
        _id: conversationId,
        userId: req.user._id,
      });

      if (!conversation) {
        return res.status(404).json({ message: 'Conversation not found' });
      }
    } else {
      conversation = await Conversation.create({
        userId: req.user._id,
        title: generateTitle(message),
        messages: [],
      });
    }

    conversation.messages.push({ role: 'user', content: message.trim() });

    const chatHistory = conversation.messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));

    const aiReply = await generateResponse(chatHistory);

    conversation.messages.push({ role: 'assistant', content: aiReply });

    if (conversation.title === 'New Chat' && conversation.messages.length === 2) {
      conversation.title = generateTitle(message);
    }

    await conversation.save();

    res.json({
      conversationId: conversation._id,
      title: conversation.title,
      reply: aiReply,
      messages: conversation.messages,
    });
  } catch (error) {
    const msg = error.message || 'Something went wrong';

    if (error.status === 429 || msg.includes('quota') || msg.includes('rate limit')) {
      return res.status(429).json({
        message:
          'AI quota exceeded for this model. Try changing GEMINI_MODEL=gemini-2.5-flash in .env, or use Groq (free) at console.groq.com',
      });
    }

    res.status(500).json({ message: msg });
  }
};

const getConversations = async (req, res) => {
  try {
    const conversations = await Conversation.find({ userId: req.user._id })
      .select('_id title createdAt updatedAt')
      .sort({ updatedAt: -1 });

    res.json(
      conversations.map((conv) => ({
        id: conv._id,
        title: conv.title,
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
      }))
    );
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getConversation = async (req, res) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    res.json({
      id: conversation._id,
      title: conversation.title,
      messages: conversation.messages,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteConversation = async (req, res) => {
  try {
    const conversation = await Conversation.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    res.json({ message: 'Conversation deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createConversation = async (req, res) => {
  try {
    const conversation = await Conversation.create({
      userId: req.user._id,
      title: 'New Chat',
      messages: [],
    });

    res.status(201).json({
      id: conversation._id,
      title: conversation.title,
      messages: conversation.messages,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  sendMessage,
  getConversations,
  getConversation,
  deleteConversation,
  createConversation,
};
