# Počítadlo

A score counter for games played in rounds, such as Ligretto or Scrabble. One person keeps the score on one phone. The UI is in Czech.

Open it at <https://linhavo.github.io/pocitadlo/> and add it to the home screen. After the first open, it works without a signal.

## Use

1. Add the players in seating order and tap **Hrát**.
2. Type the score of the highlighted player and tap **Další**. For a negative score, tap **±**. For zero, tap only **Další**.
3. When every player has a score, the next round starts by itself.
4. When the game is over, tap **Konec** to see the results. A tournament opens them by itself after its last round.
5. Tap **Nová hra** to clear the scores and play again with the same players. The finished game stays in **Odehrané hry**, which opens from the results and from **Hráči**. **Zpět do hry** returns to the game and keeps the scores.

- For a tournament, set **Turnaj: počet kol** on the players screen. You can change it during a game, for example to add rounds. Empty means no limit.
- To enter scores out of order, tap a player.
- To see all rounds, tap **Kola**. The results show the same table.
- To correct a score, tap it in that table, type the new score and tap **Další**.
- To add or remove a player during a game, tap **Hráči**. A removed player who comes back gets their scores back.
- The crown marks the highest total. The app has no mode for games where the lowest total wins.

## Design

- Static files with no build step, dependencies or server state. Scores and finished games stay in the browser's `localStorage`, so they do not move to another phone, and clearing the site data deletes them.
- `game.js` holds the rules of one game. `session.js` holds what happens around it: players, finished games and starting over. Neither touches the DOM or storage, so the tests cover them.
- `app.js` draws the state, saves it to `localStorage` after every tap and takes over changes from another open tab.
- `sw.js` serves the app from a cache. A new version shows on the second start after a deploy. When you add a file, add it to `FILES` there; a test checks it.
- Paths are relative, because GitHub Pages serves the app under `/pocitadlo/`.

## Run locally

```bash
python3 -m http.server 8100   # http://localhost:8100
node --test
```

## Deploy

GitHub Pages serves the root of `main`, so a push to `main` deploys the app.
