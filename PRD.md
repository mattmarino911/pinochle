# Pinochle Web App: PRD

**Owner:** Matt Marino
**Date:** May 7, 2026
**Build target:** Claude Code

---

## 1. Summary

A web-based partnership Pinochle app for 4 players (2 teams of 2). Built for me and 5 friends (Ross, Collin, Jordan, Charlie, Patrick) who used to play in person and now live in different cities. Any open seat at the table is filled by a computer player so 1, 2, 3, or 4 humans can start a game.

The app must enforce the rules correctly, run smoothly on phone and laptop, and stay out of the way of the conversation that the game is really about.

## 2. Goals and non-goals

### Goals
- 4-player partnership Pinochle, real-time, browser-based.
- Bots fill any empty seat. A solo human can play vs. 3 bots.
- Correct rule enforcement: dealing, bidding, passing, meld counting, trick play, scoring, set penalties.
- A clean game log so any player can see what happened on each trick and each hand.
- Game persists if a player drops connection so they can rejoin.

### Non-goals (v1)
- No in-app voice or video chat. Players will use Zoom, FaceTime, or a phone call.
- No accounts with passwords, no email signups. Sign in with a name + a 6-character room code.
- No mobile native app. Mobile-friendly web only.
- No ELO, leaderboards, or stats history beyond a single game.
- No spectator mode. Anyone in the room is either at the table or watching the live game log.

## 3. Players and partnerships

- 4 seats per game. Anyone in the lobby beyond 4 is queued for the next game.
- Partnerships are determined at the start of every game by **dealing the jacks**: the dealer (random the first hand, rotates clockwise after) flips cards from the top of the deck face-up to each seat clockwise. The first 2 seats to receive a jack are partners. The other 2 are partners. Reshuffle and redeal cards after partnerships are set.
- Partners sit across from each other at the virtual table.
- After each hand, the deal rotates 1 seat clockwise. Partnerships stay the same for the whole game.

## 4. Deck and deal

- 48-card Pinochle deck: two each of 9, 10, J, Q, K, A in all 4 suits.
- Card rank in trick play, high to low: A, 10, K, Q, J, 9.
- Each player is dealt 12 cards. Standard deal is 4 cards at a time, 3 times around (4-4-4). No widow / kitty.

## 5. Bidding

- Minimum bid is 25.
- Bidding starts with the player to the dealer's left ("under the gun") and goes clockwise.
- The first bidder must bid at least 25 or pass. Each subsequent player must bid higher than the current high bid (any amount higher) or pass.
- **Once a player passes, they are out of the auction for that hand.** They cannot re-enter, even if a later player raises.
- If the first 3 players all pass, **the dealer is forced to take the bid at 25**.
- The highest bidder wins, names trump, and leads the first trick after meld.

(Flag if your house rules differ on either of the bolded items.)

## 6. The pass

- Once trump is named, the bid winner's partner passes 4 cards face-down to the bid winner.
- The bid winner reviews their full hand (16 cards), then passes any 4 cards face-down back to the partner.
- Both players end the pass with 12 cards. The pass is private. The other team sees only that the pass happened.

## 7. Meld

After the pass, all 4 players reveal their meld. Standard meld values, by suit of trump:

| Meld            | Cards                        | Points |
| --------------- | ---------------------------- | ------ |
| Run in trump    | A, 10, K, Q, J of trump      | 150    |
| Royal marriage  | K + Q of trump               | 40     |
| Common marriage | K + Q in any non-trump suit  | 20     |
| Aces around     | One A in each of the 4 suits | 100    |
| Kings around    | One K in each suit           | 80     |
| Queens around   | One Q in each suit           | 60     |
| Jacks around    | One J in each suit           | 40     |
| Pinochle        | Q♠ + J♦                      | 40     |
| Double pinochle | Both Q♠ + both J♦            | 300    |


### Meld rules

- A card can be used in more than one meld category (e.g., the K and Q of trump count as a royal marriage AND each contributes to kings around / queens around if those are present).
- A card cannot be used twice within the same category. A run in trump uses one each of A, 10, K, Q, J of trump. A second copy of any of those cards does not extend the run.
- **Double run in trump scores 150** (same as a single run). There is no extra bonus for the second run. (House rule per Matt.)
- Each player's meld is added to their team's running total at the end of the meld phase.
- **Must-take-a-trick rule**: if a team does not win at least 1 trick during the play, their meld for that hand does not count.

## 8. Trick play

- The bid winner leads the first trick.
- Play goes clockwise.
- **Following suit:** if a player has a card of the suit led, they must play it.
- **Must beat:** when following suit, a player must play a higher card of the led suit if they hold one. (Standard partnership Pinochle rule. Flag if you played "follow suit only".)
- **Must trump:** if a player cannot follow suit, they must play a trump card if they hold one. **If a trump has already been played to the trick, they must play a higher trump if they hold one.** (Confirmed by Matt.)
- If a player cannot follow suit and cannot trump, they may discard any card.
- Trick winner: highest trump played, otherwise highest card of the suit led. When two identical cards are played to the same trick (e.g., both A♠), the first one played wins.
- The trick winner leads the next trick.

