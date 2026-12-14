
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";

import AppLayout from "@/components/AppLayout";
import { exigirUsuario } from "@/utils/supabase/proteger-rota";
import { createClient } from "@/utils/supabase/server";
import DashboardGraficos from "@/components/DashboardGraficos";

// Parâmetros recebidos pela URL.
// Exemplo: /dashboard?ano=2025
type DashboardPageProps = {
  searchParams: Promise<{
    ano?: string | string[];
  }>;
};

// Retorna o ano de uma data considerando o fuso horário brasileiro.
function obterAnoBrasil(data: string | Date): number {
  return Number(
    new Intl.DateTimeFormat("pt-BR", {
      year: "numeric",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(data))
  );
}

// Calcula o início de um ano no fuso de São Paulo
// e retorna a data correspondente em UTC.
// Isso permite filtrar corretamente o ano, inclusive em registros antigos.
function inicioAnoBrasilEmUtc(ano: number): string {
  const instanteReferencia = Date.UTC(ano, 0, 1);

  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instanteReferencia));

  const valores = Object.fromEntries(
    partes.map(({ type, value }) => [type, value])
  ) as Record<string, string>;

  // Interpreta os componentes da data brasileira como UTC
  // para descobrir a diferença de fuso horário.
  const dataLocalComoUtc = Date.UTC(
    Number(valores.year),
    Number(valores.month) - 1,
    Number(valores.day),
    Number(valores.hour),
    Number(valores.minute),
    Number(valores.second)
  );

  const diferencaFuso = dataLocalComoUtc - instanteReferencia;

  return new Date(instanteReferencia - diferencaFuso).toISOString();
}

// Dashboard principal do Controle de Vagas.
export default function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  return (
    <AppLayout>
      <Suspense
        fallback={
          <p className="text-gray-500">
            Carregando dashboard...
          </p>
        }
      >
        <ConteudoDashboard searchParams={searchParams} />
      </Suspense>
    </AppLayout>
  );
}

