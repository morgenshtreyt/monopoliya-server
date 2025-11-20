const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Раздаем статические файлы
app.use(express.static(path.join(__dirname, '../client')));

// Игровые комнаты
const rooms = new Map();

class GameRoom {
    constructor(roomId) {
        this.roomId = roomId;
        this.players = new Map();
        this.gameState = {
            currentPlayer: 0,
            diceValue: 1,
            gameStarted: false,
            board: this.initializeBoard()
        };
    }

    initializeBoard() {
        // Твоя логика доски из предыдущей версии
        return Array(40).fill().map((_, i) => ({
            position: i,
            name: `Cell ${i}`,
            type: "property",
            price: 100,
            owner: null
        }));
    }

    addPlayer(socketId, playerData) {
        this.players.set(socketId, {
            ...playerData,
            money: 1500,
            position: 0,
            properties: [],
            inJail: false
        });
    }

    removePlayer(socketId) {
        this.players.delete(socketId);
    }

    getPlayers() {
        return Array.from(this.players.values());
    }
}

io.on('connection', (socket) => {
    console.log('Новый игрок подключился:', socket.id);

    socket.on('create-room', (roomId) => {
        if (!rooms.has(roomId)) {
            rooms.set(roomId, new GameRoom(roomId));
        }
        socket.join(roomId);
        socket.emit('room-created', roomId);
    });

    socket.on('join-room', (data) => {
        const { roomId, playerName, playerColor } = data;
        const room = rooms.get(roomId);

        if (room && room.players.size < 6) {
            socket.join(roomId);
            room.addPlayer(socket.id, { name: playerName, color: playerColor });

            // Уведомляем всех в комнате
            io.to(roomId).emit('player-joined', room.getPlayers());
            io.to(roomId).emit('game-state', room.gameState);
        } else {
            socket.emit('room-full');
        }
    });

    socket.on('roll-dice', (roomId) => {
        const room = rooms.get(roomId);
        if (room) {
            const diceRoll = Math.floor(Math.random() * 6) + 1;
            room.gameState.diceValue = diceRoll;

            // Обновляем позицию текущего игрока
            const players = room.getPlayers();
            const currentPlayer = players[room.gameState.currentPlayer];

            if (currentPlayer) {
                const newPosition = (currentPlayer.position + diceRoll) % 40;
                room.players.get(socket.id).position = newPosition;

                // Передаем ход следующему игроку
                room.gameState.currentPlayer =
                    (room.gameState.currentPlayer + 1) % players.length;

                // Отправляем обновления всем
                io.to(roomId).emit('dice-rolled', {
                    diceValue: diceRoll,
                    playerId: socket.id,
                    newPosition: newPosition,
                    players: room.getPlayers(),
                    gameState: room.gameState
                });
            }
        }
    });

    socket.on('buy-property', (data) => {
        const { roomId, propertyId } = data;
        const room = rooms.get(roomId);

        if (room) {
            // Логика покупки недвижимости
            const player = room.players.get(socket.id);
            const property = room.gameState.board[propertyId];

            if (player && property && !property.owner) {
                property.owner = socket.id;
                player.money -= property.price;
                player.properties.push(propertyId);

                io.to(roomId).emit('property-bought', {
                    playerId: socket.id,
                    propertyId: propertyId,
                    players: room.getPlayers()
                });
            }
        }
    });

    socket.on('disconnect', () => {
        console.log('Игрок отключился:', socket.id);
        // Удаляем игрока из всех комнат
        rooms.forEach((room, roomId) => {
            if (room.players.has(socket.id)) {
                room.removePlayer(socket.id);
                io.to(roomId).emit('player-left', room.getPlayers());
            }
        });
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Сервер запущен на порту ${PORT}`);
});
