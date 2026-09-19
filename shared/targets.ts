// Lista de alvos monitorados. É importada tanto pelo coletor (Node puro,
// sem bundler) quanto pelo dashboard (Next.js), por isso este arquivo não
// pode ter imports nem sintaxe que o Node não consiga "strip" (enums etc.).
//
// Para monitorar algo novo basta adicionar uma linha aqui e fazer push.

export type GroupId = "dns" | "plataformas" | "brasil";

interface BaseTarget {
  /** Identificador estável: é a chave do histórico no banco. Não renomeie. */
  id: string;
  name: string;
  group: GroupId;
  /** Hostname (http) ou IP do resolver (dns). */
  host: string;
}

export interface HttpTarget extends BaseTarget {
  kind: "http";
  path?: string;
  /** Status HTTP menor que este valor conta como "no ar". Padrão: 400. */
  maxOkStatus?: number;
}

export interface DnsTarget extends BaseTarget {
  kind: "dns";
  /** Domínio consultado (registro A) direto no resolver. */
  query: string;
}

export type Target = HttpTarget | DnsTarget;

export const GROUPS: Record<GroupId, { label: string; description: string }> = {
  dns: {
    label: "Resolvers DNS públicos",
    description:
      "Tempo de resposta a uma consulta A direto no resolver (mediana de 3 consultas, respostas em cache).",
  },
  plataformas: {
    label: "Plataformas e CDNs",
    description:
      "Referência global. Mede DNS, TCP, handshake TLS e tempo até o primeiro byte HTTP.",
  },
  brasil: {
    label: "Brasil",
    description:
      "Infraestrutura e serviços brasileiros, vistos de fora do país (o coletor roda nos EUA).",
  },
};

const DNS_QUERY = "example.com";

export const TARGETS: Target[] = [
  // Resolvers DNS
  { id: "dns-cloudflare", kind: "dns", group: "dns", name: "Cloudflare", host: "1.1.1.1", query: DNS_QUERY },
  { id: "dns-google", kind: "dns", group: "dns", name: "Google", host: "8.8.8.8", query: DNS_QUERY },
  { id: "dns-quad9", kind: "dns", group: "dns", name: "Quad9", host: "9.9.9.9", query: DNS_QUERY },
  { id: "dns-opendns", kind: "dns", group: "dns", name: "OpenDNS", host: "208.67.222.222", query: DNS_QUERY },

  // Plataformas e CDNs
  { id: "cloudflare", kind: "http", group: "plataformas", name: "Cloudflare", host: "www.cloudflare.com" },
  { id: "github", kind: "http", group: "plataformas", name: "GitHub", host: "github.com" },
  { id: "vercel", kind: "http", group: "plataformas", name: "Vercel", host: "vercel.com" },
  { id: "google", kind: "http", group: "plataformas", name: "Google", host: "www.google.com" },
  { id: "aws", kind: "http", group: "plataformas", name: "AWS", host: "aws.amazon.com" },
  { id: "wikipedia", kind: "http", group: "plataformas", name: "Wikipedia", host: "www.wikipedia.org" },

  // Brasil
  { id: "registro-br", kind: "http", group: "brasil", name: "Registro.br", host: "registro.br" },
  { id: "ix-br", kind: "http", group: "brasil", name: "IX.br", host: "ix.br" },
  { id: "gov-br", kind: "http", group: "brasil", name: "gov.br", host: "www.gov.br" },
  { id: "uol", kind: "http", group: "brasil", name: "UOL", host: "www.uol.com.br" },
  { id: "globo", kind: "http", group: "brasil", name: "Globo", host: "www.globo.com" },
  { id: "mercado-livre", kind: "http", group: "brasil", name: "Mercado Livre", host: "www.mercadolivre.com.br" },
  { id: "nubank", kind: "http", group: "brasil", name: "Nubank", host: "nubank.com.br" },
];
