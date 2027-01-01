# Počítadlo

A score counter for games played in rounds, such as Ligretto or Scrabble. One person keeps the score on one phone. The UI is in Czech.

Open it at <https://linhavo.github.io/pocitadlo/> and add it to the home screen. After the first open, it works without a signal.

## Use

1. Add the players in seating order and tap **Hrát**.
2. Type the score of the highlighted player and tap **Další**. For a negative score, tap **±**. For zero, tap only **Další**.
3. When every player has a score, the next round starts by itself.
4. When the game is over, tap **Konec** to see the results. They open by themselves when the game reaches the end you set.
5. Tap **Nová hra** to save the game and open the players screen. Change the colors or players if you want, then tap **Hrát**. The finished game stays in **Odehrané hry**, which opens from the results and from **Hráči**. **Zpět do hry** returns to the game and keeps the scores.

- To end the game by itself, set **Po kolech** (number of rounds) or **Do bodů** (total to reach) on the players screen. The game ends when the round is complete. You can change both during a game, for example to add rounds. Empty means no such end.
- To record the color a player plays with, tap the circle next to the name. The color stays for the next game until you change it, and each finished game keeps its own colors.
- To draw the colors by chance before a new game, tap **Vylosovat barvy** on the players screen. Tap the circles at the top to leave out colors your game does not have, then tap **Losovat**. The balls mix in the drum and one falls to each player. A color repeats only when there are more players than colors. If you leave before everyone has a color, the previous colors stay.
- To share the results of a finished game as a picture, open it in **Odehrané hry** and tap **Sdílet obrázek**. A browser that cannot share files downloads the picture.
- To take back the last step, tap **↶**. It also takes back **Nová hra** after you tap **Hrát**. Reloading the app or changing the players forgets the steps.
- To enter scores out of order, tap a player.
- To see all rounds, tap **Kola**. The results show the same table.
- To correct a score, tap it in that table, type the new score and tap **Uložit**. To keep the old score of an earlier round, tap **Zrušit**.
- To add or remove a player during a game, tap **Hráči**. A removed player who comes back gets their scores back. To rename a player, tap the name. To change the seating order, tap **↑**.
- The crown marks the highest total after the last complete round. The app has no mode for games where the lowest total wins.

## Design

- Static files with no build step, dependencies or server state. Scores and finished games stay in the browser's `localStorage`, so they do not move to another phone, and clearing the site data deletes them.
- `game.js` holds the rules of one game. `session.js` holds what happens around it: players, finished games and starting over. Neither touches the DOM or storage, so the tests cover them.
- `drum.js` moves the balls in the draw of colors.
- `image.js` draws the picture of the results that you can share.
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
