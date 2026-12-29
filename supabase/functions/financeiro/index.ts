// Função "financeiro" (Supabase Edge Function): manda os e-mails, emite cobrança no Asaas,
// recebe o aviso de pagamento do Asaas, gera o recibo e pede a nota fiscal.
// Publicar com "Verify JWT" DESLIGADO: a função confere sozinha quem está chamando
// (login do portal para as ações; senha secreta do webhook para os avisos do Asaas).
//
// Segredos (Supabase > Edge Functions > Secrets). Nunca colocar no código:
//   RESEND_API_KEY ou MAILERSEND_API_KEY  serviço de envio de e-mail
//   EMAIL_REMETENTE                       ex.: financeiro@mmadministracao.com.br
//   ASAAS_API_KEY                         chave da API do Asaas
//   ASAAS_URL                             https://api.asaas.com/v3 (sem isso, usa o ambiente de TESTES do Asaas)
//   ASAAS_WEBHOOK_TOKEN                   senha do webhook, a mesma cadastrada no Asaas (32 caracteres ou mais)
import { createClient } from "npm:@supabase/supabase-js@2";

// deno-lint-ignore-file no-explicit-any
type Row = Record<string, any>;
type Anexo = { nome: string; b64: string };
const env = (k: string) => Deno.env.get(k) || "";
const SITE = env("SITE_URL") || "https://www.mmadministracao.com.br";
const chave = () => { try { return JSON.parse(env("SUPABASE_SECRET_KEYS")).default || env("SUPABASE_SERVICE_ROLE_KEY"); } catch { return env("SUPABASE_SERVICE_ROLE_KEY"); } };

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const real = (v: unknown) => "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const br = (d: unknown) => String(d || "").slice(0, 10).split("-").reverse().join("/");
const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const emailOk = (e: unknown) => /^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$/.test(String(e || ""));
const link = (u: unknown) => /^https:\/\//.test(String(u || "")) ? String(u) : "";

/* ---------- e-mail ---------- */
async function email(para: string[], assunto: string, html: string, anexos: Anexo[] = []): Promise<string | null> {
  const to = [...new Set(para.filter(emailOk))];
  if (!to.length) return "Sem e-mail cadastrado para este condomínio";
  const from = env("EMAIL_REMETENTE"), rs = env("RESEND_API_KEY"), ms = env("MAILERSEND_API_KEY");
  if (!from || (!rs && !ms)) return "O envio de e-mail ainda não foi configurado";
  const att = anexos.map((a) => ({ filename: a.nome, content: a.b64 }));
  try {
    const r = rs
      ? await fetch((env("RESEND_URL") || "https://api.resend.com") + "/emails", { method: "POST", headers: { Authorization: "Bearer " + rs, "Content-Type": "application/json" },
        body: JSON.stringify({ from: `MM Administração <${from}>`, to, reply_to: from, subject: assunto, html, attachments: att }) })
      : await fetch("https://api.mailersend.com/v1/email", { method: "POST", headers: { Authorization: "Bearer " + ms, "Content-Type": "application/json" },
        body: JSON.stringify({ from: { email: from, name: "MM Administração" }, to: to.map((e) => ({ email: e })), reply_to: { email: from }, subject: assunto, html, attachments: att }) });
    if (r.ok) return null;
    console.error("email", r.status, (await r.text()).slice(0, 400));
    return "O serviço de e-mail recusou o envio (código " + r.status + ")";
  } catch (e) { console.error("email", e); return "Não consegui falar com o serviço de e-mail"; }
}
const pagina = (titulo: string, corpo: string, botao?: [string, string]) => `<!DOCTYPE html><html lang="pt-BR"><body style="margin:0;background:#f5f6f7;font:16px/1.55 Arial,sans-serif;color:#022541">
<div style="max-width:600px;margin:0 auto;padding:24px 16px"><div style="background:#022541;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0;font-size:18px"><b>MM Administração</b><br><span style="font-size:13px;color:#c3cfdb">Gestão condominial · Síndico profissional</span></div>
<div style="background:#fff;padding:22px;border:1px solid #d9dcdf;border-top:0;border-radius:0 0 12px 12px"><h1 style="font-size:21px;margin:0 0 12px">${esc(titulo)}</h1>${corpo}
${botao && link(botao[1]) ? `<p style="margin:22px 0 6px"><a href="${esc(botao[1])}" style="background:#013a5e;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block"><b>${esc(botao[0])}</b></a></p>` : ""}</div></div></body></html>`;
const tabela = (ls: [string, unknown][]) => `<table style="width:100%;border-collapse:collapse;margin:14px 0">${ls.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => `<tr><td style="padding:7px 8px 7px 0;border-bottom:1px solid #e6e8ea;color:#45505c">${esc(k)}</td><td style="padding:7px 0;border-bottom:1px solid #e6e8ea"><b>${esc(v)}</b></td></tr>`).join("")}</table>`;

