# AgroSafe

Controle de acesso a granjas com verificação de **vazio sanitário**.

Quem esteve em uma granja precisa esperar um período antes de entrar em outra, para não
transportar doenças entre os plantéis. O AgroSafe calcula esse prazo e informa se a entrada
pode ser liberada e, se não puder, quando poderá.

![Portaria bloqueando quem veio de outra granja e a liberação justificada pelo gestor](docs/images/portaria.gif)

**O que tem aqui:** React, TypeScript, Fastify, PostgreSQL e Prisma · reconhecimento facial que roda no
navegador · 3 perfis de acesso e auditoria · testes unitários, de API com banco real e de ponta a ponta.

> Projeto de portfólio, com pessoas e granjas fictícias. **[Abrir a demonstração online](https://agrosafe-demo.vercel.app)**: entre como gestor ou porteiro com um clique. O servidor gratuito dorme sem uso, então a primeira abertura pode levar cerca de um minuto.

> **English:** Access control for livestock farms. Anyone who visited one farm must wait before entering another, to avoid spreading animal diseases. The system identifies the person by face or CPF (the Brazilian ID number), calculates the waiting time, and allows or blocks the entry.

## Telas

- **Portaria:** identifica pelo rosto ou CPF e mostra LIBERADO ou BLOQUEADO, com o motivo e a contagem
  regressiva do prazo. Tem modo de tela cheia e já abre a câmera para a próxima pessoa.
- **Dentro agora:** quem e quais veículos estão em cada granja, há quanto tempo, e o registro de saída.
- **Painel:** entradas e bloqueios por dia e por granja, e quantas pessoas ainda estão em vazio.
- **Histórico:** todas as tentativas, com filtros e exportação em CSV.
- **Cadastros:** pessoas, veículos, empresas, granjas e usuários.
- **Auditoria:** quem criou, alterou, liberou ou exportou o quê.

As telas funcionam no celular e no computador, no tema claro e no escuro.

| Painel                                                           | Histórico                                                                 |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------- |
| ![Gráficos de entradas e bloqueios](docs/images/painel.png)      | ![Tentativas de entrada com motivo e saída](docs/images/historico.png)    |
| **Cadastros**                                                    | **Portaria no celular**                                                   |
| ![Lista de pessoas com CPF mascarado](docs/images/cadastros.png) | <img src="docs/images/celular.png" alt="Entrada bloqueada" width="240" /> |

## Como funciona

```mermaid
flowchart LR
  subgraph navegador [Navegador]
    camera[Câmera] --> modelos[Modelos faciais]
    telas[Telas em React]
  end
  subgraph servidor [API em Fastify]
    permissao[Sessão e perfil] --> regra[Regra do vazio sanitário]
    permissao --> rosto[Comparação de rostos]
  end
  modelos -- "assinatura de 128 números" --> permissao
  telas -- "granja, pessoa e veículo" --> permissao
  regra --> banco[(PostgreSQL)]
  rosto -- "assinaturas criptografadas" --> banco
```

A decisão de liberar é sempre da API:

```mermaid
flowchart TD
  inicio([Pedido de entrada]) --> dentro{Consta dentro de outra granja?}
  dentro -- Sim --> saida[Bloqueado até registrar a saída]
  dentro -- Não --> prazo{Já cumpriu o prazo da granja de destino?}
  prazo -- Sim --> liberado[Liberado]
  prazo -- Não --> gestor{Um gestor justificou a liberação?}
  gestor -- Sim --> excecao[Liberado por gestor, com auditoria]
  gestor -- Não --> bloqueado[Bloqueado, com contagem regressiva]
```

A mesma verificação vale para o veículo. O prazo é o da granja de destino e conta da última saída de
outra granja. Dois pedidos ao mesmo tempo para a mesma pessoa são avaliados um de cada vez.

## Decisões técnicas

| Decisão                                   | Por quê                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| O rosto identifica, mas não libera        | Um erro do modelo não pode furar a regra sanitária                       |
| Modelos faciais no navegador              | A foto nunca sai do aparelho, e o servidor não precisa de placa de vídeo |
| Assinaturas criptografadas pela aplicação | Quem copiar o banco sem a chave não lê a biometria                       |
| Sessão no banco, e não em JWT             | Desativar uma conta ou trocar a senha derruba o acesso na hora           |
| Histórico não é apagado, é anonimizado    | Atende a pedidos de exclusão sem perder o rastreamento de doenças        |
| Um pacote compartilhado                   | A regra sanitária e as validações são escritas e testadas uma vez só     |

## Estrutura

| Pasta             | Conteúdo                                       |
| ----------------- | ---------------------------------------------- |
| `apps/web`        | Interface: React, Vite e Tailwind CSS          |
| `apps/api`        | API: Fastify, Prisma e PostgreSQL              |
| `packages/shared` | Regra sanitária e validações usadas pelos dois |

## Reconhecimento facial

O rosto só **identifica** a pessoa. Quem libera a entrada é a regra do vazio sanitário, e quem não
for reconhecido, ou não quiser usar o rosto, é identificado pelo CPF.

1. O navegador encontra o rosto, pede uma piscada e procura sinais de foto impressa ou de tela.
2. O modelo SFace transforma o rosto em uma assinatura de 128 números. A imagem não sai do
   navegador.
3. A API compara a assinatura com as cadastradas. Se duas pessoas forem parecidas demais, ninguém é
   escolhido.
4. A entrada só é registrada como facial com o comprovante dessa identificação, que vale uma vez e
   por 5 minutos.

**Privacidade:** o cadastro exige consentimento, a assinatura é criptografada com AES-256-GCM e é
apagada quando o consentimento é revogado.

### Precisão medida

Medição com o próprio código do projeto em 4.400 fotos da base pública
[LFW](https://huggingface.co/datasets/logasja/lfw), que não acompanha o repositório:

| Teste                                                        | Resultado                |
| ------------------------------------------------------------ | ------------------------ |
| Dizer se duas fotos são da mesma pessoa, no melhor limite    | 99,5% de 2.195 pares     |
| Reconhecer quem cadastrou 3 fotos, entre 2.130 pessoas       | 227 de 228, sem trocas   |
| Reconhecer quem cadastrou 1 foto, entre 2.130 pessoas        | 1.230 de 1.310, 2 trocas |
| Estranhos aceitos por engano, comparados com as outras 2.129 | 20 de 2.130 (0,9%)       |

As três últimas linhas usam o limite do sistema (0,5), mais rígido que o melhor para pares: prefere
pedir o CPF a confundir pessoas. O limite foi escolhido com essas mesmas fotos, e o resultado em uma
portaria depende da câmera e da iluminação.

### Limites

- A prova de vida roda no navegador e dificulta o uso de uma foto, mas não barra um vídeo da pessoa
  piscando nem um computador adulterado. Por isso, o sistema pressupõe um porteiro presente.
- Gêmeos idênticos podem ser recusados no cadastro facial. Nesse caso, use o CPF.
- Fora do `localhost`, o navegador só libera a câmera em páginas com HTTPS.

Modelos: [SFace](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface)
(Apache 2.0) e os do pacote [Human](https://github.com/vladmandic/human) (MIT).

## Apagar dados pessoais

O administrador pode apagar nome, CPF, telefone, função, vínculos e rosto de um cadastro desativado.
As visitas ficam no histórico como "Pessoa removida", porque servem para rastrear doenças entre as
granjas. Quem ainda pode estar em vazio não pode ser apagado: bastaria um cadastro novo para escapar
do prazo. As justificativas são texto livre, então não devem citar nomes.

## Segurança

- **Login:** senhas com Argon2id, sessão de 12 horas em cookie que o JavaScript não lê e que, em
  produção, só trafega por HTTPS. Há limite de tentativas por endereço e por conta.
- **Permissões:** conferidas na API. Um teste percorre todas as rotas e exige login em cada uma.
- **Dados pessoais:** CPF mascarado nas listas e no CSV, respostas fora do cache, buscas fora do log e
  biometria criptografada.
- **Navegador:** a política de conteúdo (CSP) só aceita código do próprio site, e a página não abre
  dentro de outras.
- **Segredos:** ficam no `.env`, fora do repositório e do código enviado ao navegador.

Ainda não há verificação em duas etapas nem recuperação de senha: quem troca a senha é o administrador.

## Demonstração online

As telas ficam na Vercel, a API no Render e o banco no Neon. A Vercel repassa `/api` para o Render, e
assim o navegador fala com um endereço só e o cookie da sessão continua restrito ao próprio site.

Com `DEMO_MODE=true`, a API:

- abre os perfis de gestor e de porteiro com um clique, sem senha;
- só grava entradas e saídas: cadastros e biometria são recusados no servidor, e não só na tela;
- troca o texto das justificativas por um aviso, para um visitante não deixar recados aos outros;
- recria os dados fictícios a cada início e a cada 24 horas, e se recusa a iniciar em um banco com
  outros usuários, consentimentos ou rostos.

O servidor gratuito desliga sem uso, e o primeiro acesso pode levar cerca de um minuto. Enquanto ele
acorda, a página explica a espera e deixa testar a regra do vazio sanitário no próprio navegador. A
configuração está em [`render.yaml`](render.yaml) e [`vercel.json`](apps/web/vercel.json).

## Rodar localmente

Requisitos: Node.js 22 ou superior e PostgreSQL 17, instalado na máquina ou pelo Docker.

1. Copie `.env.example` para `.env`, troque a senha do banco nos dois lugares e defina
   `SEED_PASSWORD` e `FACE_KEY`.
2. Rode:

```bash
npm install
npm run db:setup # com Docker, use npm run db:up
npm run db:deploy
npm run db:seed
npm run db:demo # opcional: dois meses de movimento fictício
npm run dev
```

O `db:setup` pede a senha do usuário `postgres`, definida na instalação, e não a guarda.

A interface abre em <http://localhost:5173> e a API em <http://localhost:3333/api/health>.
O `db:seed` cria as contas `admin@`, `gestor@` e `portaria@agrosafe.example`, todas com a senha
de `SEED_PASSWORD`.

## Perfis

| Ação                                                                   | Portaria | Gestor | Administrador |
| ---------------------------------------------------------------------- | -------- | ------ | ------------- |
| Registrar entradas e saídas, cadastrar pessoas e veículos              | Sim      | Sim    | Sim           |
| Trocar ou apagar um rosto já cadastrado                                | Não      | Sim    | Sim           |
| Alterar cadastros, criar granjas e empresas                            | Não      | Sim    | Sim           |
| Liberar um bloqueio por prazo ou corrigir uma saída, com justificativa | Não      | Sim    | Não           |
| Exportar o histórico, com o CPF mascarado                              | Não      | Sim    | Sim           |
| Gerenciar usuários, ver a auditoria e apagar dados pessoais            | Não      | Não    | Sim           |

## Testes

- **Unitários:** regra sanitária, CPF e CNPJ, prova de vida, comparação de rostos e formatação.
- **API com banco:** permissões, bloqueios, criptografia, auditoria e entradas ao mesmo tempo.
- **Ponta a ponta:** portaria, perfis, cadastros, exportação, celular e acessibilidade (axe), sobre a
  versão de produção. O reconhecimento facial roda de verdade, com fotos de exemplo que piscam no
  lugar da câmera.

O GitHub Actions roda tudo a cada envio.

## Comandos

| Comando              | O que faz                                                                        |
| -------------------- | -------------------------------------------------------------------------------- |
| `npm run dev`        | Inicia a API e a interface                                                       |
| `npm test`           | Roda os testes que não usam banco                                                |
| `npm run test:db`    | Testa a API em um banco separado, o `agrosafe_test`                              |
| `npm run test:e2e`   | Usa o sistema no Chrome como uma pessoa usaria, em outro banco, o `agrosafe_e2e` |
| `npm run typecheck`  | Confere os tipos                                                                 |
| `npm run lint`       | Procura problemas no código                                                      |
| `npm run build`      | Gera a versão de produção                                                        |
| `npm run db:demo`    | Acrescenta pessoas e dois meses de movimento fictício                            |
| `npm run db:setup`   | Cria o usuário e o banco no PostgreSQL instalado                                 |
| `npm run db:up`      | Sobe o PostgreSQL pelo Docker                                                    |
| `npm run db:migrate` | Cria uma migração após mudar o schema                                            |

## Licença

[MIT](LICENSE). Os modelos faciais têm licenças próprias, citadas em
[Reconhecimento facial](#reconhecimento-facial).
