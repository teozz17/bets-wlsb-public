#!/bin/bash

echo "Instalando dependencias..."
npm install

echo "Levantando servicios con docker-compose..."
docker-compose up -d

TOTAL=120
INTERVAL=5
BAR_WIDTH=50

echo "⏳ Esperando a que los servicios arranquen (120 segundos)..."

elapsed=0
while [ $elapsed -lt $TOTAL ]; do
    sleep $INTERVAL
    elapsed=$((elapsed + INTERVAL))

    progress=$((elapsed * BAR_WIDTH / TOTAL))
    remaining=$((BAR_WIDTH - progress))

    bar=$(printf "%0.s#" $(seq 1 $progress))
    spaces=$(printf "%0.s-" $(seq 1 $remaining))

    percent=$((elapsed * 100 / TOTAL))

    printf "\r🚀 Cargando: [%s%s] %d%%" "$bar" "$spaces" "$percent"
done

echo ""
echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║  🚀 Iniciando aplicación con PM2...                         ║"
echo "║  📋 Los logs se guardarán en: logs/pm2.log                  ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""

mkdir -p logs

npm run start > logs/pm2.log 2>&1 &
PM2_PID=$!

echo "⏳ Esperando que los servicios se inicialicen..."
echo ""

spinner=('⠋' '⠙' '⠹' '⠸' '⠼' '⠴' '⠦' '⠧' '⠇' '⠏')
counter=0
max_wait=90

while [ $counter -lt $max_wait ]; do
    if ! kill -0 $PM2_PID 2>/dev/null; then
        echo ""
        echo "❌ Error: PM2 se detuvo inesperadamente"
        echo "📋 Revisa los logs en: logs/pm2.log"
        echo ""
        tail -n 20 logs/pm2.log
        exit 1
    fi
    
    printf "\r${spinner[$((counter % 10))]} Iniciando servicios... %ds/%ds" "$counter" "$max_wait"
    
    sleep 1
    counter=$((counter + 1))
done

echo ""
echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║                                                              ║"
echo "║  ✅ Aplicación iniciada correctamente                       ║"
echo "║                                                              ║"
echo "║  🌐 Aplicación disponible en:                               ║"
echo "║     👉 http://localhost:4200                                ║"
echo "║                                                              ║"
echo "║  📋 Ver logs en tiempo real:                                ║"
echo "║     tail -f logs/pm2.log                                    ║"
echo "║                                                              ║"
echo "║  🛑 Detener servicios:                                      ║"
echo "║     pm2 stop all                                            ║"
echo "║                                                              ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""
echo "📊 Mostrando logs en tiempo real (Ctrl+C para salir):"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

tail -f logs/pm2.log