const express = require('express');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const User = require('../models/User');
const Contact = require('../models/ChirpContact');
const Conversation = require('../models/ChirpConversation');
const Message = require('../models/ChirpMessage');
const Report = require('../models/ChirpReport');
const { emitConversationEvent, emitUserEvent, isOnline } = require('../services/chirpRealtime');

const router = express.Router();

const messageLimiter = rateLimit({
  windowMs: 10 * 1000,
  max: Number(process.env.CHIRP_MESSAGE_RATE_LIMIT || 20),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'You are sending messages too quickly.' },
});

router.use(authenticate);

const asId = (value) => new mongoose.Types.ObjectId(value);
const userSelect = 'username email role createdAt';

const requireConversationMember = async (conversationId, userId) => {
  const conversation = await Conversation.findOne({
    _id: conversationId,
    'members.user': userId,
    blockedBy: { $ne: userId },
  }).populate('members.user', userSelect);
  if (!conversation) {
    const error = new Error('Conversation not found');
    error.status = 404;
    throw error;
  }
  return conversation;
};

const serializeUser = (user) => ({
  _id: user._id,
  username: user.username,
  online: isOnline(user._id),
});

const serializeConversation = async (conversation, currentUserId) => {
  const lastMessage = await Message.findOne({ conversation: conversation._id, deletedAt: null })
    .sort({ createdAt: -1 })
    .populate('sender', 'username');
  return {
    _id: conversation._id,
    type: conversation.type,
    title: conversation.title,
    members: conversation.members.map((member) => ({
      user: serializeUser(member.user),
      role: member.role,
      lastReadAt: member.lastReadAt,
    })),
    unread: await Message.countDocuments({
      conversation: conversation._id,
      sender: { $ne: currentUserId },
      createdAt: { $gt: conversation.members.find((m) => String(m.user._id) === String(currentUserId))?.lastReadAt || new Date(0) },
      deletedAt: null,
    }),
    lastMessage: lastMessage && {
      _id: lastMessage._id,
      body: lastMessage.body,
      sender: lastMessage.sender?.username,
      createdAt: lastMessage.createdAt,
    },
    updatedAt: conversation.updatedAt,
  };
};

const findUserByUsername = async (username) => {
  const cleaned = String(username || '').trim();
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(cleaned)) {
    const error = new Error('Username must be 3-32 letters, numbers, dots, underscores, or hyphens.');
    error.status = 400;
    throw error;
  }
  const user = await User.findOne({ username: cleaned, isActive: true }).select(userSelect);
  if (!user) {
    const error = new Error('User not found');
    error.status = 404;
    throw error;
  }
  return user;
};

router.get('/profile', (req, res) => {
  res.json({
    profile: {
      _id: req.user._id,
      username: req.user.username,
      email: req.user.email,
      online: true,
    },
  });
});

