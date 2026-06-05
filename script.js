// PeerJS and global variables
const peer = new Peer({
    // We can use the default PeerJS cloud server for simplicity
});

let conn; // Data connection (chat/game)
let currentCall; // Media connection (video/audio)
let localStream;

// DOM Elements
const myIdDisplay = document.getElementById('my-id');
const peerIdInput = document.getElementById('peer-id-input');
const connectBtn = document.getElementById('connect-btn');
const connectionStatus = document.getElementById('connection-status');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');
const callBtn = document.getElementById('call-btn');
const recordBtn = document.getElementById('record-btn');
const localVideo = document.getElementById('local-video');
const remoteVideo = document.getElementById('remote-video');

// Game Elements
const cells = document.querySelectorAll('.cell');
const gameStatus = document.getElementById('game-status');
const resetGameBtn = document.getElementById('reset-game-btn');
let board = ['', '', '', '', '', '', '', '', ''];
let mySymbol = '';
let isMyTurn = false;
let gameActive = false;

// Voice recording variables
let mediaRecorder;
let audioChunks = [];

// Initialize Peer
peer.on('open', (id) => {
    myIdDisplay.textContent = id;
    appendMessage('System', 'Den Den Mushi connected to the Grand Line network!', 'system');
    
    // Ask for camera/mic permissions early for voice/video
    navigator.mediaDevices.getUserMedia({ video: true, audio: true })
        .then(stream => {
            localStream = stream;
            localVideo.srcObject = stream;
            setupVoiceRecorder(stream);
        })
        .catch(err => {
            console.error('Failed to get local stream', err);
            appendMessage('System', 'Could not access camera/microphone. Video/Voice will be disabled.', 'system');
        });
});

peer.on('connection', (connection) => {
    conn = connection;
    setupConnection();
});

peer.on('call', (call) => {
    if (confirm(`Incoming Den Den Mushi call from ${call.peer}. Accept?`)) {
        call.answer(localStream);
        setupCall(call);
    } else {
        call.close();
    }
});

// Setup Connection Handlers
function setupConnection() {
    conn.on('open', () => {
        connectionStatus.innerHTML = `Status: 🟢 Connected to ${conn.peer}`;
        chatInput.disabled = false;
        sendBtn.disabled = false;
        callBtn.disabled = false;
        recordBtn.disabled = false;
        appendMessage('System', 'A new Nakama has joined the crew!', 'system');
        
        // Host gets Strawhat, joiner gets Marine
        if (conn.peer === peerIdInput.value) {
            // I initiated the connection
            mySymbol = 'strawhat';
            isMyTurn = true;
            startGame('Your Turn (Straw Hat)');
        } else {
            // They initiated
            mySymbol = 'marine';
            isMyTurn = false;
            startGame('Waiting for opponent (Marine)');
        }
    });

    conn.on('data', (data) => {
        if (data.type === 'text') {
            appendMessage('Nakama', data.message, 'peer');
        } else if (data.type === 'voice') {
            playReceivedAudio(data.blob);
        } else if (data.type === 'game-move') {
            handleOpponentMove(data.index, data.symbol);
        } else if (data.type === 'game-reset') {
            resetBoard();
        }
    });

    conn.on('close', () => {
        connectionStatus.innerHTML = `Status: 🔴 Offline`;
        disableControls();
        appendMessage('System', 'Nakama disconnected.', 'system');
    });
}

// Connect Button Action
connectBtn.addEventListener('click', () => {
    const peerId = peerIdInput.value;
    if (!peerId) return;
    conn = peer.connect(peerId);
    setupConnection();
});

// Copy ID
function copyMyId() {
    navigator.clipboard.writeText(myIdDisplay.textContent);
    alert('Pirate ID copied to clipboard!');
}

// Chat Send Action
function sendMessage() {
    const message = chatInput.value;
    if (message && conn && conn.open) {
        conn.send({ type: 'text', message: message });
        appendMessage('You', message, 'self');
        chatInput.value = '';
    }
}

sendBtn.addEventListener('click', sendMessage);
chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage();
});

