/**
 * PROJECT 5 - ENGINE
 */

const TILE = 40;
const GRAVITY = 0.65;
const JUMP_FORCE = -11.5;
const SPEED = 7.5;

// --- AUDIO SYSTEM ---
const AudioSys = {
    ctx: null,
    init: function() {
        if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    },
    play: function(freq, type, dur, vol=0.1) {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        gain.gain.setValueAtTime(vol, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + dur);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + dur);
    }
};

// --- PARTICLE SYSTEM ---
class Particle {
    constructor(x, y, color, type) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.type = type; // 'dust', 'spark', 'trail'
        this.life = 1.0;
        this.vx = (Math.random() - 0.5) * 4;
        this.vy = (Math.random() - 0.5) * 4;
        
        if (type === 'dust') {
            this.vx = -SPEED + (Math.random() * 2); 
            this.vy = -Math.random() * 2;
        }
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= 0.03;
        if(this.type === 'dust') this.life -= 0.02;
    }
    draw(ctx) {
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color;
        const s = this.life * 8;
        ctx.fillRect(this.x, this.y, s, s);
        ctx.globalAlpha = 1.0;
    }
}

// --- PLAYER ---
class Player {
    constructor() {
        this.reset();
        this.color = '#00ffcc';
        this.outline = '#ffffff';
        this.trailStyle = 'particles'; 
    }

    reset() {
        this.x = 0;
        this.y = 0;
        this.w = TILE;
        this.h = TILE;
        this.vx = SPEED;
        this.vy = 0;
        this.angle = 0;
        this.grounded = false;
        this.dead = false;
        this.mode = 'cube';
        this.gravityInv = 1;
        this.sx = 1;
        this.sy = 1;
    }

    update() {
        if (this.dead) return;

        // Physics
        if (this.mode === 'cube' || this.mode === 'ufo') this.vy += GRAVITY * this.gravityInv;
        else if (this.mode === 'ship') {
            this.vy += (Game.input ? -0.4 : 0.25) * this.gravityInv;
        }

        if (this.vy > 15) this.vy = 15;
        if (this.vy < -15) this.vy = -15;

        this.x += this.vx;
        this.y += this.vy;

        // Rotation
        if (this.mode === 'cube') {
            if (!this.grounded) {
                this.angle += (6 * this.gravityInv);
            } else {
                let t = Math.round(this.angle / 90) * 90;
                this.angle += (t - this.angle) * 0.3;
            }
        } else {
            this.angle = this.vy * 2 * this.gravityInv;
        }

        // Animation Recovery
        this.sx += (1 - this.sx) * 0.1;
        this.sy += (1 - this.sy) * 0.1;

        // Particles
        if (this.grounded && Math.random() > 0.5) {
            Game.particles.push(new Particle(this.x, this.y + this.h, '#fff', 'dust'));
        }
        if (this.trailStyle !== 'none' && Game.tick % 2 === 0) {
            Game.particles.push(new Particle(this.x + this.w/2, this.y + this.h/2, this.color, 'trail'));
        }
    }

    jump() {
        if (this.dead) return;
        
        let didJump = false;
        if (this.mode === 'cube' && this.grounded) {
            this.vy = JUMP_FORCE * this.gravityInv;
            this.grounded = false;
            didJump = true;
        } else if (this.mode === 'ufo') {
            this.vy = JUMP_FORCE * 0.9 * this.gravityInv;
            didJump = true;
        }

        if (didJump) {
            this.sx = 0.7; this.sy = 1.3;
            AudioSys.play(300, 'square', 0.1);
            for(let i=0; i<5; i++) Game.particles.push(new Particle(this.x+10, this.y+40, '#fff', 'dust'));
        }
    }
}