### Counters (trick points)

| Card | Points |
|---|---|
| Ace | 10 |
| 10 | 10 |
| King | 5 |
| Queen | 5 |
| Jack | 0 |
| 9 | 0 |
| Last trick of the hand | 10 |

Total counters in play per hand: 240 + 10 (last trick) = 250.

## 9. Scoring a hand

After all 12 tricks are played:

1. Tally each team's counters from won tricks, plus 10 to whoever took the last trick.
2. Add each team's meld (subject to the must-take-a-trick rule).
3. **Bidding team:** if (meld + counters) >= bid, they score (meld + counters). If they fall short, they score **negative the bid amount** (they "go set"). The defending team always scores their (meld + counters), assuming they took at least 1 trick.
4. Add each team's hand score to the running game total.

## 10. Game end

- First team to reach **500 points** wins.
- If both teams cross 500 in the same hand, the **bidding team wins** if they made their bid. If the bidding team got set and the defenders cross 500, defenders win.
- If the bidding team is the only team that crosses 500 but they got set, defenders win on the technicality that the set total brought the bidder below 500. Standard rule. Confirm.

## 11. Bot AI

A solo or short-handed human game must work. Bots fill any empty seat.

### Difficulty levels (player picks per game in lobby)

- **Easy:** plays legal moves, bids conservatively (only bids if expected meld + likely counters >= 25), follows obvious lines (lead aces of side suits, pull trump if they have a run).
- **Medium (default):** evaluates expected value of meld + projected trick take using a simple heuristic (count aces, count trump length, count marriage cards). Bids up to expected value minus a 5-point safety buffer. Plays "must beat" rules correctly. Saves trump for ruffing.
- **Hard:** keeps a simple card-counting memory of cards played, infers partner's likely strong suit from the lead, signals via standard Pinochle conventions on the pass and the play. Uses an explicit utility function for bidding (point your friends' Claude Code instance at the bidding logic file as the place to tune).

### Bot behavior requirements (all difficulties)
- Bid in turn within 1.5 seconds.
- Pass cards in turn within 2 seconds.
- Play tricks within 1.5 seconds.
- Never cheat. The bot only sees its own hand and the public game state.

### Out of scope for bot AI v1
- No deep learning model. Heuristic only.
- No coaching mode that explains bot moves to humans.

## 12. UX and screens

### 12.1 Home screen
- "Create game" → generates 6-character room code.
- "Join game" → enter name + room code.
- Both options dump the player into the lobby.

### 12.2 Lobby
- Shows the 4 seats around a virtual table.
- Players see who is in each seat and which seats are empty.
- Host (the player who created the room) sees a "Fill empty seats with bots" button and a difficulty selector (easy / medium / hard).
- Host sees a "Start game" button. Disabled until all 4 seats are filled (humans + bots).
- Anyone can leave. If the host leaves, host role passes to the next-joined human.

### 12.3 In-game table view
- 4 seats: bottom (you), left, top (your partner), right.
- Your hand: face-up, sorted by suit and rank, draggable / tappable.
- Other 3 hands: face-down with card count.
- Center: trick area (cards played to the current trick).
- Top bar: team scores running total, current bid, trump suit (once named), dealer indicator, whose turn.
- Right side panel: collapsible game log.
- Mobile: same layout reflowed vertically.

### 12.4 Bidding UI
- When it's the player's turn to bid: "Bid [current+1]" stepper, "Pass" button.
- Cannot bid below 25 or below current high bid.
- Once passed, the player's turn is skipped for the rest of the auction.

### 12.5 Pass UI
- Bid winner's partner sees their hand and selects exactly 4 cards to send. "Send 4 cards" button enables when 4 are selected.
- Bid winner sees their 12 + the 4 received, selects exactly 4 to return.
- Other 2 players see "Pass in progress" with a spinner.

### 12.6 Meld UI
- All 4 players' meld is displayed face-up on the table for 8 seconds (configurable in settings).
- Meld breakdown shown next to each player: which categories scored and the point total.
- Team meld total animates into the team score.

### 12.7 Trick play UI
- Tap or click a card in your hand to play it.
- Illegal moves are rejected with an inline message ("must follow suit", "must beat", "must trump").
- After the 4th card is played, the trick pauses for 2 seconds, then collects to the winning team's pile.

### 12.8 End-of-hand summary
- Modal with: each team's meld, counters, hand total, set / made, and updated game score.
- "Continue" button. Both teams must continue (or 5-second timer auto-advances).

### 12.9 End-of-game screen
- Final scores, winning team, MVP (most counters won, most meld). Confetti is fine.
- "Rematch" button (keeps same partnerships) and "New lobby" button.