function appendMessage(sender, text, className) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${className}`;
    msgDiv.innerHTML = `<strong>${sender}:</strong> ${text}`;
    chatMessages.appendChild(msgDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Video Call Logic
function setupCall(call) {
    currentCall = call;
    call.on('stream', (remoteStream) => {
        remoteVideo.srcObject = remoteStream;
    });
    call.on('close', () => {
        remoteVideo.srcObject = null;
    });
}

callBtn.addEventListener('click', () => {
    if (!conn) return;
    const call = peer.call(conn.peer, localStream);
    setupCall(call);
});

// Voice Recording Logic
function setupVoiceRecorder(stream) {
    mediaRecorder = new MediaRecorder(stream);

    mediaRecorder.ondataavailable = (e) => {
        audioChunks.push(e.data);
    };

    mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
        audioChunks = []; // reset
        
        if (conn && conn.open) {
            conn.send({ type: 'voice', blob: audioBlob });
            appendMessage('You', '(Sent a Voice Message)', 'self');
            
            // Play it locally so we know what we sent
            const audioUrl = URL.createObjectURL(audioBlob);
            const audioEl = document.createElement('audio');
            audioEl.src = audioUrl;
            audioEl.controls = true;
            chatMessages.appendChild(audioEl);
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }
    };
}

recordBtn.addEventListener('mousedown', () => {
    if (mediaRecorder && mediaRecorder.state === 'inactive') {
        mediaRecorder.start();
        recordBtn.classList.add('recording');
    }
});

recordBtn.addEventListener('mouseup', () => {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
        recordBtn.classList.remove('recording');
    }
});
recordBtn.addEventListener('mouseleave', () => {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
        recordBtn.classList.remove('recording');
    }
});

function playReceivedAudio(blob) {
    appendMessage('Nakama', '(Received a Voice Message)', 'peer');
    const audioUrl = URL.createObjectURL(new Blob([blob]));
    const audioEl = document.createElement('audio');
    audioEl.src = audioUrl;
    audioEl.controls = true;
    chatMessages.appendChild(audioEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Game Logic
function startGame(statusText) {
    gameActive = true;
    gameStatus.textContent = statusText;
    resetGameBtn.style.display = 'none';
}

cells.forEach(cell => {
    cell.addEventListener('click', () => {
        const index = cell.getAttribute('data-index');
        if (board[index] === '' && isMyTurn && gameActive) {
            makeMove(index, mySymbol);
            conn.send({ type: 'game-move', index: index, symbol: mySymbol });
        }
    });
});

function makeMove(index, symbol) {
    board[index] = symbol;
    const cell = document.querySelector(`.cell[data-index="${index}"]`);
    cell.classList.add(symbol);
    cell.textContent = symbol === 'strawhat' ? '☠️' : '⚓';
    
    checkWin();
    
    if (gameActive) {
        isMyTurn = symbol !== mySymbol;
        gameStatus.textContent = isMyTurn ? 'Your Turn!' : "Nakama's Turn...";
    }
}

function handleOpponentMove(index, symbol) {
    makeMove(index, symbol);
}

const winningConditions = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
];

function checkWin() {
    let roundWon = false;
    let winningSymbol = '';
    
    for (let i = 0; i < 8; i++) {
        const winCondition = winningConditions[i];
        const a = board[winCondition[0]];
        const b = board[winCondition[1]];
        const c = board[winCondition[2]];
        
        if (a === '' || b === '' || c === '') continue;
        if (a === b && b === c) {
            roundWon = true;
            winningSymbol = a;
            break;
        }
    }

    if (roundWon) {
        gameActive = false;
        const winner = winningSymbol === mySymbol ? 'You win the bounty!' : 'Nakama takes the treasure!';
        gameStatus.textContent = winner;
        resetGameBtn.style.display = 'block';
        return;
    }

    if (!board.includes('')) {
        gameActive = false;
        gameStatus.textContent = 'Draw! No victor on the high seas.';
        resetGameBtn.style.display = 'block';
    }
}

resetGameBtn.addEventListener('click', () => {
    conn.send({ type: 'game-reset' });
    resetBoard();
});

function resetBoard() {
    board = ['', '', '', '', '', '', '', '', ''];
    cells.forEach(cell => {
        cell.className = 'cell';
        cell.textContent = '';
    });
    gameActive = true;
    resetGameBtn.style.display = 'none';
    
    // Alternate starting player
    isMyTurn = mySymbol === 'marine'; 
    // Swap symbols so players get to be the other side
    mySymbol = mySymbol === 'strawhat' ? 'marine' : 'strawhat';
    
    gameStatus.textContent = isMyTurn ? `Your Turn (${mySymbol === 'strawhat' ? 'Straw Hat' : 'Marine'})` : "Nakama's Turn...";
}

function disableControls() {
    chatInput.disabled = true;
    sendBtn.disabled = true;
    callBtn.disabled = true;
    recordBtn.disabled = true;
    gameActive = false;
    gameStatus.textContent = 'Connect to a peer to play!';
}

// Character Soundboard (using Web Speech API as fallback/placeholder for real audio)
const voiceLines = {
    'Luffy': 'I am gonna be the King of the Pirates!',
    'Zoro': 'Nothing happened.',
    'Nami': 'That will be one hundred thousand berries!',
    'Sanji': 'I will cook for you, Nami-swan!'
};

function playVoice(character) {
    // In a real app, you would play audio files here:
    // const audio = new Audio(`sounds/${character.toLowerCase()}.mp3`);
    // audio.play();
    
    // Since we don't have local mp3s, let's use the browser's speech synthesis!
    const msg = new SpeechSynthesisUtterance(voiceLines[character]);
    
    // Try to find a Japanese or distinct voice if available
    const voices = window.speechSynthesis.getVoices();
    const jpVoice = voices.find(v => v.lang.includes('ja'));
    if (jpVoice) msg.voice = jpVoice;
    
    // Adjust pitch to make them sound different
    if (character === 'Luffy') { msg.pitch = 1.2; msg.rate = 1.1; }
    if (character === 'Zoro') { msg.pitch = 0.5; msg.rate = 0.9; }
    if (character === 'Nami') { msg.pitch = 1.5; msg.rate = 1.1; }
    if (character === 'Sanji') { msg.pitch = 0.8; msg.rate = 1.0; }

    window.speechSynthesis.speak(msg);
    
    // Send info to chat
    appendMessage(character, `"${voiceLines[character]}"`, 'system');
}
