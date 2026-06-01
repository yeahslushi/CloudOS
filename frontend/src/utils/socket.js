import { io } from 'socket.io-client';
import { api } from './api';

let mainSocket = null;
let terminalSocket = null;
let browserSocket = null;
let chirpSocket = null;

export const getMainSocket = () => {
  if (!mainSocket || mainSocket.disconnected) {
    mainSocket = io('/', {
      auth: { token: api.token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
    });
  }
  return mainSocket;
};

export const getTerminalSocket = () => {
  if (!terminalSocket || terminalSocket.disconnected) {
    terminalSocket = io('/terminal', {
      auth: { token: api.token },
      transports: ['websocket'],
      reconnection: true,
    });
  }
  return terminalSocket;
};

export const getBrowserSocket = () => {
  if (!browserSocket || browserSocket.disconnected) {
    browserSocket = io('/browser', {
      auth: { token: api.token },
      transports: ['websocket'],
      reconnection: true,
    });
  }
  return browserSocket;
};

export const getChirpSocket = () => {
  if (!chirpSocket || chirpSocket.disconnected) {
    chirpSocket = io('/chirp', {
      auth: { token: api.token },
      transports: ['websocket'],
      reconnection: true,
    });
  }
  return chirpSocket;
};

export const disconnectAll = () => {
  [mainSocket, terminalSocket, browserSocket, chirpSocket].forEach(s => s?.disconnect());
  mainSocket = terminalSocket = browserSocket = chirpSocket = null;
};
