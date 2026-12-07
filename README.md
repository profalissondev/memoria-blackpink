# 💖 Jogo da Memória BLACKPINK

Jogo da memória com tema BLACKPINK, feito só com HTML, CSS e JavaScript (sem frameworks).

**▶ Jogue agora:** https://profalissondev.github.io/memoria-blackpink/

## Como funciona
- Tabuleiro 4x4 com 8 pares: Jisoo, Jennie, Rosé, Lisa, coroa, coração, lightstick e microfone.
- Contador de jogadas, cronômetro e cartas que viram em 3D.
- Ranking Top 10 online (Cloud Firestore), ordenado por menos jogadas e, no empate, menor tempo.
- Se o Firebase estiver fora do ar, o jogo continua funcionando com um ranking salvo no próprio aparelho.

## Estrutura
- `docs/`: o site, publicado pelo GitHub Pages
- `firestore.rules` e `firestore.indexes.json`: regras de segurança e índice do ranking

## Rodar localmente
Na pasta do projeto: `python -m http.server 8000 --directory docs` e abra http://localhost:8000
