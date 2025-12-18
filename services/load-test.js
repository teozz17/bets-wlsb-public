import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { SharedArray } from 'k6/data';

// --- 1. CONFIGURACIÓN Y VARIABLES GLOBALES ---

// Leemos las variables de entorno o usamos valores por defecto
const BASE_USERS = __ENV.BASE_USERS ? parseInt(__ENV.BASE_USERS) : 50;
const PEAK_USERS = __ENV.PEAK_USERS ? parseInt(__ENV.PEAK_USERS) : 500;
const BASE_URL = __ENV.BASE_URL || 'http://localhost/api';

// --- 2. MÉTRICAS PERSONALIZADAS ---
const errorRate = new Rate('errors');
const eventsLatency = new Trend('events_latency', true);
const walletLatency = new Trend('wallet_latency', true);
const depositLatency = new Trend('deposit_latency', true);
const betsLatency = new Trend('bets_latency', true);
const normalLatency = new Trend('normal_stage_latency', true);
const peakLatency = new Trend('peak_stage_latency', true);
const timeoutErrors = new Counter('timeout_errors');
const serverErrors = new Counter('server_errors');
const internalServerErrors = new Counter('internal_server_errors');

export const options = {
  stages: [
    // 🔵 Tráfico base estable
    { duration: '30s', target: BASE_USERS },
    { duration: '1m', target: BASE_USERS },

    // 🔴 Pico 1 (70% del máximo)
    { duration: '10s', target: Math.floor(PEAK_USERS * 0.7) },
    { duration: '20s', target: BASE_USERS },

    // 🔴 Pico 2 (85% del máximo)
    { duration: '15s', target: Math.floor(PEAK_USERS * 0.85) },
    { duration: '30s', target: BASE_USERS },

    // 🔴 Pico 3 (100% del máximo)
    { duration: '20s', target: PEAK_USERS },
    { duration: '30s', target: BASE_USERS },

    // 🟡 Enfriamiento final
    { duration: '20s', target: 0 },
  ],
  thresholds: {
    'http_req_duration': ['p(95)<5000'],
    'errors': ['rate<0.10'], // Ahora esto debería estar verde
  },
  noConnectionReuse: false,
  insecureSkipTLSVerify: true,
};

// --- 3. CARGA DE DATOS ---
const tokensData = new SharedArray('valid tokens', function () {
  return JSON.parse(open('./load-test-tokens.json'));
});

function getTokenForVU(vu) {
  return tokensData[(vu - 1) % tokensData.length];
}

// --- 4. FUNCIÓN AUXILIAR DE ERROR ---
// Solo devuelve true si el servidor falló (5xx) o hubo timeout
function isServerError(res) {
  return res.status === 0 || res.status >= 500;
}

