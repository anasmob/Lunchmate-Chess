// leaderboard.js
document.addEventListener('DOMContentLoaded', function() {
    loadLeaderboard();
});

function loadLeaderboard() {
    const leaderboard = JSON.parse(localStorage.getItem('chessLeaderboard')) || [
        { name: 'Anas', score: 2210 },
        { name: 'Saad', score: 2180 },
        { name: 'Hannah', score: 1950 }
    ];

    const table = document.getElementById('leaderboard-table');
    if (!table) return;

    const tbody = table.querySelector('tbody') || table;
    if (tbody.tagName === 'TBODY') {
        while (tbody.rows.length > 0) {
            tbody.deleteRow(0);
        }
        leaderboard.sort((a, b) => b.score - a.score);
        leaderboard.forEach((player, index) => {
            const row = tbody.insertRow();
            row.innerHTML = `<td>${index + 1}</td><td>${player.name}</td><td>${player.score}</td>`;
        });
    } else {
        while (table.rows.length > 1) {
            table.deleteRow(1);
        }
        leaderboard.sort((a, b) => b.score - a.score);
        leaderboard.forEach((player, index) => {
            const row = table.insertRow();
            row.innerHTML = `<td>${index + 1}</td><td>${player.name}</td><td>${player.score}</td>`;
        });
    }
}

// Function to add a win (call this when someone wins a game)
window.addWin = function(playerName) {
    const leaderboard = JSON.parse(localStorage.getItem('chessLeaderboard')) || [
        { name: 'Anas', score: 2210 },
        { name: 'Saad', score: 2180 },
        { name: 'Hannah', score: 1950 }
    ];
    
    // Find player or create new entry
    let player = leaderboard.find(p => p.name === playerName);
    if (player) {
        player.score += 30; // Add 10 points for a win
    } else {
        leaderboard.push({ name: playerName, score: 1010 }); // New player starts with 1410
    }
    
    // Save back to localStorage
    localStorage.setItem('chessLeaderboard', JSON.stringify(leaderboard));
    loadLeaderboard(); // Refresh the display
}