router.get('/contacts', async (req, res) => {
  try {
    const contacts = await Contact.find({ owner: req.user._id }).populate('peer', userSelect).sort({ updatedAt: -1 });
    res.json({
      contacts: contacts.map((contact) => ({
        _id: contact._id,
        status: contact.status,
        direction: contact.direction,
        user: serializeUser(contact.peer),
        updatedAt: contact.updatedAt,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load contacts' });
  }
});

router.post('/contacts', async (req, res) => {
  try {
    const peer = await findUserByUsername(req.body?.username);
    if (String(peer._id) === String(req.user._id)) {
      return res.status(400).json({ error: 'You cannot add yourself.' });
    }

    await Contact.findOneAndUpdate(
      { owner: req.user._id, peer: peer._id },
      { status: 'pending', direction: 'outgoing' },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    await Contact.findOneAndUpdate(
      { owner: peer._id, peer: req.user._id },
      { status: 'pending', direction: 'incoming' },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const { io } = require('../server');
    if (io) emitUserEvent(io, peer._id.toString(), 'chirp:contact-request', { from: req.user.username });
    res.status(201).json({ success: true });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to add contact' });
  }
});

router.post('/contacts/:id/accept', async (req, res) => {
  try {
    const contact = await Contact.findOne({ _id: req.params.id, owner: req.user._id });
    if (!contact) return res.status(404).json({ error: 'Contact request not found' });
    await Contact.updateOne({ _id: contact._id }, { status: 'accepted' });
    await Contact.updateOne({ owner: contact.peer, peer: req.user._id }, { status: 'accepted' });
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to accept contact' });
  }
});

router.post('/contacts/:id/block', async (req, res) => {
  try {
    const contact = await Contact.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { status: 'blocked' },
      { new: true }
    );
    if (!contact) return res.status(404).json({ error: 'Contact not found' });
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to block contact' });
  }
});

router.get('/conversations', async (req, res) => {
  try {
    const conversations = await Conversation.find({ 'members.user': req.user._id, blockedBy: { $ne: req.user._id } })
      .populate('members.user', userSelect)
      .sort({ updatedAt: -1 });
    res.json({ conversations: await Promise.all(conversations.map((item) => serializeConversation(item, req.user._id))) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load conversations' });
  }
});

router.post('/conversations/direct', async (req, res) => {
  try {
    const peer = await findUserByUsername(req.body?.username);
    const ids = [req.user._id, peer._id].map(String).sort();
    let conversation = await Conversation.findOne({
      type: 'direct',
      'members.user': { $all: ids.map(asId) },
      $expr: { $eq: [{ $size: '$members' }, 2] },
    }).populate('members.user', userSelect);

    if (!conversation) {
      conversation = await Conversation.create({
        type: 'direct',
        createdBy: req.user._id,
        members: ids.map((id) => ({ user: id, role: 'member' })),
      });
      await conversation.populate('members.user', userSelect);
    }
    res.status(201).json({ conversation: await serializeConversation(conversation, req.user._id) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to open direct message' });
  }
});

router.post('/conversations/group', async (req, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    if (title.length < 2 || title.length > 80) return res.status(400).json({ error: 'Group title must be 2-80 characters.' });
    const usernames = Array.from(new Set(req.body?.usernames || [])).slice(0, 24);
    const peers = await Promise.all(usernames.map(findUserByUsername));
    const memberIds = Array.from(new Set([req.user._id.toString(), ...peers.map((user) => user._id.toString())]));
    const conversation = await Conversation.create({
      type: 'group',
      title,
      createdBy: req.user._id,
      members: memberIds.map((id) => ({ user: id, role: id === req.user._id.toString() ? 'owner' : 'member' })),
    });
    await conversation.populate('members.user', userSelect);
    res.status(201).json({ conversation: await serializeConversation(conversation, req.user._id) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to create group' });
  }
});

router.get('/conversations/:id/messages', async (req, res) => {
  try {
    await requireConversationMember(req.params.id, req.user._id);
    const messages = await Message.find({ conversation: req.params.id, deletedAt: null })
      .sort({ createdAt: -1 })
      .limit(80)
      .populate('sender', 'username');
    res.json({ messages: messages.reverse() });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to load messages' });
  }
});

router.post('/conversations/:id/messages', messageLimiter, async (req, res) => {
  try {
    const body = String(req.body?.body || '').trim();
    if (!body) return res.status(400).json({ error: 'Message cannot be empty.' });
    if (body.length > 4000) return res.status(400).json({ error: 'Message is too long.' });

    const conversation = await requireConversationMember(req.params.id, req.user._id);
    const message = await Message.create({
      conversation: conversation._id,
      sender: req.user._id,
      body,
      readBy: [{ user: req.user._id }],
    });
    conversation.updatedAt = new Date();
    await conversation.save();
    await message.populate('sender', 'username');

    const { io } = require('../server');
    if (io) emitConversationEvent(io, conversation._id.toString(), 'chirp:message', { message });
    res.status(201).json({ message });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to send message' });
  }
});

router.post('/conversations/:id/read', async (req, res) => {
  try {
    const conversation = await requireConversationMember(req.params.id, req.user._id);
    await Conversation.updateOne(
      { _id: conversation._id, 'members.user': req.user._id },
      { $set: { 'members.$.lastReadAt': new Date() } }
    );
    res.json({ success: true });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to mark read' });
  }
});

router.post('/reports', async (req, res) => {
  try {
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 5) return res.status(400).json({ error: 'Please include a short reason.' });
    const report = await Report.create({
      reporter: req.user._id,
      targetUser: req.body?.targetUser,
      conversation: req.body?.conversation,
      message: req.body?.message,
      reason,
    });
    if (req.body?.message) await Message.updateOne({ _id: req.body.message }, { $inc: { reportCount: 1 } });
    res.status(201).json({ report });
  } catch {
    res.status(500).json({ error: 'Failed to submit report' });
  }
});

module.exports = router;