// Busca os indicadores e as vagas recentes no Supabase.
async function ConteudoDashboard({
  searchParams,
}: DashboardPageProps) {
  // Permite utilizar dados da requisição atual com Cache Components.
  await connection();

  // Obtém os parâmetros da URL.
  const parametros = await searchParams;

  // Identifica o ano atual no fuso brasileiro.
  const anoAtual = obterAnoBrasil(new Date());

  // Garante que somente usuários autenticados acessem o dashboard.
  await exigirUsuario();

  const supabase = await createClient();

  // Busca a primeira vaga cadastrada para descobrir
  // qual é o ano mais antigo disponível.
  const resultadoAnoInicial = await supabase
    .from("vagas")
    .select("created_at")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const anoMaisAntigo = resultadoAnoInicial.data?.created_at
    ? Math.min(
        obterAnoBrasil(resultadoAnoInicial.data.created_at),
        anoAtual
      )
    : anoAtual;

  // Gera os anos disponíveis em ordem decrescente.
  const anosDisponiveis = Array.from(
    {
      length: Math.max(1, anoAtual - anoMaisAntigo + 1),
    },
    (_, indice) => anoAtual - indice
  );

  // Trata o parâmetro recebido pela URL.
  const anoRecebido = Array.isArray(parametros.ano)
    ? parametros.ano[0]
    : parametros.ano;

  const anoInformado = Number(anoRecebido);

  // Utiliza o ano informado somente se ele for válido
  // e estiver entre os anos disponíveis.
  const anoSelecionado =
    anoRecebido &&
    Number.isInteger(anoInformado) &&
    anosDisponiveis.includes(anoInformado)
      ? anoInformado
      : anoAtual;

  // Define o intervalo de datas do ano selecionado.
  // O limite final é exclusivo para evitar problemas
  // com horários do último dia do ano.
  const inicioAno = inicioAnoBrasilEmUtc(anoSelecionado);
  const inicioProximoAno = inicioAnoBrasilEmUtc(
    anoSelecionado + 1
  );

  // Busca as informações considerando somente o ano selecionado.
  const [
    resultadoTotal,
    resultadoCandidaturas,
    resultadoProcessos,
    resultadoEntrevistas,
    resultadoRecentes,
    resultadoGraficos,
  ] = await Promise.all([
    // Total de vagas cadastradas no ano.
    supabase
      .from("vagas")
      .select("id", { count: "exact", head: true })
      .gte("created_at", inicioAno)
      .lt("created_at", inicioProximoAno),

    // Total de candidaturas enviadas no ano.
    supabase
      .from("vagas")
      .select("id", { count: "exact", head: true })
      .eq("status", "CANDIDATEI")
      .gte("created_at", inicioAno)
      .lt("created_at", inicioProximoAno),

    // Total de processos seletivos no ano.
    supabase
      .from("vagas")
      .select("id", { count: "exact", head: true })
      .eq("status", "PROCESSO")
      .gte("created_at", inicioAno)
      .lt("created_at", inicioProximoAno),

    // Total de entrevistas no ano.
    supabase
      .from("vagas")
      .select("id", { count: "exact", head: true })
      .eq("status", "ENTREVISTA")
      .gte("created_at", inicioAno)
      .lt("created_at", inicioProximoAno),

    // Cinco vagas mais recentes daquele ano.
    supabase
      .from("vagas")
      .select("id, empresa, cargo, status, created_at")
      .gte("created_at", inicioAno)
      .lt("created_at", inicioProximoAno)
      .order("created_at", { ascending: false })
      .limit(5),

    // Dados utilizados nos gráficos.
    // created_at também é enviado para permitir
    // que os gráficos utilizem o mesmo ano de referência.
    supabase
      .from("vagas")
      .select("status, modalidade, data_candidatura, created_at")
      .gte("created_at", inicioAno)
      .lt("created_at", inicioProximoAno),
  ]);

  // Identifica falhas para não apresentar indicadores incorretos.
  const erroConsulta =
    resultadoAnoInicial.error ||
    resultadoTotal.error ||
    resultadoCandidaturas.error ||
    resultadoProcessos.error ||
    resultadoEntrevistas.error ||
    resultadoRecentes.error ||
    resultadoGraficos.error;

  if (erroConsulta) {
    console.error("Erro ao carregar dashboard:", erroConsulta);

    return (
      <main>
        <h1 className="text-2xl font-bold text-gray-900">
          Dashboard
        </h1>

        <p role="alert" className="mt-4 text-red-600">
          Não foi possível carregar os indicadores.
          Confira o terminal do Next.js para ver os detalhes do erro.
        </p>

        <Link
          href="/vagas"
          className="mt-4 inline-block rounded-lg border px-4 py-2 hover:bg-gray-100"
        >
          Ver minhas vagas
        </Link>
      </main>
    );
  }

  // Converte os resultados das consultas em números.
  const total = resultadoTotal.count ?? 0;
  const candidaturas = resultadoCandidaturas.count ?? 0;
  const processos = resultadoProcessos.count ?? 0;
  const entrevistas = resultadoEntrevistas.count ?? 0;

  const vagasRecentes = resultadoRecentes.data ?? [];
  const dadosGraficos = resultadoGraficos.data ?? [];

  // Traduz os status para nomes mais amigáveis.
  const nomesStatus: Record<string, string> = {
    SALVA: "Salva",
    CANDIDATEI: "Candidatei",
    PROCESSO: "Processo seletivo",
    ENTREVISTA: "Entrevista",
    APROVADO: "Aprovado",
    REJEITADO: "Rejeitado",
  };

  // Define os cartões de indicadores do dashboard.
  const indicadores = [
    {
      titulo: "Total de vagas",
      valor: total,
      descricao: "Oportunidades cadastradas",
    },
    {
      titulo: "Candidaturas",
      valor: candidaturas,
      descricao: "Candidaturas enviadas",
    },
    {
      titulo: "Em processo",
      valor: processos,
      descricao: "Processos seletivos ativos",
    },
    {
      titulo: "Entrevistas",
      valor: entrevistas,
      descricao: "Vagas com entrevista",
    },
  ];

  return (
    <main>
      {/* Cabeçalho do dashboard */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Dashboard
          </h1>

          <p className="mt-1 text-gray-600">
            Acompanhe o resumo das suas oportunidades profissionais.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {/* Seleção do ano */}
          <form
            method="GET"
            className="flex flex-wrap items-end gap-2"
          >
            <div>
              <label
                htmlFor="ano"
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                Ano de cadastro
              </label>

              <select
                id="ano"
                name="ano"
                defaultValue={String(anoSelecionado)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                {anosDisponiveis.map((ano) => (
                  <option key={ano} value={ano}>
                    {ano}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 hover:bg-gray-100"
            >
              Filtrar
            </button>
          </form>

          {/* Botão para cadastrar nova vaga */}
          <Link
            href="/vagas/nova"
            className="rounded-lg bg-black px-5 py-2 font-medium text-white hover:bg-gray-800"
          >
            + Nova vaga
          </Link>
        </div>
      </div>

      {/* Cartões com indicadores do ano selecionado */}
      <section
        aria-label="Resumo das vagas"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {indicadores.map((indicador) => (
          <article
            key={indicador.titulo}
            className="rounded-xl border bg-white p-5 shadow-sm"
          >
            <p className="text-sm font-medium text-gray-600">
              {indicador.titulo}
            </p>

            <p className="mt-3 text-3xl font-bold text-gray-900">
              {indicador.valor}
            </p>

            <p className="mt-2 text-sm text-gray-500">
              {indicador.descricao}
            </p>
          </article>
        ))}
      </section>

      {/* Lista das cinco vagas mais recentes */}
      <section className="mt-8 rounded-xl border bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Vagas recentes
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Suas últimas oportunidades cadastradas em {anoSelecionado}.
            </p>
          </div>

          <Link
            href="/vagas"
            className="text-sm font-medium text-blue-700 hover:underline"
          >
            Ver todas
          </Link>
        </div>

        {vagasRecentes.length === 0 ? (
          <div className="rounded-lg bg-gray-50 p-6 text-center">
            <p className="font-medium text-gray-700">
              Você ainda não cadastrou nenhuma vaga em {anoSelecionado}.
            </p>

            <Link
              href="/vagas/nova"
              className="mt-3 inline-block text-sm font-medium text-blue-700 hover:underline"
            >
              Cadastrar primeira vaga
            </Link>
          </div>
        ) : (
          <div className="divide-y">
            {vagasRecentes.map((vaga) => (
              <article
                key={vaga.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"
              >
                <div>
                  <h3 className="font-medium text-gray-900">
                    {vaga.cargo}
                  </h3>

                  <p className="mt-1 text-sm text-gray-600">
                    {vaga.empresa}
                  </p>

                  <p className="mt-1 text-xs text-gray-500">
                    Cadastrada em{" "}
                    {new Date(vaga.created_at).toLocaleDateString("pt-BR")}
                  </p>
                </div>

                <span className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700">
                  {nomesStatus[vaga.status] ?? vaga.status}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Gráficos alimentados pelos dados do ano selecionado */}
      <DashboardGraficos
        vagas={dadosGraficos}
        ano={anoSelecionado}
      />
    </main>
  );
}
