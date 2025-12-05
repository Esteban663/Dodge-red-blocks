
import React, { useState, useEffect, useRef, useCallback } from "react";
import { createRoot } from "react-dom/client";

// --- Estilos y Constantes ---
const COLORS = {
  background: "#0f172a",
  player: "#3b82f6", // Blue
  enemy: "#ef4444", // Red
  text: "#f8fafc",
  accent: "#10b981", // Emerald
};

const GAME_WIDTH = 400;
const GAME_HEIGHT = 600;
const PLAYER_SIZE = 30;
const ENEMY_SIZE = 30;

// Configuración de dificultad
const INITIAL_SPEED = 5;
const INITIAL_SPAWN_RATE = 40; 
const SPEED_INCREMENT = 1.0; // Aumentado para que se note más la velocidad
const SPAWN_DECREMENT = 2; 
const POINTS_PER_LEVEL = 200; 

const App = () => {
  // Estados de React (Solo para Menús y Game Over)
  const [gameState, setGameState] = useState<"MENU" | "PLAYING" | "GAMEOVER">("MENU");
  const [finalScore, setFinalScore] = useState(0); // Para mostrar al perder
  const [highScore, setHighScore] = useState(0);

  // Referencias para el bucle del juego
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  
  // Estado mutable del juego (Alto rendimiento, sin re-renders de React)
  const gameRef = useRef({
    playerX: GAME_WIDTH / 2 - PLAYER_SIZE / 2,
    enemies: [] as { x: number; y: number; speed: number }[],
    particles: [] as { x: number; y: number; vx: number; vy: number; life: number; color: string }[],
    keys: { left: false, right: false },
    frameCount: 0,
    score: 0,
    level: 1,
    spawnRate: INITIAL_SPAWN_RATE,
    baseSpeed: INITIAL_SPEED,
  });

  // --- Lógica del Juego ---

  const spawnEnemy = () => {
    const { enemies, baseSpeed } = gameRef.current;
    const x = Math.random() * (GAME_WIDTH - ENEMY_SIZE);
    const speed = baseSpeed + Math.random() * 3; 
    enemies.push({ x, y: -ENEMY_SIZE, speed });
  };

  const createExplosion = (x: number, y: number, color: string) => {
    for (let i = 0; i < 15; i++) { // Más partículas
      gameRef.current.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 12,
        vy: (Math.random() - 0.5) * 12,
        life: 1.0,
        color
      });
    }
  };

  const update = () => {
    const state = gameRef.current;
    
    // 1. Movimiento del Jugador
    if (state.keys.left) state.playerX -= 8;
    if (state.keys.right) state.playerX += 8;

    // Límites de pantalla
    if (state.playerX < 0) state.playerX = 0;
    if (state.playerX > GAME_WIDTH - PLAYER_SIZE) state.playerX = GAME_WIDTH - PLAYER_SIZE;

    // 2. Gestión de Enemigos
    state.frameCount++;
    
    if (state.frameCount >= state.spawnRate) {
      spawnEnemy();
      state.frameCount = 0;
    }

    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const enemy = state.enemies[i];
      enemy.y += enemy.speed;

      // Colisión
      if (
        enemy.x < state.playerX + PLAYER_SIZE &&
        enemy.x + ENEMY_SIZE > state.playerX &&
        enemy.y < GAME_HEIGHT - 10 &&
        enemy.y + ENEMY_SIZE > GAME_HEIGHT - PLAYER_SIZE - 10
      ) {
        createExplosion(state.playerX + PLAYER_SIZE/2, GAME_HEIGHT - PLAYER_SIZE/2, COLORS.player);
        handleGameOver();
        return;
      }

      // Punto ganado
      if (enemy.y > GAME_HEIGHT) {
        state.enemies.splice(i, 1);
        state.score += 10;

        // Subir de nivel
        const newLevel = Math.floor(state.score / POINTS_PER_LEVEL) + 1;
        if (newLevel > state.level) {
          state.level = newLevel;
          
          // Aumentar dificultad
          state.baseSpeed = INITIAL_SPEED + (newLevel - 1) * SPEED_INCREMENT;
          state.spawnRate = Math.max(10, INITIAL_SPAWN_RATE - (newLevel - 1) * SPAWN_DECREMENT);
          
          // Efecto visual de nivel
          createExplosion(GAME_WIDTH/2, GAME_HEIGHT/2, COLORS.accent);
        }
      }
    }

    // 3. Partículas
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.05;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    // Fondo
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    const state = gameRef.current;

    // Jugador
    ctx.shadowBlur = 15;
    ctx.shadowColor = COLORS.player;
    ctx.fillStyle = COLORS.player;
    ctx.fillRect(state.playerX, GAME_HEIGHT - PLAYER_SIZE - 10, PLAYER_SIZE, PLAYER_SIZE);

    // Enemigos
    ctx.shadowColor = COLORS.enemy;
    ctx.fillStyle = COLORS.enemy;
    state.enemies.forEach((enemy) => {
      ctx.fillRect(enemy.x, enemy.y, ENEMY_SIZE, ENEMY_SIZE);
    });

    // Partículas
    state.particles.forEach((p) => {
      ctx.shadowColor = p.color;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.life;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1.0;
    });
    ctx.shadowBlur = 0;

    // --- HUD EN CANVAS (Mejor rendimiento y visibilidad) ---
    ctx.fillStyle = COLORS.text;
    ctx.font = "bold 24px sans-serif";
    
    // Puntaje (Izquierda)
    ctx.textAlign = "left";
    ctx.shadowColor = COLORS.accent;
    ctx.shadowBlur = 10;
    ctx.fillText(`Puntos: ${state.score}`, 20, 40);

    // Nivel (Derecha)
    ctx.textAlign = "right";
    ctx.shadowColor = COLORS.enemy;
    ctx.fillText(`Nivel: ${state.level}`, GAME_WIDTH - 20, 40);
    
    ctx.shadowBlur = 0; // Reset
  };

  const gameLoop = () => {
    update();
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) draw(ctx);
    }

    if (gameState === "PLAYING") {
      requestRef.current = requestAnimationFrame(gameLoop);
    }
  };

  // --- Controladores ---

  const startGame = () => {
    gameRef.current = {
      playerX: GAME_WIDTH / 2 - PLAYER_SIZE / 2,
      enemies: [],
      particles: [],
      keys: { left: false, right: false },
      frameCount: 0,
      score: 0,
      level: 1,
      spawnRate: INITIAL_SPAWN_RATE,
      baseSpeed: INITIAL_SPEED,
    };
    setGameState("PLAYING");
  };

  const handleGameOver = () => {
    setGameState("GAMEOVER");
    setFinalScore(gameRef.current.score); // Guardar puntaje final para mostrar
    if (gameRef.current.score > highScore) {
      setHighScore(gameRef.current.score);
    }
    cancelAnimationFrame(requestRef.current!);
  };

  // Inputs de teclado
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") gameRef.current.keys.left = true;
      if (e.key === "ArrowRight") gameRef.current.keys.right = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") gameRef.current.keys.left = false;
      if (e.key === "ArrowRight") gameRef.current.keys.right = false;
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  // Iniciar/Detener loop
  useEffect(() => {
    if (gameState === "PLAYING") {
      requestRef.current = requestAnimationFrame(gameLoop);
    }
    return () => cancelAnimationFrame(requestRef.current!);
  }, [gameState]);

  // Controles táctiles
  const handleTouchStart = (e: React.TouchEvent) => {
    const touchX = e.touches[0].clientX;
    const windowWidth = window.innerWidth;
    if (touchX < windowWidth / 2) {
      gameRef.current.keys.left = true;
      gameRef.current.keys.right = false;
    } else {
      gameRef.current.keys.right = true;
      gameRef.current.keys.left = false;
    }
  };

  const handleTouchEnd = () => {
    gameRef.current.keys.left = false;
    gameRef.current.keys.right = false;
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
        backgroundColor: "#020617",
        fontFamily: "sans-serif",
        color: COLORS.text,
        touchAction: "none", 
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Canvas Container */}
      <div style={{ position: "relative", boxShadow: "0 0 30px rgba(59, 130, 246, 0.2)" }}>
        <canvas
          ref={canvasRef}
          width={GAME_WIDTH}
          height={GAME_HEIGHT}
          style={{
            display: "block",
            maxWidth: "100%",
            height: "auto", 
            borderRadius: "8px",
            backgroundColor: COLORS.background,
          }}
        />

        {/* Menu Overlay */}
        {gameState === "MENU" && (
          <div style={overlayStyle}>
            <h1 style={{ margin: "0 0 20px 0", textShadow: "0 0 15px #3b82f6", fontSize: "3rem" }}>NEON DODGE</h1>
            <p style={{marginBottom: "30px", opacity: 0.9, fontSize: "1.1rem"}}>Esquiva los bloques rojos</p>
            <button onClick={startGame} style={buttonStyle}>
              JUGAR
            </button>
          </div>
        )}

        {/* Game Over Overlay */}
        {gameState === "GAMEOVER" && (
          <div style={overlayStyle}>
            <h2 style={{ color: COLORS.enemy, fontSize: "3rem", margin: "0 0 10px 0", textShadow: "0 0 20px red" }}>PERDISTE</h2>
            <div style={{fontSize: "1.5rem", marginBottom: "10px"}}>
              Puntos: <span style={{color: COLORS.accent, fontWeight: "bold"}}>{finalScore}</span>
            </div>
            <p style={{opacity: 0.7, fontSize: "1rem", marginBottom: "40px"}}>Récord: {highScore}</p>
            <button onClick={startGame} style={buttonStyle}>
              REINTENTAR
            </button>
          </div>
        )}
      </div>
      
      <p style={{marginTop: "20px", fontSize: "0.9rem", opacity: 0.6}}>
        Toca izquierda/derecha o usa las flechas
      </p>
    </div>
  );
};

const overlayStyle: React.CSSProperties = {
  position: "absolute",
  top: 0,
  left: 0,
  width: "100%",
  height: "100%",
  backgroundColor: "rgba(15, 23, 42, 0.85)", 
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  color: "#fff",
  backdropFilter: "blur(5px)",
  zIndex: 10,
  borderRadius: "8px",
};

const buttonStyle: React.CSSProperties = {
  padding: "16px 48px",
  fontSize: "1.4rem",
  fontWeight: "bold",
  color: "#fff",
  backgroundColor: COLORS.player,
  border: "none",
  borderRadius: "50px", 
  cursor: "pointer",
  boxShadow: "0 0 20px rgba(59, 130, 246, 0.6)",
  transition: "all 0.2s",
  textTransform: "uppercase",
  letterSpacing: "1.5px",
};

const root = createRoot(document.getElementById("root")!);
root.render(<App />);
