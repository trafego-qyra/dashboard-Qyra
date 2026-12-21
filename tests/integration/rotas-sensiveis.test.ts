import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as capturaPost } from "@/app/api/captura/route";
import { POST as webhookPost } from "@/app/api/kommo/webhook/[segredo]/route";
import { POST as sessaoPost } from "@/app/api/sessao/route";
import { resetRateLimit } from "@/server/lib/rate-limit";

/**
 * As três portas em que um erro custa mais: o login, o webhook que traz a
 * venda e a captura pública do clique. Cada teste aqui é um caso que já
 * passou despercebido.
 */

beforeEach(() => {
  resetRateLimit();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/sessao", () => {
  const entrar = (de: string) => {
    const formulario = new FormData();
    formulario.set("senha", "abre-te-sesamo");
    formulario.set("de", de);
    return sessaoPost(
      new Request("https://dashboard.qyra.com.br/api/sessao", {
        method: "POST",
        headers: { origin: "https://dashboard.qyra.com.br", host: "dashboard.qyra.com.br" },
        body: formulario,
      }),
    );
  };

  beforeEach(() => {
    vi.stubEnv("QYRA_SENHA", "abre-te-sesamo");
  });

  it("leva ao caminho interno pedido", async () => {
    const resposta = await entrar("/vendas?preset=7d");
    expect(resposta.headers.get("location")).toBe("/vendas?preset=7d");
  });

  it("não leva a outro site, por mais que o destino comece com barra", async () => {
    // O navegador lê `/\` e `/<tab>/` como `//`: endereço de outro site.
    for (const golpe of ["//evil.com", "/\\evil.com/login", "/\t/evil.com", "https://evil.com"]) {
      const resposta = await entrar(golpe);
      expect(resposta.headers.get("location")).toBe("/");
    }
  });
});

describe("POST /api/kommo/webhook", () => {
  const VENDA_GANHA = 142;

  const entregar = () =>
    webhookPost(
      new Request("https://dashboard.qyra.com.br/api/kommo/webhook/segredo-longo", {
        method: "POST",
        body: `leads[status][0][id]=8842&leads[status][0][status_id]=${VENDA_GANHA}&leads[status][0][pipeline_id]=14120879`,
      }),
      { params: Promise.resolve({ segredo: "segredo-longo" }) },
    );

  beforeEach(() => {
    vi.stubEnv("KOMMO_WEBHOOK_SECRET", "segredo-longo");
    vi.stubEnv("KOMMO_SUBDOMAIN", "qyra");
    vi.stubEnv("KOMMO_ACCESS_TOKEN", "chave");
    vi.stubEnv("SUPABASE_URL", "https://banco.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave");
  });

  it("responde 500 quando o Kommo não devolve o negócio, para o Kommo reenviar", async () => {
    // Com 200 o Kommo dá a entrega por feita, e a varredura só reenvia o que
    // já está na fila: a venda sumiria sem rastro.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes("kommo.com")
          ? new Response("{}", { status: 401, statusText: "Unauthorized" })
          : new Response("[]", { status: 200 }),
      ),
    );

    expect((await entregar()).status).toBe(500);
  });
});

describe("POST /api/captura", () => {
  const capturar = (origem: string | null) =>
    capturaPost(
      new Request("https://dashboard.qyra.com.br/api/captura", {
        method: "POST",
        headers: origem ? { origin: origem } : {},
        body: JSON.stringify({
          cliente: "0b6f3c2a-8d4e-4f1a-9c3b-2e7d5a6f8b90",
          utm_source: "meta",
        }),
      }),
    );

  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "https://banco.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("[]", { status: 200 })),
    );
  });

  it("recusa chamada sem origem, como o funil já recusa", async () => {
    expect((await capturar(null)).status).toBe(403);
    expect((await capturar("https://evil.com")).status).toBe(403);
  });

  it("aceita o site da clínica", async () => {
    expect((await capturar("https://qyra.com.br")).status).toBeLessThan(300);
  });
});
