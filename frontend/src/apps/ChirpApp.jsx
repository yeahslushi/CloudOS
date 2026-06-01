import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../utils/api';
import { getChirpSocket } from '../utils/socket';
import './ChirpApp.css';

const fmtTime = (value) => value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

export default function ChirpApp() {
  const [profile, setProfile] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [contactName, setContactName] = useState('');
  const [groupTitle, setGroupTitle] = useState('');
  const [groupUsers, setGroupUsers] = useState('');
  const [status, setStatus] = useState('Loading Chirp...');
  const [typing, setTyping] = useState('');
  const listRef = useRef(null);
  const typingTimer = useRef(null);

  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation._id === activeId),
    [conversations, activeId]
  );

  const loadShell = useCallback(async () => {
    setStatus('Loading Chirp...');
    try {
      const [profileRes, contactRes, conversationRes] = await Promise.all([
        api.getChirpProfile(),
        api.getChirpContacts(),
        api.getChirpConversations(),
      ]);
      setProfile(profileRes.profile);
      setContacts(contactRes.contacts || []);
      setConversations(conversationRes.conversations || []);
      setActiveId((current) => current || conversationRes.conversations?.[0]?._id || '');
      setStatus('');
    } catch (err) {
      setStatus(err.message || 'Failed to load Chirp');
    }
  }, []);

  const loadMessages = useCallback(async (conversationId) => {
    if (!conversationId) {
      setMessages([]);
      return;
    }
    try {
      const res = await api.getChirpMessages(conversationId);
      setMessages(res.messages || []);
      await api.markChirpRead(conversationId).catch(() => {});
      getChirpSocket().emit('chirp:join', { conversationId });
    } catch (err) {
      setStatus(err.message || 'Failed to load messages');
    }
  }, []);

  useEffect(() => { loadShell(); }, [loadShell]);

  useEffect(() => {
    loadMessages(activeId);
    return () => {
      if (activeId) getChirpSocket().emit('chirp:leave', { conversationId: activeId });
    };
  }, [activeId, loadMessages]);

  useEffect(() => {
    const socket = getChirpSocket();
    const onMessage = ({ message }) => {
      if (String(message.conversation) === String(activeId)) {
        setMessages((items) => [...items, message]);
      }
      loadShell();
    };
    const onTyping = ({ conversationId, username, typing: isTyping }) => {
      if (String(conversationId) !== String(activeId)) return;
      setTyping(isTyping ? `${username} is typing...` : '');
    };
    const onPresence = ({ userId, online }) => {
      setContacts((items) => items.map((item) => item.user._id === userId ? { ...item, user: { ...item.user, online } } : item));
      setConversations((items) => items.map((conversation) => ({
        ...conversation,
        members: conversation.members.map((member) => member.user._id === userId ? { ...member, user: { ...member.user, online } } : member),
      })));
    };

    socket.on('chirp:message', onMessage);
    socket.on('chirp:typing', onTyping);
    socket.on('chirp:presence', onPresence);
    socket.on('chirp:contact-request', loadShell);
    return () => {
      socket.off('chirp:message', onMessage);
      socket.off('chirp:typing', onTyping);
      socket.off('chirp:presence', onPresence);
      socket.off('chirp:contact-request', loadShell);
    };
  }, [activeId, loadShell]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length]);

  const startDirect = async (username) => {
    if (!username.trim()) return;
    try {
      const res = await api.startChirpDirect(username.trim());
      await loadShell();
      setActiveId(res.conversation._id);
      setContactName('');
    } catch (err) {
      setStatus(err.message);
    }
  };

  const addContact = async (e) => {
    e.preventDefault();
    if (!contactName.trim()) return;
    try {
      await api.addChirpContact(contactName.trim());
      setContactName('');
      setStatus('Contact request sent.');
      await loadShell();
    } catch (err) {
      setStatus(err.message);
    }
  };

  const createGroup = async (e) => {
    e.preventDefault();
    const usernames = groupUsers.split(',').map((item) => item.trim()).filter(Boolean);
    if (!groupTitle.trim()) return;
    try {
      const res = await api.createChirpGroup(groupTitle.trim(), usernames);
      setGroupTitle('');
      setGroupUsers('');
      await loadShell();
      setActiveId(res.conversation._id);
    } catch (err) {
      setStatus(err.message);
    }
  };

  const send = async (e) => {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    const body = draft;
    setDraft('');
    try {
      const res = await api.sendChirpMessage(activeId, body);
      setMessages((items) => [...items, res.message]);
      getChirpSocket().emit('chirp:typing', { conversationId: activeId, typing: false });
      await loadShell();
    } catch (err) {
      setDraft(body);
      setStatus(err.message);
    }
  };

  const notifyTyping = (value) => {
    setDraft(value);
    if (!activeId) return;
    getChirpSocket().emit('chirp:typing', { conversationId: activeId, typing: true });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      getChirpSocket().emit('chirp:typing', { conversationId: activeId, typing: false });
    }, 900);
  };

  return (
    <div className="chirp-app">
      <aside className="chirp-sidebar">
        <div className="chirp-profile">
          <div className="chirp-avatar">{profile?.username?.[0]?.toUpperCase() || 'C'}</div>
          <div>
            <strong>{profile?.username || 'Chirp'}</strong>
            <span>Online in CloudOS</span>
          </div>
        </div>

        <form className="chirp-mini-form" onSubmit={addContact}>
          <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Add by username" />
          <button>Add</button>
        </form>

        <div className="chirp-section-title">Contacts</div>
        <div className="chirp-contacts">
          {contacts.length === 0 && <span className="chirp-empty">No contacts yet.</span>}
          {contacts.map((contact) => (
            <div className="chirp-contact" key={contact._id}>
              <button onClick={() => startDirect(contact.user.username)}>
                <span className={contact.user.online ? 'dot online' : 'dot'} />
                <strong>{contact.user.username}</strong>
                <em>{contact.status}</em>
              </button>
              {contact.status === 'pending' && contact.direction === 'incoming' && (
                <button className="accept" onClick={async () => { await api.acceptChirpContact(contact._id); loadShell(); }}>Accept</button>
              )}
            </div>
          ))}
        </div>

        <form className="chirp-group-form" onSubmit={createGroup}>
          <input value={groupTitle} onChange={(e) => setGroupTitle(e.target.value)} placeholder="New group title" />
          <input value={groupUsers} onChange={(e) => setGroupUsers(e.target.value)} placeholder="usernames, comma separated" />
          <button>Create Group</button>
        </form>
      </aside>

      <main className="chirp-main">
        <div className="chirp-thread-head">
          <div>
            <strong>{activeConversation?.title || activeConversation?.members?.map((m) => m.user.username).filter((name) => name !== profile?.username).join(', ') || 'Select a chat'}</strong>
            <span>{activeConversation?.members?.length || 0} members</span>
          </div>
          <button onClick={loadShell}>Refresh</button>
        </div>

        {status && <div className="chirp-status">{status}</div>}

        <div className="chirp-layout">
          <div className="chirp-conversations">
            {conversations.map((conversation) => (
              <button key={conversation._id} className={conversation._id === activeId ? 'active' : ''} onClick={() => setActiveId(conversation._id)}>
                <strong>{conversation.title || conversation.members.map((m) => m.user.username).filter((name) => name !== profile?.username).join(', ') || 'Direct message'}</strong>
                <span>{conversation.lastMessage?.body || 'No messages yet'}</span>
                {!!conversation.unread && <em>{conversation.unread}</em>}
              </button>
            ))}
          </div>

          <section className="chirp-thread">
            <div className="chirp-messages" ref={listRef}>
              {!activeId && <div className="chirp-empty large">Open a conversation or start a DM.</div>}
              {messages.map((message) => {
                const own = message.sender?._id === profile?._id || message.sender === profile?._id;
                return (
                  <div key={message._id} className={`chirp-message ${own ? 'own' : ''}`}>
                    <div>
                      <strong>{message.sender?.username || profile?.username}</strong>
                      <span>{fmtTime(message.createdAt)}</span>
                    </div>
                    <p>{message.body}</p>
                  </div>
                );
              })}
            </div>
            <div className="chirp-typing">{typing}</div>
            <form className="chirp-compose" onSubmit={send}>
              <input
                value={draft}
                onChange={(e) => notifyTyping(e.target.value)}
                disabled={!activeId}
                placeholder={activeId ? 'Message Chirp...' : 'Select a conversation'}
              />
              <button disabled={!activeId || !draft.trim()}>Send</button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
