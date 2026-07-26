const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

let players = {};
let gameStarted = false;
let bossId = null;

const EMOJIS = ['👨🏻', '👨', '🧑', '👦', '👦🏻', '👱🏻‍♂️'];
const BOSS_EMOJI = '👨🏿';

app.get('/', (req, res) => {
    res.send('Emoji Game Server is running!');
});

io.on('connection', (socket) => {
    console.log('Player connected:', socket.id);

    players[socket.id] = {
        id: socket.id,
        x: Math.floor(Math.random() * 400) + 50,
        y: Math.floor(Math.random() * 400) + 50,
        emoji: EMOJIS[Math.floor(Math.random() * EMOJIS.length)],
        isBoss: false,
        hp: 100
    };

    socket.emit('currentPlayers', { players });

    // בדיקת התחלת משחק מ-3 שחקנים
    const playerKeys = Object.keys(players);
    if (playerKeys.length >= 3 && !gameStarted) {
        startGame();
    }

    // תנועת שחקן - שידור לכולם לסינכרון רציף
    socket.on('playerMovement', (movementData) => {
        if (players[socket.id]) {
            players[socket.id].x = movementData.x;
            players[socket.id].y = movementData.y;
            io.emit('playerMoved', players[socket.id]);
        }
    });

    // ירייה
    socket.on('shoot', (shootData) => {
        if (!gameStarted) return;

        const shooter = players[socket.id];
        if (!shooter) return;

        let targetId = shootData.targetId;

        if (shooter.isBoss) {
            // הבוס יורה על שחקן רגיל
            if (targetId && players[targetId] && !players[targetId].isBoss) {
                players[targetId].hp -= shootData.damage;
                if (players[targetId].hp < 0) players[targetId].hp = 0;

                io.emit('playerDamaged', {
                    targetId: targetId,
                    hp: players[targetId].hp,
                    shooterId: socket.id,
                    weapon: shootData.weapon,
                    dirX: shootData.dirX,
                    dirY: shootData.dirY
                });
            }
        } else {
            // שחקן רגיל יורה על הבוס
            if (bossId && players[bossId]) {
                players[bossId].hp -= shootData.damage;
                if (players[bossId].hp < 0) players[bossId].hp = 0;

                io.emit('bossDamaged', {
                    bossHp: players[bossId].hp,
                    shooterId: socket.id,
                    weapon: shootData.weapon,
                    dirX: shootData.dirX,
                    dirY: shootData.dirY
                });

                if (players[bossId].hp <= 0) {
                    gameStarted = false;
                    io.emit('gameOver', { winner: 'players' });
                    resetGame();
                }
            }
        }
    });

    socket.on('disconnect', () => {
        console.log('Player disconnected:', socket.id);
        delete players[socket.id];

        if (socket.id === bossId) {
            gameStarted = false;
            io.emit('gameOver', { winner: 'bossLeft' });
            resetGame();
        } else {
            io.emit('playerDisconnected', socket.id);
        }
    });
});

function startGame() {
    gameStarted = true;
    const playerKeys = Object.keys(players);

    bossId = playerKeys[Math.floor(Math.random() * playerKeys.length)];

    playerKeys.forEach((id) => {
        players[id].hp = 100;
        if (id === bossId) {
            players[id].isBoss = true;
            players[id].emoji = BOSS_EMOJI;
        } else {
            players[id].isBoss = false;
        }
    });

    io.emit('gameStarted', { players });
}

function resetGame() {
    bossId = null;
    gameStarted = false;
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
});
