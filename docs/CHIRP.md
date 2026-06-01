# Chirp

Chirp is the CloudOS messaging app.

## Features

- Uses the existing CloudOS JWT session.
- Contacts by username.
- Direct conversations.
- Group conversations.
- Message history in MongoDB.
- Socket.IO realtime messages, presence, and typing indicators.
- Read markers.
- Contact block state.
- Message/conversation reports.
- Rate limiting on message sends.

## API

- `GET /api/chirp/profile`
- `GET /api/chirp/contacts`
- `POST /api/chirp/contacts`
- `POST /api/chirp/contacts/:id/accept`
- `POST /api/chirp/contacts/:id/block`
- `GET /api/chirp/conversations`
- `POST /api/chirp/conversations/direct`
- `POST /api/chirp/conversations/group`
- `GET /api/chirp/conversations/:id/messages`
- `POST /api/chirp/conversations/:id/messages`
- `POST /api/chirp/conversations/:id/read`
- `POST /api/chirp/reports`

## Socket Namespace

`/chirp` supports:

- `chirp:join`
- `chirp:leave`
- `chirp:typing`
- `chirp:message`
- `chirp:presence`
- `chirp:contact-request`

Private messages are scoped by conversation membership checks on every HTTP read/write path.