/* ---------- Asaas ---------- */
async function asaas(metodo: string, caminho: string, corpo?: unknown): Promise<Row> {
  const r = await fetch((env("ASAAS_URL") || "https://api-sandbox.asaas.com/v3") + caminho, { method: metodo,
    headers: { access_token: env("ASAAS_API_KEY"), "Content-Type": "application/json", "User-Agent": "PortalCondominial/1.0" }, body: corpo ? JSON.stringify(corpo) : undefined });
  const t = await r.text(); let j: Row = {}; try { j = JSON.parse(t); } catch { /* resposta sem JSON */ }
  if (!r.ok) throw new Error(j.errors?.map((e: Row) => e.description).join("; ") || "Asaas respondeu com o código " + r.status);
  return j;
}

/* ---------- regras ---------- */
export function criar(db: any) {
  const um = async (t: string, id: unknown, col = "id"): Promise<Row | null> => { const r = await db.from(t).select("*").eq(col, id).maybeSingle(); if (r.error) throw r.error; return r.data; };
  const muda = async (t: string, id: unknown, ch: Row) => { const r = await db.from(t).update(ch).eq("id", id); if (r.error) throw r.error; };
  const emails = async (cond: string, tipo: string): Promise<string[]> => { const r = await db.rpc("fin_emails", { p_cond: cond, p_tipo: tipo }); if (r.error) throw r.error; return r.data || []; };
  const cfg = async (): Promise<Row> => (await um("fin_config", 1))?.dados || {};
  const pix = (c: Row): [string, unknown][] => [["Chave Pix", c.pix], ["Favorecido", c.favorecido || c.razao], ["CNPJ", c.cnpj], ["Banco", c.banco]];

  async function compras(ids: unknown): Promise<Row[]> {
    const l = (Array.isArray(ids) ? ids : []).map(Number).filter(Number.isInteger).slice(0, 200); if (!l.length) return [];
    const r = await db.from("compras").select("*").in("id", l); if (r.error) throw r.error; return r.data || [];
  }
  const porCond = (cs: Row[]) => { const m: Record<string, Row[]> = {}; cs.forEach((c) => (m[c.condominio_id] ||= []).push(c)); return Object.entries(m); };
  const lista = (cs: Row[]) => cs.map((c) => tabela([["Reembolso nº", c.id], ["O que foi comprado", c.descricao], ["Fornecedor", c.fornecedor], ["Nota fiscal", c.nota_numero], ["Data da compra", br(c.data_compra)], ["Valor", real(c.valor)]])).join("");
  const soma = (cs: Row[]) => real(cs.reduce((a, c) => a + Number(c.valor), 0));

  async function anexos(ids: number[]): Promise<Anexo[]> {
    const r = await db.from("fin_anexos").select("*").in("compra_id", ids).in("tipo", ["nota", "solicitacao"]); const out: Anexo[] = []; let total = 0;
    for (const a of (r.data || []) as Row[]) {
      if (total + Number(a.tamanho || 0) > 12e6) continue; // o resto fica na área do condomínio
      const f = await db.storage.from("financeiro").download(a.caminho); if (f.error) continue;
      const b = new Uint8Array(await f.data.arrayBuffer()); total += b.length; let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
      out.push({ nome: a.nome, b64: btoa(s) });
    }
    return out;
  }

  async function enviarReembolso(ids: unknown) {
    const cs = (await compras(ids)).filter((c) => c.status === "solicitado"), res: Row[] = [], c0 = await cfg();
    for (const [cond, l] of porCond(cs)) {
      const c = await um("condominios", cond), para = await emails(cond, "reembolso"), dev = l.find((x) => x.devolvido_motivo);
      const erro = await email(para, `Solicitação de reembolso – ${c?.nome} – ${soma(l)}`, pagina("Solicitação de reembolso",
        `<p>Olá! A MM Administração pagou ${l.length > 1 ? "as despesas abaixo" : "a despesa abaixo"} em nome do condomínio <b>${esc(c?.nome)}</b> e solicita o reembolso.</p>
        ${dev ? `<p style="background:#fff4e5;padding:10px;border-radius:8px"><b>Sobre o comprovante anterior:</b> ${esc(dev.devolvido_motivo)}</p>` : ""}${lista(l)}<p style="font-size:18px">Total: <b>${soma(l)}</b></p>${tabela(pix(c0))}
        <p>Depois de pagar, entre na área do condomínio e anexe o comprovante. A nota fiscal segue anexa e também fica guardada lá.</p>`, ["Abrir a área do condomínio", SITE + "/condominio/"]), await anexos(l.map((x) => x.id)));
      for (const x of l) await muda("compras", x.id, erro ? { email_erro: erro } : { email_em: new Date().toISOString(), email_para: para.join(", "), email_erro: null });
      res.push({ condominio: c?.nome, para, erro });
    }
    return res;
  }
  async function avisarDevolutiva(ids: unknown, conds: string[]) {
    const cs = (await compras(ids)).filter((c) => conds.includes(c.condominio_id) && ["em_conferencia", "contestado"].includes(c.status)); if (!cs.length) return [];
    const c0 = await cfg(), c = await um("condominios", cs[0].condominio_id), rev = cs[0].status === "contestado";
    const erro = await email([].concat(c0.email_avisos || []), rev ? `Condomínio pediu revisão – ${c?.nome}` : `Devolutiva de reembolso – ${c?.nome} – ${soma(cs)}`,
      pagina(rev ? "O condomínio pediu revisão" : "Pagamento informado: falta conferir", `<p><b>${esc(c?.nome)}</b> ${rev ? "pediu revisão desta despesa: " + esc(cs[0].contestacao) : "informou o pagamento e anexou o comprovante."}</p>${lista(cs)}<p>Total: <b>${soma(cs)}</b></p>`, ["Conferir no painel", SITE + "/#painel-financeiro"]));
    return [{ erro }];
  }
  async function avisarBaixa(id: unknown) {
    const c = (await compras([id]))[0]; if (!c || c.status !== "reembolsado") return [];
    const cd = await um("condominios", c.condominio_id), para = await emails(c.condominio_id, "reembolso");
    return [{ para, erro: await email(para, `Reembolso confirmado – ${cd?.nome} – ${real(c.valor)}`, pagina("Reembolso confirmado", `<p>Recebemos o reembolso do condomínio <b>${esc(cd?.nome)}</b>. Obrigado!</p>${lista([c])}`, ["Ver na área do condomínio", SITE + "/condominio/"])) }];
  }

  async function clienteAsaas(cond: string, c: Row, para: string[]): Promise<string> {
    const f = await um("fin_condominios", cond, "condominio_id"); if (f?.asaas_cliente) return f.asaas_cliente;
    const doc = String(c.cnpj || "").replace(/\W/g, ""); if (!doc) throw new Error("Falta o CNPJ no cadastro do condomínio");
    const ja = await asaas("GET", "/customers?cpfCnpj=" + encodeURIComponent(doc));
    const id = ja.data?.[0]?.id || (await asaas("POST", "/customers", { name: c.nome, cpfCnpj: doc, email: para[0], externalReference: cond, notificationDisabled: true })).id;
    const r = await db.from("fin_condominios").upsert({ condominio_id: cond, asaas_cliente: id }, { onConflict: "condominio_id" }); if (r.error) throw r.error;
    return id;
  }
  async function cobrar(ids: unknown) {
    const res: Row[] = [], c0 = await cfg();
    for (const id of (Array.isArray(ids) ? ids : []).slice(0, 100)) {
      let b = await um("cobrancas", Number(id)); if (!b || b.status !== "aberta") continue;
      const c = (await um("condominios", b.condominio_id))!, para = await emails(b.condominio_id, "cobranca");
      if (env("ASAAS_API_KEY") && !b.asaas_id) {
        try {
          const ref = "cob-" + b.id, cliente = await clienteAsaas(b.condominio_id, c, para);
          const antes = (await asaas("GET", "/payments?externalReference=" + ref)).data?.find((x: Row) => !x.deleted);
          const p = antes || await asaas("POST", "/payments", { customer: cliente, billingType: b.forma, value: Number(b.valor), dueDate: b.vencimento, description: b.descricao, externalReference: ref });
          await muda("cobrancas", b.id, { asaas_id: p.id, link: p.invoiceUrl, boleto_url: p.bankSlipUrl, asaas_erro: null }); b = (await um("cobrancas", b.id))!;
        } catch (e) { const erro = (e as Error).message; await muda("cobrancas", b.id, { asaas_erro: erro }); res.push({ condominio: c.nome, erro: "Asaas: " + erro }); continue; }
      }
      const pagar = link(b.link);
      const erro = await email(para, `Fatura ${b.descricao} – ${c.nome}`, pagina("Fatura de serviços", `<p>Olá! Segue a fatura dos serviços prestados ao condomínio <b>${esc(c.nome)}</b>.</p>${tabela([["Fatura nº", b.id], ["Referente a", b.descricao], ["Vencimento", br(b.vencimento)], ["Valor", real(b.valor)]])}${pagar ? "" : tabela(pix(c0))}
        <p>Assim que o pagamento for confirmado, você recebe o recibo${c0.nf?.ativa ? " e, em seguida, a nota fiscal" : ""}.</p>`, pagar ? ["Ver boleto ou Pix", pagar] : undefined));
      await muda("cobrancas", b.id, erro ? { email_erro: erro } : { email_em: new Date().toISOString(), email_para: para.join(", "), email_erro: null });
      res.push({ condominio: c.nome, para, erro });
    }
    return res;
  }

  async function pedirNF(id: number): Promise<string | null> {
    const b = (await um("cobrancas", id))!, nf = (await cfg()).nf || {};
    if (!nf.ativa || !env("ASAAS_API_KEY")) return "A nota fiscal automática ainda não foi ligada";
    if (b.status !== "paga") return "A nota sai depois do pagamento";
    if (b.nf_id && b.nf_status !== "erro") return "A nota desta cobrança já foi pedida";
    try {
      const n = (x: unknown) => Number(x) || 0, origem = b.asaas_id ? { payment: b.asaas_id } : { customer: await clienteAsaas(b.condominio_id, (await um("condominios", b.condominio_id))!, await emails(b.condominio_id, "cobranca")) };
      const r = await asaas("POST", "/invoices", { ...origem, serviceDescription: b.descricao, observations: "Recibo nº " + b.recibo_numero, externalReference: "cob-" + b.id, value: Number(b.valor), deductions: 0, effectiveDate: hoje(),
        ...(nf.servico_id ? { municipalServiceId: nf.servico_id } : { municipalServiceCode: nf.servico_codigo }), municipalServiceName: nf.servico_nome,
        taxes: { retainIss: !!nf.reter_iss, iss: n(nf.iss), pis: n(nf.pis), cofins: n(nf.cofins), csll: n(nf.csll), inss: n(nf.inss), ir: n(nf.ir) } });
      await muda("cobrancas", id, { nf_id: r.id, nf_status: "agendada", nf_erro: null }); return null;
    } catch (e) { const erro = (e as Error).message; await muda("cobrancas", id, { nf_status: "erro", nf_erro: erro }); return erro; }
  }
  // recibo por e-mail e pedido da nota fiscal (uma vez só por cobrança)
  async function depoisDePagar(id: number) {
    const b = (await um("cobrancas", id))!; if (b.status !== "paga") return [];
    const c = (await um("condominios", b.condominio_id))!, c0 = await cfg(), para = await emails(b.condominio_id, "cobranca");
    let nfErro: string | null = null; if (c0.nf?.ativa && !b.nf_id) nfErro = await pedirNF(id);
    if (b.recibo_email_em) return [{ nf: nfErro }];
    const erro = await email(para, `Recibo nº ${b.recibo_numero} – ${b.descricao}`, pagina(`Recibo nº ${b.recibo_numero}`, `<p>Recebemos do condomínio <b>${esc(c.nome)}</b>${c.cnpj ? ", CNPJ " + esc(c.cnpj) : ""}, o valor de <b>${real(b.valor_pago)}</b>, referente a ${esc(b.descricao)}.</p>${tabela([["Pago em", br(b.pago_em)], ["Forma", b.pago_forma], ["Recebido por", c0.razao || "MM Administração"], ["CNPJ", c0.cnpj]])}
      ${c0.nf?.ativa ? "<p>A nota fiscal está sendo emitida e chega em seguida, neste mesmo e-mail.</p>" : ""}`));
    if (!erro) await muda("cobrancas", id, { recibo_email_em: new Date().toISOString() });
    return [{ para, erro, nf: nfErro }];
  }
  async function cancelar(id: number) {
    const b = await um("cobrancas", id); if (!b || b.status !== "aberta") throw new Error("Só dá para cancelar cobrança em aberto");
    if (b.asaas_id) await asaas("DELETE", "/payments/" + encodeURIComponent(b.asaas_id));
    await muda("cobrancas", id, { status: "cancelada" });
  }

  async function aviso(ev: Row) {
    const p: Row = ev.payment || {}, nf: Row = ev.invoice || {}, t = String(ev.event || "");
    const achar = async (pid: unknown, ref: unknown) => (pid && await um("cobrancas", pid, "asaas_id")) || (/^cob-\d+$/.test(String(ref || "")) && await um("cobrancas", +String(ref).slice(4))) || null;
    if (t === "PAYMENT_RECEIVED" || t === "PAYMENT_CONFIRMED") {
      const b = await achar(p.id, p.externalReference); if (!b) return;
      const r = await db.rpc("fin_pagar_cobranca", { p_id: b.id, p_data: p.clientPaymentDate || p.paymentDate || hoje(), p_valor: p.value, p_forma: ({ BOLETO: "Boleto", PIX: "Pix", CREDIT_CARD: "Cartão" } as Row)[p.billingType] || "Asaas" });
      if (r.error) throw r.error;
      await depoisDePagar(b.id);
    } else if (t === "PAYMENT_REFUNDED") {
      const b = await achar(p.id, p.externalReference); if (b) await muda("cobrancas", b.id, { status: "estornada" });
    } else if (t === "PAYMENT_DELETED") {
      const b = await achar(p.id, p.externalReference); if (b && b.status === "aberta") await muda("cobrancas", b.id, { status: "cancelada" });
    } else if (t.startsWith("INVOICE_")) {
      const b = await um("cobrancas", nf.id, "nf_id") || await achar(nf.payment, nf.externalReference); if (!b) return;
      if (t === "INVOICE_ERROR") return await muda("cobrancas", b.id, { nf_id: nf.id, nf_status: "erro", nf_erro: String(nf.statusDescription || "a prefeitura recusou a nota").slice(0, 500) });
      if (t === "INVOICE_CANCELED") return await muda("cobrancas", b.id, { nf_status: "cancelada" });
      if (t !== "INVOICE_AUTHORIZED") return;
      await muda("cobrancas", b.id, { nf_id: nf.id, nf_status: "emitida", nf_numero: nf.number || null, nf_pdf: link(nf.pdfUrl) || null, nf_xml: link(nf.xmlUrl) || null, nf_erro: null });
      if (b.nf_email_em) return;
      const c = await um("condominios", b.condominio_id), para = await emails(b.condominio_id, "cobranca");
      const erro = await email(para, `Nota fiscal${nf.number ? " nº " + nf.number : ""} – ${b.descricao}`, pagina("Nota fiscal emitida", `<p>A nota fiscal dos serviços prestados ao condomínio <b>${esc(c?.nome)}</b> já está disponível.</p>${tabela([["Nota fiscal nº", nf.number], ["Referente a", b.descricao], ["Valor", real(b.valor)], ["Recibo nº", b.recibo_numero]])}`, ["Baixar a nota fiscal", link(nf.pdfUrl)]));
      await muda("cobrancas", b.id, erro ? { nf_erro: "Nota emitida, mas o e-mail não saiu: " + erro } : { nf_email_em: new Date().toISOString() });
    }
  }

  async function acao(u: { id: string }, b: Row): Promise<Response> {
    const papel = (await um("equipe", u.id, "user_id"))?.papel, equipe = papel === "admin" || papel === "fin", id = Number(b.id);
    if (b.acao === "avisar_devolutiva") {
      const r = await db.from("fin_acessos").select("condominio_id").eq("user_id", u.id).eq("ativo", true); if (r.error) throw r.error;
      return json({ ok: true, envios: (await avisarDevolutiva(b.ids, r.data.map((x: Row) => x.condominio_id))).map((x) => ({ erro: x.erro })) });
    }
    if (!equipe) return json({ erro: "sem permissão" }, 403);
    switch (b.acao) {
      case "estado": return json({ ok: true, email: !!(env("EMAIL_REMETENTE") && (env("RESEND_API_KEY") || env("MAILERSEND_API_KEY"))), asaas: !!env("ASAAS_API_KEY"), teste: !/\/\/api\.asaas\.com/.test(env("ASAAS_URL")), webhook: env("ASAAS_WEBHOOK_TOKEN").length >= 32 });
      case "enviar_reembolso": return json({ ok: true, envios: await enviarReembolso(b.ids) });
      case "avisar_baixa": return json({ ok: true, envios: await avisarBaixa(id) });
      case "cobrar": return json({ ok: true, envios: await cobrar(b.ids) });
      case "pagou": return json({ ok: true, envios: await depoisDePagar(id) });
      case "nf": { const erro = await pedirNF(id); return json({ ok: !erro, erro }); }
      case "cancelar_cobranca": await cancelar(id); return json({ ok: true });
      case "nova_senha": {
        if (papel !== "admin") return json({ erro: "sem permissão" }, 403);
        const r = await db.from("fin_acessos").select("user_id").eq("user_id", String(b.user_id)).limit(1);
        if (r.error || !r.data.length || await um("equipe", String(b.user_id), "user_id")) return json({ erro: "Acesso não encontrado" }, 404);
        if (String(b.senha || "").length < 8) return json({ erro: "A senha precisa ter 8 caracteres ou mais" }, 400);
        const s = await db.auth.admin.updateUserById(String(b.user_id), { password: String(b.senha) }); return s.error ? json({ erro: "Não consegui trocar a senha" }, 500) : json({ ok: true });
      }
    }
    return json({ erro: "ação desconhecida" }, 400);
  }

  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    if (req.method !== "POST") return json({ erro: "use POST" }, 405);
    let b: Row; try { b = await req.json(); } catch { return json({ erro: "pedido inválido" }, 400); }
    const tk = req.headers.get("asaas-access-token");
    if (tk !== null) {
      const certo = env("ASAAS_WEBHOOK_TOKEN"); if (certo.length < 32 || tk !== certo) return json({ erro: "não autorizado" }, 401);
      const evId = String(b.id || "").slice(0, 200); if (!evId) return json({ ok: true });
      const novo = await db.from("fin_webhooks").insert({ id: evId, evento: String(b.event || "").slice(0, 80) });
      if (novo.error) return novo.error.code === "23505" ? json({ ok: true, repetido: true }) : json({ erro: "tente de novo" }, 500);
      try { await aviso(b); return json({ ok: true }); }
      catch (e) { console.error("aviso", b.event, e); await db.from("fin_webhooks").delete().eq("id", evId); return json({ erro: "tente de novo" }, 500); }
    }
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""); if (!jwt) return json({ erro: "entre no portal" }, 401);
    const u = await db.auth.getUser(jwt); if (u.error || !u.data?.user) return json({ erro: "entre no portal de novo" }, 401);
    try { return await acao(u.data.user, b); } catch (e) { console.error("ação", b.acao, e); return json({ erro: (e as Error).message || "não deu certo" }, 500); }
  };
}

if (import.meta.main) Deno.serve(criar(createClient(env("SUPABASE_URL"), chave(), { auth: { persistSession: false } })));
