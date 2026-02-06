import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Counter } from "k6/metrics";

// Configura o k6 para considerar 2xx e 3xx como respostas bem-sucedidas
// (302 é o status do redirect, que é o comportamento esperado)
http.setResponseCallback(http.expectedStatuses({ min: 200, max: 399 }));

const createDuration = new Trend("create_duration", true);
const accessDuration = new Trend("access_duration", true);
const viralAccessDuration = new Trend("viral_access_duration", true);
const errorCount = new Counter("errors");

const BASE_URL = __ENV.BASE_URL || "http://localhost:5000";

export const options = {
  // Estrategia de Ramp-up agressivo para encontrar ponto de ruptura
  stages: [
    { duration: "30s", target: 100 }, // Aquecimento
    { duration: "1m", target: 200 }, // Carga moderada
    { duration: "1m", target: 400 }, // Carga alta
    { duration: "1m", target: 600 }, // Carga muito alta
    { duration: "1m", target: 800 }, // Carga extrema
    { duration: "1m", target: 1000 }, // Pico maximo
    { duration: "30s", target: 200 }, // Recuperacao
    { duration: "30s", target: 0 }, // Cool down
  ],

  // Criterios de aceite (Thresholds)
  thresholds: {
    // 95% das requisicoes abaixo de 1 segundo
    http_req_duration: ["p(95)<1000"],

    // Taxa de falha HTTP menor que 10%
    http_req_failed: ["rate<0.10"],

    // Erros de validacao menor que 15%
    errors: ["count<1000"],

    // Metricas especificas por operacao
    create_duration: ["p(95)<2000", "avg<1000"], // Escrita pode ser mais lenta
    access_duration: ["p(95)<500", "avg<200"], // Leitura deve ser rapida
    viral_access_duration: ["p(95)<100", "avg<50"], // Cache hit deve ser muito rapido
  },

  // Configuracoes adicionais
  noConnectionReuse: false,
  userAgent: "K6-StressTest-TCC/1.0",
};

// FUNCOES AUXILIARES

function generateRandomUrl() {
  const domains = ["exemplo", "teste", "site", "pagina", "blog", "loja", "app"];
  const tlds = ["com", "com.br", "org", "net", "io"];
  const paths = ["artigo", "produto", "post", "pagina", "item", "categoria"];

  const domain = domains[Math.floor(Math.random() * domains.length)];
  const tld = tlds[Math.floor(Math.random() * tlds.length)];
  const path = paths[Math.floor(Math.random() * paths.length)];
  const id = Math.floor(Math.random() * 100000);

  return `https://www.${domain}.${tld}/${path}/${id}`;
}

// CENARIO DE TESTE (User Journey)

export default function () {
  const headers = {
    "Content-Type": "application/json",
  };

  // PASSO A: ESCRITA (POST /api/shorten)
  // Cria uma nova URL encurtada

  const originalUrl = generateRandomUrl();
  const createPayload = JSON.stringify({
    originalUrl: originalUrl,
  });

  const createResponse = http.post(`${BASE_URL}/api/shorten`, createPayload, {
    headers,
    tags: { operation: "create" },
  });

  // Registra metrica de duracao da escrita
  createDuration.add(createResponse.timings.duration);

  // Validacao do POST
  const createCheck = check(createResponse, {
    "POST /api/shorten retornou 201": (r) => r.status === 201,
    "POST /api/shorten retornou shortCode": (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.shortCode !== undefined && body.shortCode.length > 0;
      } catch {
        return false;
      }
    },
  });

  if (!createCheck) {
    errorCount.add(1);
  }

  // Extrai o shortCode para uso nos proximos passos
  let shortCode = null;
  try {
    const body = JSON.parse(createResponse.body);
    shortCode = body.shortCode;
  } catch {
    // Falha silenciosa, shortCode permanece null
  }

  // Pequena pausa entre operacoes
  sleep(0.1);

  // PASSO B: LEITURA (GET /:shortCode)
  // Acessa a URL encurtada (primeiro acesso)

  if (shortCode) {
    const accessResponse = http.get(`${BASE_URL}/${shortCode}`, {
      redirects: 0, // Nao seguir redirects automaticamente
      tags: { operation: "access" },
    });

    // Registra metrica de duracao da leitura
    accessDuration.add(accessResponse.timings.duration);

    // Validacao do GET
    const accessCheck = check(accessResponse, {
      "GET /:code retornou 302 (Redirect)": (r) => r.status === 302,
      "GET /:code tem header Location": (r) =>
        r.headers["Location"] !== undefined,
      "GET /:code foi rapido (< 500ms)": (r) => r.timings.duration < 500,
    });

    if (!accessCheck) {
      errorCount.add(1);
    }

    sleep(0.05);

    // PASSO C: VIRALIZACAO (Cache Hit)
    // Simula multiplos acessos ao mesmo link

    for (let i = 0; i < 3; i++) {
      const viralResponse = http.get(`${BASE_URL}/${shortCode}`, {
        redirects: 0,
        tags: { operation: "viral" },
      });

      // Registra metrica de acesso viral (cache hit)
      viralAccessDuration.add(viralResponse.timings.duration);

      const viralCheck = check(viralResponse, {
        "Viral access retornou 302": (r) => r.status === 302,
        "Viral access foi muito rapido (< 100ms)": (r) =>
          r.timings.duration < 100,
      });

      if (!viralCheck) {
        errorCount.add(1);
      }

      sleep(0.02);
    }
  }

  sleep(0.3);
}

