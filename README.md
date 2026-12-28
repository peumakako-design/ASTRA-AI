# ASTRA AI

Interface web de conversa da ASTRA AI, com layout responsivo inspirado em assistentes modernos de chat.

## O que está no repositório agora

- Interface em português, adaptada para celular e computador.
- Menu lateral com conversas recentes durante a sessão.
- Nova conversa, sugestões iniciais e envio por Enter.
- Layout escuro, área de mensagens e caixa de composição.
- Configuração inicial para publicar a interface como site estático no Render.

## Publicar a interface

1. Abra https://dashboard.render.com/ e entre na sua conta.
2. Escolha **New → Blueprint**.
3. Conecte o repositório `peumakako-design/ASTRA-AI`.
4. O Render vai ler o arquivo `render.yaml` e preparar o site estático.
5. Aguarde o deploy e abra o endereço `.onrender.com` fornecido pelo Render.

## Estado atual e limitações

Esta versão publica a **interface**. O servidor de IA, autenticação, armazenamento persistente de conversas e integração com um provedor de modelo ainda precisam ser conectados antes de funcionar como um ChatGPT completo. Sem essa integração, a tela abre, mas as respostas reais não estarão disponíveis.

Não coloque chaves privadas em arquivos públicos, no navegador ou no GitHub. As chaves de API devem ficar apenas como variáveis secretas no servidor. Nunca use uma chave Supabase `service_role` no frontend.

## Próximas etapas técnicas

- Adicionar o backend Node.js e configurar as rotas de chat.
- Configurar autenticação e banco de dados.
- Conectar um provedor de IA por variáveis de ambiente protegidas.
- Implementar histórico persistente e controles de conta.
