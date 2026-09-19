// Checagens de rede feitas "na mão" com módulos nativos do Node (dns, net, tls),
// sem nenhuma dependência: cada fase é cronometrada separadamente, como no
// `curl -w`, e o certificado do servidor é lido no handshake.
//
// Só IPv4 (family 4): os runners do GitHub Actions não têm saída IPv6.

import dns from "node:dns";
import net from "node:net";
import tls from "node:tls";
import type { DnsTarget, HttpTarget } from "../shared/targets.ts";
import type { CheckRow } from "../shared/types.ts";

const TIMEOUT_MS = 10_000;
const DNS_SAMPLES = 3;
const USER_AGENT = "pingboard/1.0 (+https://github.com/joaovlopes/pingboard)";

const round = (n: number) => Math.round(n * 10) / 10;
const elapsedMs = (from: bigint, to = process.hrtime.bigint()) => Number(to - from) / 1e6;

function blankRow(targetId: string): CheckRow {
  return {
    target_id: targetId,
    ok: false,
    status_code: null,
    dns_ms: null,
    tcp_ms: null,
    tls_ms: null,
    ttfb_ms: null,
    total_ms: null,
    cert_days_left: null,
    ip: null,
    tls_version: null,
    error: null,
  };
}

function describeError(err: unknown): string {
  const e = err as NodeJS.ErrnoException;
  const text = e.code && !e.message.includes(e.code) ? `${e.code}: ${e.message}` : e.message;
  return String(text).slice(0, 200);
}

function withTimeout<T>(promise: Promise<T>, ms: number, phase: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timeout em ${phase}`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function tcpConnect(ip: string, port: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host: ip, port });
    socket.once("connect", () => resolve(socket));
    // Fica registrado para sempre: um erro tardio vira reject sem efeito em vez de crash.
    socket.on("error", reject);
  });
}

function tlsHandshake(socket: net.Socket, servername: string): Promise<tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    const secure = tls.connect({ socket, servername, ALPNProtocols: ["http/1.1"] });
    secure.once("secureConnect", () => resolve(secure));
    secure.on("error", reject);
  });
}

function firstByte(
  socket: tls.TLSSocket,
  host: string,
  path: string,
): Promise<{ status: number | null; sentAt: bigint; receivedAt: bigint }> {
  return new Promise((resolve, reject) => {
    const sentAt = process.hrtime.bigint();
    socket.once("data", (chunk: Buffer) => {
      const receivedAt = process.hrtime.bigint();
      const match = /^HTTP\/1\.[01] (\d{3})/.exec(chunk.toString("latin1", 0, 32));
      resolve({ status: match ? Number(match[1]) : null, sentAt, receivedAt });
    });
    socket.on("error", reject);
    socket.on("close", () => reject(new Error("conexão fechada antes da resposta")));
    socket.write(
      `GET ${path} HTTP/1.1\r\nHost: ${host}\r\nUser-Agent: ${USER_AGENT}\r\nAccept: */*\r\nConnection: close\r\n\r\n`,
    );
  });
}

export async function checkHttp(target: HttpTarget): Promise<CheckRow> {
  const row = blankRow(target.id);
  const start = process.hrtime.bigint();
  const remaining = () => Math.max(1, TIMEOUT_MS - elapsedMs(start));
  let socket: net.Socket | undefined;

  try {
    let mark = process.hrtime.bigint();
    const { address } = await withTimeout(
      dns.promises.lookup(target.host, { family: 4 }),
      remaining(),
      "DNS",
    );
    row.ip = address;
    row.dns_ms = round(elapsedMs(mark));

    mark = process.hrtime.bigint();
    socket = await withTimeout(tcpConnect(address, 443), remaining(), "TCP");
    row.tcp_ms = round(elapsedMs(mark));

    mark = process.hrtime.bigint();
    const secure = await withTimeout(tlsHandshake(socket, target.host), remaining(), "TLS");
    socket = secure;
    row.tls_ms = round(elapsedMs(mark));
    row.tls_version = secure.getProtocol();
    const validTo = secure.getPeerCertificate().valid_to;
    if (validTo) {
      row.cert_days_left = Math.floor((Date.parse(validTo) - Date.now()) / 86_400_000);
    }

    const res = await withTimeout(
      firstByte(secure, target.host, target.path ?? "/"),
      remaining(),
      "resposta HTTP",
    );
    row.ttfb_ms = round(elapsedMs(res.sentAt, res.receivedAt));
    row.total_ms = round(elapsedMs(start, res.receivedAt));
    row.status_code = res.status;
    row.ok = res.status !== null && res.status < (target.maxOkStatus ?? 400);
    if (!row.ok) {
      row.error = res.status === null ? "resposta HTTP inválida" : `HTTP ${res.status}`;
    }
  } catch (err) {
    row.error = describeError(err);
  } finally {
    socket?.destroy();
  }

  return row;
}

export async function checkDns(target: DnsTarget): Promise<CheckRow> {
  const row = blankRow(target.id);
  row.ip = target.host;

  const samples: number[] = [];
  let lastError: string | null = null;

  for (let i = 0; i < DNS_SAMPLES; i++) {
    // Um Resolver novo por amostra: o c-ares (Node 22+) mantém cache de consultas
    // por instância e a 2ª consulta igual voltaria em ~0 ms sem tocar na rede.
    const resolver = new dns.promises.Resolver({ timeout: 3000, tries: 1 });
    resolver.setServers([target.host]);
    const mark = process.hrtime.bigint();
    try {
      const answers = await resolver.resolve4(target.query);
      if (answers.length === 0) throw new Error("resposta vazia");
      samples.push(elapsedMs(mark));
    } catch (err) {
      lastError = describeError(err);
    }
  }

  if (samples.length > 0) {
    samples.sort((a, b) => a - b);
    const median = samples[Math.floor(samples.length / 2)];
    row.ok = true;
    row.dns_ms = round(median);
    row.total_ms = row.dns_ms;
    if (samples.length < DNS_SAMPLES) {
      row.error = `${DNS_SAMPLES - samples.length}/${DNS_SAMPLES} consultas falharam: ${lastError}`;
    }
  } else {
    row.error = lastError;
  }

  return row;
}