// LIFECYCLE HOOKS

export function setup() {
  console.log("=".repeat(60));
  console.log("TCC - STRESS TEST: URL SHORTENER MONOLITO");
  console.log("=".repeat(60));
  console.log(`Base URL: ${BASE_URL}`);
  console.log("Estrategia: Ramp-up agressivo ate 1000 VUs");
  console.log("Objetivo: Encontrar ponto de ruptura da arquitetura monolitica");
  console.log("=".repeat(60));

  // Teste de conectividade (tenta criar uma URL de teste)
  const testPayload = JSON.stringify({ originalUrl: "https://test.com" });
  const testResponse = http.post(`${BASE_URL}/api/shorten`, testPayload, {
    headers: { "Content-Type": "application/json" },
  });
  if (testResponse.status !== 200 && testResponse.status !== 201) {
    console.warn(
      "AVISO: Teste de conectividade falhou. Verifique se o servico esta rodando.",
    );
  } else {
    console.log("Conectividade: OK");
  }

  return { startTime: Date.now() };
}

export function teardown(data) {
  const duration = (Date.now() - data.startTime) / 1000;
  console.log("=".repeat(60));
  console.log("TESTE FINALIZADO");
  console.log(`Duracao total: ${duration.toFixed(2)} segundos`);
  console.log("=".repeat(60));
  console.log("");
  console.log("METRICAS IMPORTANTES PARA O TCC:");
  console.log("- create_duration: Tempo de escrita (POST /api/shorten)");
  console.log(
    "- access_duration: Tempo de leitura (GET /:code) - primeiro acesso",
  );
  console.log(
    "- viral_access_duration: Tempo de cache hit (acessos repetidos)",
  );
  console.log("");
  console.log("ANALISE ESPERADA (MONOLITO):");
  console.log(
    "- Operacoes de escrita e leitura competem pelos mesmos recursos",
  );
  console.log(
    "- Sob carga alta, tanto create_duration quanto access_duration aumentam",
  );
  console.log("- Ponto de ruptura afeta todas as operacoes simultaneamente");
  console.log("=".repeat(60));
}

// HANDLE SUMMARY (Relatorio Final)

export function handleSummary(data) {
  const now = new Date().toISOString().replace(/[:.]/g, "-");

  return {
    stdout: textSummary(data),
    [`stress-test-results-${now}.json`]: JSON.stringify(data, null, 2),
  };
}

function textSummary(data) {
  const lines = [];

  lines.push("");
  lines.push("=".repeat(70));
  lines.push("                    RELATORIO DE STRESS TEST - TCC");
  lines.push("                         ARQUITETURA MONOLITICA");
  lines.push("=".repeat(70));
  lines.push("");

  // Metricas principais
  if (data.metrics) {
    lines.push("METRICAS DE PERFORMANCE (Arquitetura Monolitica):");
    lines.push("-".repeat(70));

    if (data.metrics.create_duration) {
      const m = data.metrics.create_duration;
      lines.push(`  create_duration (Escrita):`);
      lines.push(
        `    avg: ${m.values.avg?.toFixed(2) || "N/A"}ms | p95: ${m.values["p(95)"]?.toFixed(2) || "N/A"}ms | max: ${m.values.max?.toFixed(2) || "N/A"}ms`,
      );
    }

    if (data.metrics.access_duration) {
      const m = data.metrics.access_duration;
      lines.push(`  access_duration (Leitura):`);
      lines.push(
        `    avg: ${m.values.avg?.toFixed(2) || "N/A"}ms | p95: ${m.values["p(95)"]?.toFixed(2) || "N/A"}ms | max: ${m.values.max?.toFixed(2) || "N/A"}ms`,
      );
    }

    if (data.metrics.viral_access_duration) {
      const m = data.metrics.viral_access_duration;
      lines.push(`  viral_access_duration (Cache Hit):`);
      lines.push(
        `    avg: ${m.values.avg?.toFixed(2) || "N/A"}ms | p95: ${m.values["p(95)"]?.toFixed(2) || "N/A"}ms | max: ${m.values.max?.toFixed(2) || "N/A"}ms`,
      );
    }

    lines.push("");
    lines.push("THRESHOLDS:");
    lines.push("-".repeat(70));

    for (const [name, threshold] of Object.entries(data.metrics)) {
      if (threshold.thresholds) {
        for (const [key, result] of Object.entries(threshold.thresholds)) {
          const status = result.ok ? "PASSOU" : "FALHOU";
          const icon = result.ok ? "[OK]" : "[X]";
          lines.push(`  ${icon} ${name}: ${key} - ${status}`);
        }
      }
    }
  }

  lines.push("");
  lines.push("=".repeat(70));

  return lines.join("\n");
}
