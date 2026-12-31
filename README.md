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
3. Press **Announce it**, then **Watch both side by side**: the same crowd with "Everyone, leave now" and with your words.
4. Press **Test 20 random crowds** to see whether you were just lucky.
5. Press **Challenge a friend**. They get the same crowd and your result to beat.
6. Press **Your venue**, set your own crowd and gates, then **Find the safest words**. Take the result with you as a card.
7. Think it is easy? Press **Live, hard**.

The whole simulation runs in your browser. There is no account to make and no server behind it.

## Your venue

![Your venue: 1,400 people and a narrow main gate, with the safest words the search found](public/venue.png)

Set how many people there are, how wide each gate is, and which side gates are shut. **Find the safest words** then tries
announcements on that crowd: it starts from a few obvious ones, changes one choice at a time, and compares the best four on
five crowds. The result you see comes from five more crowds that the search never saw. It took about half a minute on
our laptop with eight workers, and about a minute with three.

| Venue | "Everyone, leave now" | Words the search found |
|---|--:|--:|
| The festival yard: 1,100 people, 230 in the lane | 148 (122–159) | **2** (1–5) |
| 1,400 people, 100 in the lane, main gate only 2 m | 287 (246–321) | **4** (3–13) |
| 800 people, both side gates shut, main gate 4 m | 2 (1–3) | 1 (0–1), but 27 s slower |
| 600 people, south gate shut, no queue | 0 (0–2) | "Everyone, leave now" is enough |

People dangerously packed at once: the median of those five crowds, with the range in brackets. Run `npm run find` to repeat
this. The search tries 9 to 41 of up to 512 announcements, so a better one may exist.

<img src="public/card.png" width="360" alt="The announcement card: what to say, when, which gates must be open, and a map">

**The announcement card** is one A4 page for the person with the loudspeaker: what to say, when, which gates must be open,
and a map. Print it, save it as a picture, or send it to the team.

## Live, hard

![A live night: the south gate is shut and the loudspeaker is busy](public/live.png)

A plan is made in peace. On a live night the crowd is already moving, and you give orders while it happens.

- The loudspeaker says one thing at a time, and each order takes four seconds.
- Every night hides trouble that nobody announces: a side gate shuts, then the other one does. One side can hardly hear
  you. A rumour sends people running. You only find out by watching the crowd.
- People who are left waiting lose patience, and they trust you less each time you change your mind.
- You get up to 70 marks for safety and 30 for speed. Afterwards you see what went wrong.

We measured how hard it is, with scripted orders:

| Player | Score out of 100 |
|---|--:|
| Says nothing (nights 1–12) | 18 (6–22) |
| The suggested plan from the planning mode, never corrected (nights 1–12) | 41 (17–65) |
| Computer search that replays the same night 36 times (nights 1–8) | 82 (62–100) |

The figures are medians, with the range in brackets. No person has been tested yet.

## What the words change

![The same crowd at the same moment: "Everyone, leave now" on the left, better words on the right](public/side-by-side.png)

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

- **A challenge link cannot fake its result.** It carries the announcement, or the orders of a live night, not the
  number. Your friend's browser runs it again. That works because the engine only uses arithmetic that every browser rounds the same way.

## What is real and what is made up

| | Where it comes from |
|---|---|
| How fast people pass through a gap | **Real:** measured with 60 people by Seyfried and others, used to check the simulation |
| How people walk, keep their distance and push | **Published model:** Helbing, Farkas and Vicsek |
| Walking speed, 1.34 m/s on average | **Published average** (Weidmann), raised by a quarter because people hurry in rain |
| "Dangerously packed" at 6 people per square metre | **Our choice** of threshold |
| How many people follow an announcement | **Assumed.** You can change it on the page |
| The yard, its 1,330 people, the rain and the trouble on live nights | **Made up** |
| The crowd and the gates in "Your venue" | **Yours** |

No video, sensor or record of a real event is used. Every result is a simulation.

## Limits

- It compares plans. **It is not a safety certificate and does not predict injuries.**
- You can change the crowd and the gates, but not the shape of the yard or where the gates are. A venue with another shape
  needs its own model.
- The yard is fictional, and so are the shares of people who follow instructions. The trouble on live nights is invented
  to make them hard, not taken from real events.
- The calibration covers calm people in narrow gaps, not a panicking crowd.
- It has been tested in Chrome on a computer and at phone size, not yet in Safari, in Firefox or on a real phone.

## Run it

```sh
npm install
npm run dev        # open the address it prints
npm test
npm run calibrate  # compare the physics with the experiment again
npm run find       # search for the safest words on four venues
```

TypeScript, Vite, Canvas 2D and Web Workers, with no framework or simulation library. `src/crowd.ts` is the physics,
`src/scene.ts` the yard, `src/night.ts` the live nights, `src/announcement.ts` and `src/orders.ts` the words and links,
`src/finder.ts` the search, `src/card.ts` the card, and `src/main.ts` and `src/live.ts` the page.

## How it was made

Built for hack-mas in December 2026. **AI tools were used:** Claude Code (Anthropic) wrote the code, the tests and this
text, under human direction. The loudspeaker's voice
is AI-generated too: 26 sentences recorded once with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0), see
`scripts/voice.py`. The murmur of the crowd is 90 of its sentences mixed together, see `scripts/murmur.py`. No AI runs inside the app.

Fonts: Khand and Hind, under the SIL Open Font License.