// --- ENGINE ---
const Game = {
    canvas: document.getElementById('gameCanvas'),
    ctx: document.getElementById('gameCanvas').getContext('2d'),
    player: new Player(),
    levelData: [], 
    particles: [],
    cameraX: 0,
    state: 'MENU',
    floorY: 0,
    input: false,
    tick: 0,
    attempts: 1,

    init: function() {
        this.resize();
        window.addEventListener('resize', () => this.resize());
        
        const onInput = (s) => this.input = s;
        window.addEventListener('mousedown', () => { onInput(true); if(this.state==='PLAY') this.player.jump(); });
        window.addEventListener('mouseup', () => onInput(false));
        window.addEventListener('keydown', (e) => {
            if(e.code === 'Space') { onInput(true); if(this.state==='PLAY') this.player.jump(); }
            if(e.code === 'Escape') this.showMainMenu();
        });
        window.addEventListener('keyup', (e) => { if(e.code === 'Space') onInput(false); });

        // Load Save (updated key for new project name)
        const save = localStorage.getItem('project5_save');
        if(save) {
            const d = JSON.parse(save);
            this.player.color = d.c;
            this.player.outline = d.o;
            this.player.trailStyle = d.t;
        }

        this.loop();
    },

    resize: function() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.floorY = this.canvas.height - 150; 
    },

    getScreenY: function(gridY) {
        return this.floorY - TILE - (gridY * TILE);
    },

    startLevel: function(idx) {
        AudioSys.init();
        if(idx === -1) idx = 0;
        this.levelData = JSON.parse(JSON.stringify(LEVELS[idx] || LEVELS[0]));
        this.reset();
        this.state = 'PLAY';
        this.ui('hidden');
    },

    reset: function() {
        this.player.reset();
        this.player.y = this.floorY - TILE;
        this.cameraX = 0;
        this.particles = [];
        this.input = false;
    },

    restartLevel: function() {
        this.attempts++;
        document.getElementById('att-count').innerText = this.attempts;
        this.reset();
        this.state = 'PLAY';
        document.getElementById('death-screen').classList.add('hidden');
    },

    die: function() {
        if (this.player.dead) return;
        this.player.dead = true;
        AudioSys.play(100, 'sawtooth', 0.5);
        
        for(let i=0; i<30; i++) {
            this.particles.push(new Particle(this.player.x, this.player.y, this.player.color, 'spark'));
        }

        setTimeout(() => {
            if(Editor.active) {
                this.state = 'EDIT';
                this.reset();
                document.getElementById('editor-ui').classList.remove('hidden');
            } else {
                document.getElementById('death-screen').classList.remove('hidden');
            }
        }, 800);
    },

    update: function() {
        if (this.state !== 'PLAY') return;

        this.player.update();
        this.cameraX = this.player.x - 200;

        if (this.player.y > this.floorY - this.player.h) {
            this.player.y = this.floorY - this.player.h;
            this.player.vy = 0;
            this.player.grounded = true;
            this.player.angle = 0;
        }

        const nearby = this.levelData.filter(o => 
            (o.x * TILE) > this.player.x - TILE && 
            (o.x * TILE) < this.player.x + TILE * 2
        );

        const p = this.player;
        const pRect = {l: p.x + 5, r: p.x + p.w - 5, t: p.y + 5, b: p.y + p.h - 5};

        for(let o of nearby) {
            const ox = o.x * TILE;
            const oy = this.getScreenY(o.y);
            const oRect = {l: ox, r: ox + TILE, t: oy, b: oy + TILE};

            if (pRect.l < oRect.r && pRect.r > oRect.l && pRect.t < oRect.b && pRect.b > oRect.t) {
                if (o.type === 1) { // Block
                    const dx = (p.x + TILE/2) - (ox + TILE/2);
                    const dy = (p.y + TILE/2) - (oy + TILE/2);
                    if (Math.abs(dy) < Math.abs(dx)) this.die();
                    else {
                        if (dy < 0) { 
                            p.y = oy - TILE;
                            p.grounded = true;
                            p.vy = 0;
                        } else {
                            p.y = oy + TILE;
                            p.vy = 0;
                        }
                    }
                } 
                else if (o.type === 2) { // Spike
                    if(pRect.l < oRect.r-10 && pRect.r > oRect.l+10 && pRect.b > oRect.b-10) this.die();
                }
                else if (o.type === 3) { // Pad
                    p.vy = JUMP_FORCE * 1.5;
                    AudioSys.play(400, 'sine', 0.2);
                }
                else if (o.type === 4 && this.input) { // Orb
                    p.vy = JUMP_FORCE;
                    this.input = false;
                    AudioSys.play(600, 'sine', 0.1);
                    this.particles.push(new Particle(ox+20, oy+20, '#fff', 'spark'));
                }
            }
        }
        
        this.particles.forEach(pt => pt.update());
        this.particles = this.particles.filter(pt => pt.life > 0);
    },

    draw: function() {
        const ctx = this.ctx;
        ctx.fillStyle = '#0a0a14';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        if(this.state === 'EDIT') {
            ctx.strokeStyle = '#222';
            ctx.beginPath();
            const sx = Math.floor(this.cameraX / TILE) * TILE;
            for(let x=sx; x<sx+this.canvas.width; x+=TILE) { ctx.moveTo(x-this.cameraX, 0); ctx.lineTo(x-this.cameraX, this.canvas.height); }
            ctx.stroke();
        }

        ctx.save();
        ctx.translate(-this.cameraX, 0);

        // Floor
        ctx.fillStyle = '#112';
        ctx.fillRect(this.cameraX, this.floorY, this.canvas.width, 300);
        ctx.strokeStyle = '#00ffcc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(this.cameraX, this.floorY);
        ctx.lineTo(this.cameraX + this.canvas.width, this.floorY);
        ctx.stroke();

        // Objects
        const viewStart = Math.floor(this.cameraX / TILE) - 5;
        const viewEnd = viewStart + Math.floor(this.canvas.width / TILE) + 10;

        for (let o of this.levelData) {
            if (o.x < viewStart || o.x > viewEnd) continue;
            
            const x = o.x * TILE;
            const y = this.getScreenY(o.y);

            if (o.type === 1) { // Block
                ctx.fillStyle = '#000';
                ctx.fillRect(x, y, TILE, TILE);
                ctx.strokeStyle = '#00ffcc';
                ctx.lineWidth = 2;
                ctx.strokeRect(x, y, TILE, TILE);
                ctx.fillStyle = '#003322';
                ctx.fillRect(x+10, y+10, 20, 20);
            } else if (o.type === 2) { // Spike
                ctx.fillStyle = '#ff3333';
                ctx.beginPath();
                ctx.moveTo(x, y+TILE);
                ctx.lineTo(x+TILE/2, y);
                ctx.lineTo(x+TILE, y+TILE);
                ctx.fill();
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 1;
                ctx.stroke();
            } else if (o.type === 3) { // Pad
                ctx.fillStyle = '#ffff00';
                ctx.beginPath();
                ctx.arc(x+20, y+35, 10, 0, Math.PI, true);
                ctx.fill();
            } else if (o.type === 4) { // Orb
                ctx.fillStyle = '#00ffff';
                ctx.beginPath();
                ctx.arc(x+20, y+20, 15, 0, Math.PI*2);
                ctx.fill();
            }
        }

        this.particles.forEach(p => p.draw(ctx));

        if (!this.player.dead) {
            const p = this.player;
            ctx.translate(p.x + p.w/2, p.y + p.h/2);
            ctx.rotate(p.angle * Math.PI / 180);
            ctx.scale(p.sx, p.sy);

            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w/2, -p.h/2, p.w, p.h);
            ctx.strokeStyle = p.outline;
            ctx.lineWidth = 3;
            ctx.strokeRect(-p.w/2, -p.h/2, p.w, p.h);
            
            ctx.fillStyle = '#fff';
            ctx.fillRect(4, -8, 10, 10);

            ctx.restore();
        }

        ctx.restore();
        this.tick++;
        requestAnimationFrame(() => this.loop());
    },

    loop: function() { this.update(); this.draw(); },

    // UI
    ui: function(show) {
        document.querySelectorAll('.ui-layer').forEach(e => e.classList.add('hidden'));
        if(show && show !== 'hidden') document.getElementById(show).classList.remove('hidden');
    },
    showMainMenu: function() { this.state = 'MENU'; this.ui('main-menu'); },
    showLevelSelect: function() { 
        this.ui('level-select'); 
        const list = document.getElementById('level-list');
        list.innerHTML = '';
        LEVELS.forEach((l, i) => {
            const b = document.createElement('button');
            b.innerText = "LEVEL " + (i+1);
            b.onclick = () => this.startLevel(i);
            list.appendChild(b);
        });
    },
    showCustomization: function() {
        this.ui('customization-menu');
        this.updatePreview();
    },
    updatePreview: function() {
        const pCtx = document.getElementById('previewCanvas').getContext('2d');
        const c = document.getElementById('color-body').value;
        const o = document.getElementById('color-outline').value;
        pCtx.fillStyle = '#000'; pCtx.fillRect(0,0,120,120);
        pCtx.fillStyle = c; pCtx.fillRect(35,35,50,50);
        pCtx.strokeStyle = o; pCtx.lineWidth = 4; pCtx.strokeRect(35,35,50,50);
    },
    saveCustomization: function() {
        this.player.color = document.getElementById('color-body').value;
        this.player.outline = document.getElementById('color-outline').value;
        this.player.trailStyle = document.getElementById('trail-style').value;
        localStorage.setItem('project5_save', JSON.stringify({
            c: this.player.color, o: this.player.outline, t: this.player.trailStyle
        }));
        this.showMainMenu();
    },
    showEditor: function() {
        this.state = 'EDIT';
        this.levelData = [];
        this.reset();
        this.ui('editor-ui');
    }
};

