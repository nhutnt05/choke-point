# Choke Point

**Rehearse the announcement before you make it.** Try it: **https://nhutnt05.github.io/choke-point/**

![157 people dangerously packed at the main gate after "Everyone, leave now"](public/jam.png)

Heavy rain hits a packed festival. 1,100 people are in the yard and 230 more are pushing in from the lane to find
shelter. You have the loudspeaker. The obvious thing to say is "Everyone, leave now".

Choke Point shows what happens next. Then it hands you the loudspeaker, lets you choose better words, and replays the
same crowd in the same rain.

## Try it in one minute

1. Open the link and watch the opening (about 12 seconds).
2. Press **Now you make the announcement**. Choose who leaves when, and by which gate.
3. Press **Announce it** and compare your result with "Everyone, leave now".
4. Press **Test 20 random crowds** to see whether you were just lucky.
5. Press **Challenge a friend**. They get the same crowd and your result to beat.

The whole simulation runs in your browser. There is no account to make and no server behind it.

## What the words change

| Same crowd, same rain | "Everyone, leave now" | One side at a time, each with a named gate |
|---|--:|--:|
| Most people dangerously packed at once | 157 | **12** |
| Dangerous crowding, added up over everyone | 39 minutes | **0.8 minutes** |
| 95% of the yard had left after | 111 s | 107 s |

![The result, and the same comparison over 20 random crowds](public/result.png)

The better announcement was safer in all 20 random crowds. It is not the best one: of the 512 announcements you can
make, 165 beat it on this crowd, and 28 are worse than "Everyone, leave now". The lowest any of them gets is 2 people.

### Does it still work if people do not listen?

How people respond is assumed, not measured, so we changed the assumptions. Each cell is the median number of people
dangerously packed at once over 10 random crowds, with the range in brackets.

| Follow instructions | Leave the way they came in | "Everyone, leave now" | One side at a time |
|--:|--:|--:|--:|
| 80% | 75% | 155 (108–166) | **12** (8–28) |
| 50% | 75% | 155 (108–166) | **32** (14–41) |
| 30% | 75% | 155 (108–166) | **60** (21–101) |
| 80% | 40% | 28 (13–44) | **12** (8–18) |
| 50% | 40% | 28 (13–44) | **14** (9–22) |
| 30% | 40% | 28 (13–44) | **15** (9–38) |

The median is better in all six cases. The ranges overlap where few people listen, or where few would have used the
main gate anyway. In those cases it can also be slower, by up to 28 seconds at the median. Run `npm run compare 10 0.3,0.5,0.8 0.4,0.75`
to repeat this.

## How it works

- **People** follow the [social force model](https://arxiv.org/abs/cond-mat/0009448): each one walks towards a gate,
  keeps a little distance and gets pushed when bodies touch.
- **The announcement** only sets who is told what, and when. Nothing in the code says which announcement is better.
- **"Dangerously packed"** means 6 or more people per square metre around someone.
- **The physics is calibrated** on a [published experiment](https://arxiv.org/abs/physics/0702004) in which 60 people
  walked through a gap, not tuned to make the story look good:

| Gap | Experiment (people per metre per second) | Choke Point |
|--:|--:|--:|
| 0.8 m | 1.61 | 1.56 |
| 0.9 m | 1.86 | 1.75 |
| 1.0 m | 1.90 | 1.94 |
| 1.1 m | 1.93 | 2.06 |
| 1.2 m | 1.97 | 2.09 |

- **A challenge link cannot fake its result.** It carries the announcement, not the number. Your friend's browser runs
  it again. That works because the engine only uses arithmetic that every browser rounds the same way.

## Limits

- It compares plans. **It is not a safety certificate and does not predict injuries.**
- The yard is fictional, and so are the shares of people who follow instructions.
- The calibration covers calm people in narrow gaps, not a panicking crowd.
- It has been tested in Chrome on a computer and at phone size, not yet in Safari, in Firefox or on a real phone.

## Run it

```sh
npm install
npm run dev        # open the address it prints
npm test
npm run calibrate  # compare the physics with the experiment again
```

TypeScript, Vite, Canvas 2D and Web Workers, with no framework or simulation library. `src/crowd.ts` is the physics,
`src/scene.ts` the yard, `src/announcement.ts` the words and links, and `src/main.ts` the page.

## How it was made

Built for hack-mas in December 2026. **AI tools were used:** Claude Code (Anthropic) wrote the code, the tests and this
text, under human direction. No AI runs inside the app.

Fonts: Khand and Hind, under the SIL Open Font License.
