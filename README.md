# Mood Market

A small stock market made of 200 traders with temperaments, running in your browser.
Change who is in the room and watch what happens to the price.

Live: https://viditsinghal2406-dotcom.github.io/mood-market/

![The page: a masthead, a price chart against fundamental value, and the controls](docs/screenshot.png)

## Run it

```
npm install
npm run dev      # local page
npm test         # model tests
npm run claims   # recompute the numbers the page quotes
npm run build    # checks those numbers, then builds into dist/
```

## The model

There is one asset. Its fundamental value takes a small random step each day. Nobody sees it exactly; each trader has a private, persistent error.

Each trader has risk appetite, herding, overconfidence, loss aversion, patience and starting wealth. Their orders mix four urges: value (buy below fundamental), momentum (follow the recent trend), herd (follow the neighbours) and noise. The label on a trader is just their biggest urge. Kelly traders are separate: they bet half the Kelly fraction of the edge they think they see.

Herding happens on a small-world network. Each trader holds an opinion, buy or sell, and keeps it until neighbours, the price trend or private doubt push hard enough the other way. Changing your mind means trading a chunk at once; holding an opinion means a steady trickle of orders.

A market maker takes the other side of everything and moves the price by the net number of shares demanded. There is no order book. Trades fill at the middle of the move, and no single day may move more than about 15%.

Traders can borrow up to a limit. A lender sells them out if their equity gets too thin, and anyone down to a tenth of their starting money leaves. Cash is kept in whole cents and shares in millionths, so cash, shares and debt are conserved exactly, and a test checks it every step.

The same seed and settings give the same run. Both are in the page address.

## How the numbers are checked

The model constants were tuned on seeds 1 to 100. I first ran the claims on seeds 1001 to 1100, and after that first look I reworded or added some pass rules. I then froze them all and ran seeds 2001 to 2100. The numbers on the page are from 2001 to 2100, run afterwards. The rules I first wrote are still run, and the page says how they came out.

The rules are in `src/core/sweep.js`. Some are gates: the build fails if one fails. The rest are measurements that are recorded as met or not. The build also fails if `src/claims.json` no longer matches the code. Comparisons are paired: both sides share the seed, so they see the same news, the same network and the same people.

## Limits

- Returns are correlated from one day to the next, positively in the usual crowd and negatively in the Kelly duel. Real markets are close to zero. This is the biggest way the model is unlike the real thing.
- In the herd-mania crowd the bubbles form in the first few days, from everyone starting with no opinion, and nearly all of them stick. The ones in the usual crowd grow out of a calm market and are rarer.
- No short selling, no interest on loans, and a market maker that cannot go bust.
- Model constants were picked by hand. A different toy would give different numbers.
- I have only checked identical replays in Chromium and Node. Another browser engine could round a last digit differently and drift.

## Inspirations and credits

- Lux and Marchesi, on how interacting traders produce fat tails and clustered volatility.
- Cont and Bouchaud, on herding clusters; Cont's list of "stylized facts" of asset returns.
- Watts and Strogatz, for the small-world network.
- J. L. Kelly Jr., for the bet sizing rule.
- Fonts: Bodoni Moda and IBM Plex Mono, served from the site through Fontsource.

## What I learned

I suspected borrowing of fattening the tails. Borrowing gets used, but forced sales are rare, and turning it off changed the tails about as often one way as the other. Cutting the links between neighbours changed them a lot.

The value path has its own random stream, so the two sides of a pair hear the same news.

Herding did not guarantee bubbles. In the usual crowd they are rare.

Kelly traders did not go broke, and neither did overconfident traders who trade mostly on value.

My first test for whether a bubble popped could only ever say no. A test case that should have said yes caught it.

Measuring price impact in money instead of shares let rising wealth feed itself until the price overflowed. Filling orders at the price after the move bled everyone dry.
