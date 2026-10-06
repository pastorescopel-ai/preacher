# Preacher

App de pregação (PWA): esboço em tópicos, relógio e timer com cores, versículo base, telão sincronizado e nuvem com Supabase.

- Rodar local: `python3 -m http.server 8765` e abrir `http://localhost:8765`.
- Telão: abrir `/projetor.html` no computador do datashow e entrar com a mesma conta.
- Backend: Supabase (tabelas `messages` e `live_state`, com RLS por usuário). A chave em `config.js` é a publicável.