## 13. Technical scope

### 13.1 Stack (recommended)
- **Frontend:** React + TypeScript, Vite. Tailwind for styling. Framer Motion for card animations.
- **Backend:** Node.js + TypeScript. Express or Fastify for HTTP. Socket.io or native WebSockets for real-time game state.
- **State:** authoritative server-side game state. Clients receive scoped views (only their own hand visible).
- **Persistence:** SQLite or Postgres for game state snapshots. Used for reconnect, not for stats.
- **Hosting:** any cheap PaaS (Fly.io, Railway, Render). Single region is fine.
- **Auth:** none. Name + room code. Server issues a session token tied to the seat.

Claude Code can pick a different stack if it has good reasons. The constraint is that everything runs in 1 process for v1, no microservices.

### 13.2 Data model
- `Game` (id, room code, status, deck seed, deal order, dealer seat, scores, hands history, created_at).
- `Player` (id, game_id, seat, name, is_bot, bot_difficulty, connection_status).
- `Hand` (id, game_id, hand_number, dealer_seat, bid_winner_seat, bid_amount, trump_suit, meld_by_seat, counters_by_team, set, hand_score_by_team).
- `Trick` (id, hand_id, trick_number, lead_seat, cards_played, winner_seat).

### 13.3 Real-time events (server emits)
- `game.state` (full scoped state for the receiving player)
- `bid.turn`, `bid.placed`, `bid.passed`, `bid.won`
- `trump.named`
- `pass.request`, `pass.cards_sent`, `pass.complete`
- `meld.revealed`, `meld.scored`
- `trick.lead`, `trick.played`, `trick.complete`
- `hand.complete`, `game.complete`
- `player.disconnected`, `player.reconnected`

### 13.4 Reconnect
- If a human drops, their seat is held for 60 seconds with a "Reconnecting..." indicator visible to other players.
- After 60 seconds, the seat is filled by a medium-difficulty bot for the rest of the game. The dropped player can rejoin as a spectator if they come back. (Confirm if you want auto-rejoin to seat instead.)

### 13.5 Anti-cheat
- The server is the only source of truth. The client never sees other players' hands until reveal.
- Card animations on the client are presentational only. The server validates every move.

## 14. Build phases (suggested for Claude Code)

1. **Phase 1: Game engine.** Pure TypeScript. Deck, deal, bid, pass, meld scoring, trick play with all legality rules, hand scoring. Headless. Unit tests for every rule (edge cases: forced bid on dealer, must-take-trick, double pinochle, equal cards in trick).
2. **Phase 2: Bots (medium difficulty).** Heuristic AI plugged into the engine. End-to-end test: 4 bots can play a full game to 500 with no rule violations.
3. **Phase 3: Server + sockets.** Wrap the engine in a Node server. Lobby, room codes, scoped state push.
4. **Phase 4: Web client.** React UI for lobby, table, bidding, pass, meld, trick play. Mobile responsive.
5. **Phase 5: Easy + hard bots.** Add the other 2 difficulty levels.
6. **Phase 6: Polish.** Animations, end-of-game summary, rematch, reconnect handling.

## 15. Acceptance criteria

The app is done when:

1. 4 humans can play a full game from create-room to a 500-point win, on any combination of laptop and phone, with no rule violations.
2. 1 human + 3 medium bots can play a full game with no rule violations and no bot moves that take longer than 2 seconds.
3. The full meld table from section 7 scores correctly. Verified by 12 unit tests covering each meld category plus combinations.
4. The forced-dealer-at-25 rule fires when the first 3 players pass. Verified by an integration test.
5. The must-take-a-trick rule zeros out a team's meld if they take 0 tricks. Verified by an integration test.
6. A team that goes set scores -bid for the hand. Verified by an integration test.
7. A player who disconnects mid-hand can reconnect within 60 seconds without losing the game. Verified by an end-to-end test.
8. The server rejects every illegal move (out-of-turn, off-suit when suit is held, under-bidding the current high). Verified by negative-path tests.

## 16. Open questions for Matt

1. **"Must beat" when following suit:** when a player CAN follow suit, do they also have to play a higher card of that suit if they hold one? (I currently have it as yes. The "must beat" rule on trump is confirmed; this question is about the same rule when not trumping.)
2. **Game-end edge case:** if the bidding team goes set and the defenders cross 500 in that same hand, do defenders win? (I've written it that way.)
3. **Reconnect behavior:** after 60 seconds offline, does the dropped player auto-rejoin to their seat when they come back, or are they a spectator and the bot keeps the seat for the rest of the game?
4. **Lobby settings:** bot difficulty (yes). Game-to score (default 500, also allow 250 and 1000)? Anything else you want the host to control?

---

## Next step

Hand this PRD to Claude Code and start with Phase 1 (the headless game engine). That's the highest-leverage piece because it locks in the rules with tests before any UI work.

Owner: Matt
Deadline: your call.
