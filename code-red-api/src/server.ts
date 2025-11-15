const dotenv = require('dotenv');
dotenv.config();

import { Server } from 'socket.io';
import express from 'express';
import http from 'http';
import cors from 'cors';

// --- Routes---
import lobbyRoutes from './routes/lobby.routes';
import { registerGameEvents } from './sockets/game.events';

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.json());

app.use(cors({ origin: '*' }));

app.get('/health', (req, res) => {
    res.status(200).send('OK');
});

app.use('/lobby', lobbyRoutes);


io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    registerGameEvents(io, socket);

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});