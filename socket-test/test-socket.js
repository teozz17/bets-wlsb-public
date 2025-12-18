import { io } from "socket.io-client";

console.log("⏳ Iniciando cliente de Sockets...");
console.log("👉 Destino: http://localhost/socket.io/");

const socket = io("http://localhost", {
  path: "/socket.io/",
  // transports: ["websocket"], // Comentado para permitir Polling y ver errores HTTP
  reconnectionDelay: 1000,
  timeout: 5000,
});

socket.on("connect", () => {
  console.log("✅ ¡CONECTADO EXITOSAMENTE! ID:", socket.id);
  
  // Suscribirse
  socket.emit("subscribe-all-updates");
  console.log("📤 Evento enviado: subscribe-all-updates");
});

socket.on("connect_error", (err) => {
  console.log(`❌ Error de conexión: ${err.message}`);
  // Si ves "xhr poll error" o "Not Found", revisa la config de Nginx (Gatekeeper)
});

socket.on("reconnect_attempt", (attempt) => {
  console.log(`🔄 Intentando reconectar... (Intento ${attempt})`);
});

socket.on("dividend_update", (data) => {
  console.log("💰 UPDATE RECIBIDO:", data);
});

socket.on("disconnect", (reason) => {
  console.log("🔌 Desconectado:", reason);
});