import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { title: "Política de privacidade — LeadHunter" },
      { name: "description", content: "Como o LeadHunter trata dados comerciais de empresas, conforme a LGPD." },
      { property: "og:title", content: "Política de privacidade — LeadHunter" },
      { property: "og:description", content: "Como o LeadHunter trata dados comerciais de empresas, conforme a LGPD." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Privacy,
});

const SECTIONS = [
  ["Quais dados tratamos", "Somente informações comerciais públicas de empresas: nome, segmento, endereço comercial, telefone, WhatsApp, e-mail comercial, site e perfis em redes sociais. Não coletamos dados pessoais sensíveis nem informações que não sejam necessárias para o contato comercial."],
  ["De onde vêm os dados", "De planilhas importadas e cadastros feitos pelo próprio usuário a partir de fontes públicas. Cada registro guarda a fonte e a data de entrada, e a verificação de site registra quando foi feita."],
  ["Para que usamos", "Para identificar oportunidades de serviços digitais e organizar o contato comercial com a empresa (legítimo interesse, art. 7º, IX da LGPD). Nenhuma mensagem é enviada automaticamente."],
  ["Seus direitos", "Qualquer empresa ou responsável pode pedir a correção, a exclusão dos dados ou para não ser mais contatado. Pedidos de não abordagem ficam registrados e bloqueiam a geração de mensagens."],
  ["Segurança", "O acesso exige login, e cada usuário só vê os próprios registros. Os dados ficam em banco protegido com regras de acesso por usuário."],
  ["Contato", "Para exercer seus direitos, entre em contato com o responsável por esta plataforma pelos canais informados na abordagem recebida."],
];

function Privacy() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <Link to="/" className="text-sm text-primary hover:underline">
        ← LeadHunter
      </Link>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">Política de privacidade</h1>
      <p className="mt-2 text-sm text-muted-foreground">Tratamento de dados conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>
      <div className="mt-10 space-y-8">
        {SECTIONS.map(([title, text]) => (
          <section key={title}>
            <h2 className="font-semibold">{title}</h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">{text}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