// --- 5. LÓGICA DEL TEST ---
export default function () {

  if (__VU === 1 && __ITER === 0) {
    console.log(`🚀 K6 atacando a: ${BASE_URL} | Base: ${BASE_USERS} | Peak: ${PEAK_USERS}`);
  }

  sleep(Math.random() * 3 + 1);

  const TOKEN = getTokenForVU(__VU);
  const currentVUs = __VU;
  
  // Usamos la constante global, no la redefinimos
  const stage = currentVUs > BASE_USERS * 1.2 ? 'peak' : 'normal';

  const params = {
    headers: {
      'Authorization': `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      'Connection': 'keep-alive',
    },
    timeout: '15s',
  };

  const writeParams = { ...params, timeout: '30s' };
  let iterationStart = Date.now();

  // ===============================================
  // 1) GET /events
  // ===============================================
  const resEvents = http.get(`${BASE_URL}/events`, params);
  eventsLatency.add(resEvents.timings.duration);

  // A) Chequeo de Error Crítico (Sistema caído)
  if (isServerError(resEvents)) {
    if (resEvents.timed_out || resEvents.status === 0) timeoutErrors.add(1);
    else if (resEvents.status >= 500) internalServerErrors.add(1);
    
    serverErrors.add(1);
    errorRate.add(1);
    sleep(2);
    return; // Abortamos iteración
  }

  // B) Chequeo de Error Lógico (400, 401, etc) - No suma a errorRate, pero aborta
  if (resEvents.status !== 200) {
    sleep(2);
    return; 
  }

  let eventsData;
  try { 
    eventsData = resEvents.json(); 
  } catch (e) {
    // Si falla el parseo de un 200 OK, algo anda muy mal con la respuesta
    errorRate.add(1);
    sleep(2);
    return;
  }

  const allEvents = [...(eventsData.live || []), ...(eventsData.upcoming || [])];
  if (allEvents.length === 0) {
    sleep(2);
    return;
  }

  const randomEvent = allEvents[Math.floor(Math.random() * allEvents.length)];
  sleep(Math.random() * 1 + 0.5);

  // ===============================================
  // 2) GET /wallet/me
  // ===============================================
  const resWallet = http.get(`${BASE_URL}/wallet/me`, params);
  walletLatency.add(resWallet.timings.duration);

  // Si hay error de servidor, contamos y salimos del flujo de wallet
  if (isServerError(resWallet)) {
    if (resWallet.status >= 500) internalServerErrors.add(1);
    serverErrors.add(1);
    errorRate.add(1);
    sleep(2);
  } else if (resWallet.status === 200) {
    // Solo si la wallet está OK procedemos a escribir

    // ===============================================
    // 3) Depositar (1% probabilidad)
    // ===============================================
    const shouldDeposit = Math.random() < 0.01;

    if (shouldDeposit) {
      const depositPayload = JSON.stringify({
        amount: 1,
        cardDetails: {
          number: "1234567890123456",
          cardholderName: "K6 Tester",
          expirationDate: "12/30",
          cvv: "123"
        }
      });

      const resDeposit = http.post(`${BASE_URL}/wallet/deposit`, depositPayload, writeParams);
      depositLatency.add(resDeposit.timings.duration);

      if (isServerError(resDeposit)) {
        if (resDeposit.status >= 500) internalServerErrors.add(1);
        serverErrors.add(1);
        errorRate.add(1);
      }
      sleep(Math.random() * 1 + 0.5);
    }

    // ===============================================
    // 4) POST /bets
    // ===============================================
    const betPayload = JSON.stringify({
      eventId: randomEvent.id || randomEvent.core_event_id,
      amount: 10,
      betOption: 'local'
    });

    const resBet = http.post(`${BASE_URL}/bets`, betPayload, writeParams);
    betsLatency.add(resBet.timings.duration);

    if (isServerError(resBet)) {
      if (resBet.timed_out || resBet.status === 0) timeoutErrors.add(1);
      else if (resBet.status >= 500) internalServerErrors.add(1);
      
      serverErrors.add(1);
      errorRate.add(1);
      sleep(2);
    }
    // Si da error 400 (ej: saldo insuficiente), no hacemos nada, es comportamiento esperado.
  }

  const iterationDuration = Date.now() - iterationStart;
  if (stage === 'normal') normalLatency.add(iterationDuration);
  else peakLatency.add(iterationDuration);

  sleep(Math.random() * 3 + 2);
}

// --- 6. REPORTE FINAL ---
export function handleSummary(data) {
  const normalP95 = data.metrics.normal_stage_latency?.values?.['p(95)'] || 0;
  const peakP95 = data.metrics.peak_stage_latency?.values?.['p(95)'] || 0;
  
  let degradation = 0;
  if (normalP95 > 0 && peakP95 > 0) {
    degradation = ((peakP95 - normalP95) / normalP95 * 100);
  }

  const totalReqs = data.metrics.http_reqs?.values?.count || 0;
  const failedReqs = data.metrics.http_req_failed?.values?.count || 0;
  const timeouts = data.metrics.timeout_errors?.values?.count || 0;
  
  // Usamos el contador manual 'server_errors' que es más confiable con tu lógica
  const srvErrorsCount = data.metrics.server_errors?.values?.count || 0;
  const internal500 = data.metrics.internal_server_errors?.values?.count || 0;
  const throughput = data.metrics.http_reqs?.values?.rate || 0;

  // CÁLCULO MANUAL DE LA TASA DE ERROR REAL
  // (Errores Servidor / Total Requests) * 100
  const realErrorRate = totalReqs > 0 ? (srvErrorsCount / totalReqs) * 100 : 0;


  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 ANÁLISIS DE RENDIMIENTO: WLSB CORE');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  console.log(`🟢 CARGA NORMAL (~${BASE_USERS} usuarios):`);
  console.log(`   Duración Iteración (p95): ${normalP95.toFixed(2)} ms`);
  
  console.log(`\n🔴 CARGA PICO (~${PEAK_USERS} usuarios):`);
  console.log(`   Duración Iteración (p95): ${peakP95.toFixed(2)} ms`);
  
  if (peakP95 > 0) {
    const emoji = degradation > 100 ? '🔴' : degradation > 50 ? '🟡' : '🟢';
    const sign = degradation >= 0 ? '+' : '';
    console.log(`\n${emoji} DEGRADACIÓN EN PICO: ${sign}${degradation.toFixed(2)}%`);
  } else {
    console.log(`\n⚠️ No hubo suficientes datos en etapa Pico`);
  }
  
  console.log('\n🎯 LATENCIA POR ENDPOINT (p95):');
  console.log(`   GET /events:      ${(data.metrics.events_latency?.values?.['p(95)'] || 0).toFixed(2)} ms`);
  console.log(`   GET /wallet:      ${(data.metrics.wallet_latency?.values?.['p(95)'] || 0).toFixed(2)} ms`);
  console.log(`   POST /deposit:    ${(data.metrics.deposit_latency?.values?.['p(95)'] || 0).toFixed(2)} ms`);
  console.log(`   POST /bets:       ${(data.metrics.bets_latency?.values?.['p(95)'] || 0).toFixed(2)} ms`);
  
  console.log('\n📊 ESTADÍSTICAS GENERALES:');
  console.log(`   Total requests:    ${totalReqs}`);
  // Mostramos los errores reales vs requests totales
  console.log(`   Throughput:        ${throughput.toFixed(2)} req/s`);
  
  console.log('\n❌ ERRORES DETALLADOS (CRÍTICOS):');
  console.log(`   Timeouts (>15s):   ${timeouts}`);
  console.log(`   Errores 500:       ${internal500}`);
  console.log(`   Errores Servidor:  ${srvErrorsCount}`);
  // Usamos el cálculo corregido
  console.log(`   Tasa de Error:     ${realErrorRate.toFixed(2)}%`);

  
  console.log('\n💡 CONCLUSIÓN AUTOMÁTICA:');
  if (timeouts > 10) {
    console.log('   🔴 EL SISTEMA COLAPSA (Timeouts). Revisa DB locks o CPU.');
  } else if (realErrorRate > 1) {
    console.log(`   🔴 FALLAS EN PICO (${realErrorRate.toFixed(2)}%). El servidor rechaza conexiones (500s).`);
  } else if (degradation > 200) {
    console.log('   🟡 EL SISTEMA SE ARRASTRA. Funciona pero muy lento en picos.');
  } else {
    console.log('   🟢 SISTEMA ROBUSTO. Aguanta el pico sin errores ni lentitud extrema.');
  }
  
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  return { 'stdout': '' };
}