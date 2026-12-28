# ASTRA AI

Assistente web de conversa, responsivo para celular e computador, com backend Node.js.

## Publicação no Render

O repositório usa Blueprint. O arquivo `render.yaml` configura um serviço Node.js que entrega a interface e a API no mesmo endereço.

1. Abra o painel do Render e entre no Blueprint que está conectado a este repositório.
2. Sincronize o Blueprint com o repositório para aplicar a mudança de **Static Site** para **Web Service (Node)**.
3. Aguarde o deploy terminar e abra a URL `.onrender.com`.
4. No serviço, abra **Environment** e adicione as variáveis abaixo.

## Configurar o provedor de IA

O backend aceita provedores compatíveis com a API Chat Completions. Configure no Render:

| Variável | Valor |
|---|---|
| `AI_BASE_URL` | URL base da API, por exemplo terminando em `/v1` |
| `AI_MODEL` | Identificador exato do modelo oferecido pelo provedor |
| `AI_API_KEY` | Chave privada gerada pelo provedor |
| `AI_PROVIDER_NAME` | Nome para exibição/log, opcional |

Depois de salvar as variáveis, o Render reinicia o serviço. Confira `/api/status`: `aiConfigured` deve aparecer como `true`.

**Segurança:** nunca coloque `AI_API_KEY` no HTML, JavaScript, ZIP público ou GitHub. Ela deve existir somente como variável secreta no servidor Render. Não envie sua chave nesta conversa. Serviços de IA podem cobrar por uso; peça a um responsável para configurar a conta e limites de gastos antes de ativar qualquer cobrança.

## API

- `GET /api/status` — informa se o servidor e a configuração do provedor estão ativos.
- `POST /api/chat` — recebe `{ "message": "...", "history": [] }` e devolve `{ "reply": "..." }`.

O servidor limita o tamanho das mensagens, mantém um limite básico de solicitações por IP e não registra o conteúdo das conversas em banco de dados. O histórico atual fica apenas na memória da página e é perdido ao recarregar.

## Desenvolvimento local

Requer Node.js 20 ou superior.

```bash
npm install
npm start
```

Abra `http://localhost:10000`. Sem as três variáveis obrigatórias do provedor, a API informa que a IA ainda não foi configurada.
