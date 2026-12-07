# 💖 Jogo da Memória BLACKPINK

Jogo da memória com tema BLACKPINK, feito só com HTML, CSS e JavaScript (sem frameworks).

**▶ Jogue agora:** https://profalissondev.github.io/memoria-blackpink/

## Como funciona
- Tabuleiro 4x4 com 8 pares: Jisoo, Jennie, Rosé, Lisa, coroa, coração, lightstick e microfone.
- Contador de jogadas, cronômetro e cartas que viram em 3D.
- Ranking Top 10 online (Cloud Firestore), ordenado por menos jogadas e, no empate, menor tempo.
- Se o Firebase estiver fora do ar, o jogo continua funcionando com um ranking salvo no próprio aparelho.

## Estrutura
```
memoria-blackpink/
├── index.html              # página do jogo
├── style.css               # visual (preto e rosa, responsivo)
├── script.js               # lógica do jogo
├── firebase.js             # ranking no Cloud Firestore
├── .nojekyll               # GitHub Pages serve os arquivos sem Jekyll
├── firebase.json           # aponta para as regras e o índice do Firestore
├── .firebaserc             # projeto Firebase padrão
├── firestore.rules         # regras de segurança do ranking
├── firestore.indexes.json  # índice (jogadas ↑, tempo ↑)
└── .vscode/                # Live Server + Prettier
```
O site é publicado pelo GitHub Pages a partir da raiz da branch `main`.

## Rodar localmente
1. Abra a pasta no VS Code e instale as extensões recomendadas (**Live Server** e **Prettier**).
2. Abra o `index.html` e clique em **Go Live** na barra de status (canto inferior direito).
3. O jogo abre em http://127.0.0.1:5500

> Abrir o `index.html` com dois cliques não funciona: o jogo usa módulos JavaScript, que precisam de um servidor.

## Publicar as regras do Firestore
```
firebase deploy --only firestore
```
