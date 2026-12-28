# ASTRA AI

Assistente web de conversa, responsivo para celular e computador, com frontend estático e API Node.js separados.

## Publicação no Render

O Blueprint mantém o site atual e cria um segundo serviço para o backend:

- **astra-ai** — site estático (mantém o endereço público atual).
- **astra-ai-api** — servidor Node.js com a rota de conversa.

1. Abra o Blueprint conectado a este repositório no Render.
2. Sincronize o Blueprint para criar o novo serviço `astra-ai-api`.
3. Aguarde o deploy do serviço e confirme que a URL dele é `https://astra-ai-api.onrender.com`. Se o Render gerar outro endereço, atualize a constante `API_BASE` em `public/app.js` para esse endereço.
4. No serviço `astra-ai-api`, abra **Environment** e configure as variáveis abaixo.

## Configurar o provedor de IA

O backend aceita provedores compatíveis com a API Chat Completions:

| Variável | Valor |
|---|---|
| `AI_BASE_URL` | URL base da API, por exemplo terminando em `/v1` |
| `AI_MODEL` | Identificador exato do modelo oferecido pelo provedor |
| `AI_API_KEY` | Chave privada gerada pelo provedor |
| `AI_PROVIDER_NAME` | Nome para exibição, opcional |
| `ASTRA_FRONTEND_ORIGIN` | `https://astra-ai-hwam.onrender.com` |

Depois de salvar as variáveis, o Render reinicia o serviço. Confira `https://astra-ai-api.onrender.com/api/status`: `aiConfigured` deve aparecer como `true`.

**Segurança:** nunca coloque `AI_API_KEY` no HTML, JavaScript, ZIP público ou GitHub. Ela deve existir somente como variável secreta no servidor Render. Não envie sua chave nesta conversa. Serviços de IA podem cobrar por uso; peça a um responsável para configurar a conta e limites de gastos antes de ativar qualquer cobrança.

## API

- `GET /api/status` — informa se o servidor e o provedor estão configurados.
- `POST /api/chat` — recebe `{ "message": "...", "history": [], "summary": "..." }` e transmite a resposta em Server-Sent Events (SSE).
- `POST /api/summarize` — atualiza um resumo compacto do contexto antigo para conversas longas, também em SSE.

O frontend mantém até 100 mensagens na conversa. Para respeitar provedores que aceitam no máximo 12 mensagens por requisição, ele resume mensagens antigas e envia o resumo junto das mensagens recentes. O resumo e o histórico ficam salvos localmente no navegador, no dispositivo do usuário. Limpar os dados do navegador remove esse histórico; não há sincronização entre dispositivos nem armazenamento em banco de dados.

O servidor limita o tamanho das mensagens, aplica um limite básico de solicitações por IP e não salva conversas em banco de dados. O histórico fica apenas na memória da página e é perdido ao recarregar.

## Desenvolvimento local

Requer Node.js 20 ou superior.

```bash
npm install
npm start
```

O frontend publicado aponta para o backend em `https://astra-ai-api.onrender.com`. Para desenvolvimento local, altere temporariamente `API_BASE` em `public/app.js` para `http://localhost:10000`.
