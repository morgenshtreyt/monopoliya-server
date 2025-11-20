const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);

// ======================
// 3. КРИТИЧЕСКИ ВАЖНЫЕ НАСТРОЙКИ ДЛЯ RAILWAY
// ======================
const io = new Server(server, {
  cors: {
    origin: [
      "https://monopoliya-online.vercel.app", // ваш фронтенд
      "https://monopoliya-online.vercel.app", // дублируем для надежности
      "http://localhost:3000"                 // для локальной разработки
    ],
    credentials: true
  },
  // Важно для облачных платформ:
  pingTimeout: 60000,
  pingInterval: 25000,
  transports: ['websocket', 'polling']
});

// ======================
// 4. ПРОВЕРКА РАБОТОСПОСОБНОСТИ
// ======================
app.get('/', (req, res) => {
  res.json({
    message: 'Monopoliya Online Server is running!',
    timestamp: new Date().toISOString()
  });
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    connections: io.engine.clientsCount
  });
});

// ======================
// ЛОГИКА SOCKET.IO ДЛЯ ИГРЫ
// ======================
io.on('connection', (socket) => {
  console.log('✅ User connected:', socket.id);

  // Создание комнаты
  socket.on('create-room', () => {
    const roomId = generateRoomId();
    socket.join(roomId);
    socket.emit('room-created', roomId);
    console.log(`Room created: ${roomId} by user ${socket.id}`);
  });

  // Присоединение к комнате
  socket.on('join-room', (roomId) => {
    socket.join(roomId);
    console.log(`User ${socket.id} joined room: ${roomId}`);

    // Уведомляем других участников комнаты
    socket.to(roomId).emit('user-joined', {
      userId: socket.id,
      roomId: roomId
    });
  });

  // Отправка игрового действия
  socket.on('game-action', (data) => {
    console.log(`Game action from ${socket.id} in room ${data.roomId}:`, data.action);

    // Пересылаем действие всем в комнате, кроме отправителя
    socket.to(data.roomId).emit('game-action', {
      userId: socket.id,
      action: data.action,
      timestamp: new Date()
    });
  });

  // Обработка отключения
  socket.on('disconnect', () => {
    console.log('❌ User disconnected:', socket.id);

    // Уведомляем все комнаты, где был пользователь
    socket.rooms.forEach(room => {
      if (room !== socket.id) { // исключаем личную комнату
        socket.to(room).emit('user-left', socket.id);
      }
    });
  });

  // Обработка ошибок
  socket.on('error', (error) => {
    console.error('Socket error:', error);
  });
});

// ======================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ======================
function generateRoomId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// ======================
// 5. ОБРАБОТКА ПЕРЕЗАПУСКОВ RAILWAY
// ======================
process.on('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully');
  server.close(() => {
    console.log('Process terminated');
  });
});

process.on('SIGINT', () => {
  console.log('Received SIGINT, shutting down gracefully');
  server.close(() => {
    console.log('Process terminated');
  });
});

// ======================
// ЗАПУСК СЕРВЕРА
// ======================
const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`🚀 Monopoliya Server running on port ${PORT}`);
  console.log(`📍 Health check: http://localhost:${PORT}/health`);
});
