
"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
} from "recharts";

// Dados necessários para montar os gráficos.
type VagaGrafico = {
  status: string;
  modalidade: string | null;
  data_candidatura: string | null;
  created_at: string;
};

type DashboardGraficosProps = {
  vagas: VagaGrafico[];
  ano: number;
};

// Nomes amigáveis para os status armazenados no banco.
const nomesStatus: Record<string, string> = {
  SALVA: "Salva",
  CANDIDATEI: "Candidatei",
  PROCESSO: "Em processo",
  ENTREVISTA: "Entrevista",
  APROVADO: "Aprovado",
  REJEITADO: "Rejeitado",
};

// Nomes amigáveis para as modalidades.
const nomesModalidade: Record<string, string> = {
  REMOTO: "Remoto",
  HIBRIDO: "Híbrido",
  PRESENCIAL: "Presencial",
};

const cores = [
  "#2563eb",
  "#16a34a",
  "#9333ea",
  "#ea580c",
  "#0891b2",
  "#dc2626",
];

// Obtém o ano e o mês de uma data considerando o fuso brasileiro.
function obterChaveMesBrasil(data: string): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date(data));

  const valores = Object.fromEntries(
    partes.map(({ type, value }) => [type, value])
  );

  return `${valores.year}-${valores.month}`;
}

// Monta os 12 meses do ano selecionado.
function criarDadosMensais(vagas: VagaGrafico[], ano: number) {
  const meses = Array.from({ length: 12 }, (_, indice) => {
    const mes = String(indice + 1).padStart(2, "0");

    // Utiliza UTC para evitar alterações no mês por causa do fuso horário.
    const data = new Date(Date.UTC(ano, indice, 15));

    return {
      chave: `${ano}-${mes}`,
      mes: data.toLocaleDateString("pt-BR", {
        month: "short",
        timeZone: "UTC",
      }),
      quantidade: 0,
    };
  });

  // Conta as vagas cadastradas em cada mês.
  vagas.forEach((vaga) => {
    if (!vaga.created_at) return;

    const chave = obterChaveMesBrasil(vaga.created_at);

    const mesEncontrado = meses.find(
      (mes) => mes.chave === chave
    );

    if (mesEncontrado) {
      mesEncontrado.quantidade += 1;
    }
  });

  return meses;
}

export default function DashboardGraficos({
  vagas,
  ano,
}: DashboardGraficosProps) {
  // Quantidade de vagas por status.
  const dadosStatus = Object.entries(nomesStatus).map(
    ([status, nome]) => ({
      nome,
      quantidade: vagas.filter(
        (vaga) => vaga.status === status
      ).length,
    })
  );

  // Quantidade de vagas por modalidade.
  const contagemModalidade: Record<string, number> = {};

  vagas.forEach((vaga) => {
    const modalidade = vaga.modalidade || "NAO_INFORMADA";

    contagemModalidade[modalidade] =
      (contagemModalidade[modalidade] ?? 0) + 1;
  });

  const dadosModalidade = Object.entries(
    contagemModalidade
  ).map(([modalidade, quantidade]) => ({
    nome:
      nomesModalidade[modalidade] ??
      (modalidade === "NAO_INFORMADA"
        ? "Não informada"
        : modalidade),
    quantidade,
  }));

  // Evolução mensal das vagas cadastradas no ano selecionado.
  const dadosMensais = criarDadosMensais(vagas, ano);

  if (vagas.length === 0) {
    return (
      <section className="mt-8 rounded-xl border bg-white p-6">
        <h2 className="text-xl font-bold">
          Análise das vagas - {ano}
        </h2>

        <p className="mt-2 text-gray-600">
          Não existem vagas cadastradas neste ano para gerar os gráficos.
        </p>
      </section>
    );
  }

  return (
    <section className="mt-8 space-y-6">
      <h2 className="text-xl font-bold">
        Análise das vagas - {ano}
      </h2>

      {/* Gráfico de vagas cadastradas por mês. */}
      <article className="rounded-xl border bg-white p-5">
        <h3 className="mb-1 font-semibold">
          Evolução mensal das vagas cadastradas
        </h3>

        <p className="mb-4 text-sm text-gray-500">
          Distribuição das vagas cadastradas ao longo de {ano}.
        </p>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dadosMensais}>
              <CartesianGrid strokeDasharray="3 3" />

              <XAxis dataKey="mes" />

              <YAxis allowDecimals={false} />

              <Tooltip
                formatter={(valor) => [
                  valor,
                  "Vagas cadastradas",
                ]}
              />

              <Line
                type="monotone"
                dataKey="quantidade"
                name="Vagas cadastradas"
                stroke="#2563eb"
                strokeWidth={3}
                dot={{ r: 4 }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </article>

      {/* Gráficos de status e modalidade. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Gráfico de vagas por status. */}
        <article className="rounded-xl border bg-white p-5">
          <h3 className="mb-4 font-semibold">
            Vagas por status
          </h3>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dadosStatus}>
                <CartesianGrid strokeDasharray="3 3" />

                <XAxis dataKey="nome" />

                <YAxis allowDecimals={false} />

                <Tooltip />

                <Bar
                  dataKey="quantidade"
                  name="Quantidade"
                  fill="#2563eb"
                  radius={[5, 5, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* Gráfico de vagas por modalidade. */}
        <article className="rounded-xl border bg-white p-5">
          <h3 className="mb-4 font-semibold">
            Vagas por modalidade
          </h3>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={dadosModalidade}
                  dataKey="quantidade"
                  nameKey="nome"
                  cx="50%"
                  cy="45%"
                  outerRadius={85}
                  label={({ name, percent }) =>
                    `${name}: ${((percent ?? 0) * 100).toFixed(0)}%`
                  }
                >
                  {dadosModalidade.map((item, indice) => (
                    <Cell
                      key={item.nome}
                      fill={cores[indice % cores.length]}
                    />
                  ))}
                </Pie>

                <Tooltip />

                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </article>
      </div>
    </section>
  );
}