// --- EDITOR LOGIC ---
const Editor = {
    tool: 1,
    active: false,
    
    setTool: function(t) { 
        this.tool = t; 
        const names = {1:'BLOCK', 2:'SPIKE', 3:'PAD', 4:'ORB', 5:'GRAV', 7:'SHIP'};
        document.getElementById('editor-tool-name').innerText = "TOOL: " + names[t];
    },

    click: function(e) {
        if(Game.state !== 'EDIT') return;
        const rect = Game.canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left + Game.cameraX;
        const my = e.clientY - rect.top;

        const gridX = Math.floor(mx / TILE);
        let gridY = Math.floor((Game.floorY - my) / TILE); 
        
        if(gridY < 0) return;

        if (e.button === 0) {
            Game.levelData = Game.levelData.filter(o => o.x !== gridX || o.y !== gridY);
            Game.levelData.push({x: gridX, y: gridY, type: this.tool});
        } else if (e.button === 2) {
            Game.levelData = Game.levelData.filter(o => o.x !== gridX || o.y !== gridY);
        }
    },

    togglePlay: function() {
        if (this.active) {
            this.active = false;
            Game.state = 'EDIT';
            Game.reset();
            document.getElementById('editor-ui').classList.remove('hidden');
        } else {
            this.active = true;
            Game.state = 'PLAY';
            Game.reset();
            document.getElementById('editor-ui').classList.add('hidden');
        }
    },

    exportLevel: function() {
        console.log(JSON.stringify(Game.levelData));
        alert("Level JSON printed to Console (F12)");
    }
};

Game.canvas.addEventListener('mousedown', (e) => Editor.click(e));
Game.canvas.addEventListener('contextmenu', e => e.preventDefault());

// --- LEVELS ---
const LEVELS = [
    // Level 1: Project 5 Basics
    [
        {x:15,y:0,type:1}, {x:25,y:0,type:2}, {x:26,y:0,type:2}, 
        {x:35,y:0,type:1}, {x:36,y:1,type:1}, {x:45,y:0,type:3},
        {x:55,y:3,type:4}, {x:65,y:0,type:2}, {x:80,y:0,type:1}, 
        {x:81,y:0,type:1}, {x:82,y:0,type:1}, {x:85,y:0,type:2}
    ],
    // Level 2: Project 5 Heights
    [
        {x:10,y:0,type:1}, {x:15,y:1,type:1}, {x:20,y:2,type:1},
        {x:25,y:0,type:2}, {x:30,y:0,type:3}, {x:40,y:4,type:4},
        {x:50,y:0,type:2}, {x:51,y:0,type:2}, {x:60,y:1,type:1}
    ]
];

Game.init();