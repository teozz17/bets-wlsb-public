import { Server as HTTPServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { Express } from 'express';

let ioInstance: SocketIOServer | null = null;

export const setupSocketIO = (app: Express): HTTPServer => {
  const httpServer = new HTTPServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  ioInstance = io;

  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
    });
    
    socket.on('subscribe-all-updates', () => {
        const globalRoomName = 'global_dividend_feed';
        socket.join(globalRoomName);
        console.log(`Client ${socket.id} subscribed to ALL updates.`);
    });
  });

  return httpServer;
};

export const getSocketIO = (): SocketIOServer | null => {
  return ioInstance;
};
