# focusX

A study clock that only runs while you are really studying. Your webcam checks if you are
looking at your laptop or your book. Look away for 4 seconds and the clock stops, the page turns red and an
alarm repeats until you look back. A small friend sits on your screen and studies with you: an owl called Hoot, or
another character with the name you give it.

![The study page as a blackboard, and the report on squared paper](docs/pages.png)

## Get it

Download it from **[Releases](https://github.com/manishhsuthar/focusX/releases/latest)**. It is free, needs no account and works offline.

| Computer | File | Then |
|---|---|---|
| Windows 10 or 11 | `focusX-Windows-….exe` | Open it. Windows may say "Windows protected your PC", because the file has no paid signature: click **More info**, then **Run anyway** |
| Ubuntu, Debian, Mint | `focusX-Linux-….deb` | Open it, or `sudo apt install ./focusX-Linux-*.deb` |
| Any other Linux | `focusX-Linux-….AppImage` | Right-click, Properties, allow it to run as a program. Then open it |

Then open **focusX**. Only your study friend appears, on top of every other window. The first time, you choose who it is.
(This page calls him Hoot.) If Windows does not find your camera, open Settings, Privacy & security, Camera, and allow
desktop apps to use it.

![The eight friends: owl, cat, dog, fox, panda, bunny, penguin and robot](docs/friends.png)

- **Click Hoot** to start a block, pause for the washroom, park a thought, end the block, write what you remember and
  see your break.
- **Drag him** anywhere and put him down gently. He remembers the place.
- **Throw him** and he flies, bounces off the edges and lands at the bottom of the screen.
- **Look away** and he gets big and red, and the alarm rings.
- **Report**, **Settings** and the camera set-up open in a normal window. Close it and Hoot stays.
- **He is there when you turn on the computer**, if you tick that box on the first page. After you log in he appears by
  himself, with the camera off, and says hello again when you open the laptop. Change it any time in Settings.
- **Quit** is in his panel too. A running block is saved first.

## Update to a new version

focusX talks to nobody, so it cannot tell you about a new version. Look at
**[Releases](https://github.com/manishhsuthar/focusX/releases/latest)** now and then. To update, **Quit** focusX, download the new
file and install it over the old one:

| You have | Do this |
|---|---|
| Windows | Open the new `focusX-Windows-….exe` |
| Ubuntu, Debian, Mint | `sudo apt install ./focusX-Linux-….deb` |
| AppImage | Allow the new file to run as a program and open it once. Then you can delete the old file |
| The folder from git | `git pull`, then `npm install` |

Your friend, its clothes, your subjects and your whole study log stay.

## Or run it from this folder

This is for people who want to change it. You need [Node.js](https://nodejs.org) 22 or newer.

```
git clone https://github.com/manishhsuthar/focusX
cd focusX
npm install
npm start
```

- On Linux, `desktop/install.sh` puts it in your app menu instead. It uses the `electron` package if you have it. Keep the
  folder where it is, because the app runs from it. `desktop/install.sh --remove` takes it away again, your study log stays.
- `node server.js` opens it in your browser (Chrome or Brave work best), without the floating friend. Use the app or a
  browser tab, not both at once: only one of them can have the camera.

## First steps

1. Choose your study friend and a name. If you like, add your own name too.
2. Add a subject and its exam date.
3. Press Start. The first time, you show it three things: looking at the screen, at the book, and away.
   Then you test it, one thing at a time. If it does not know your book there, it learns it again from what it sees.
   You can save only after the screen, the book and the alarm have all worked.
4. Study. When the block is done, write what you remember, then take the break.

Do the camera set-up again (Subjects and settings) when you move your laptop, book or chair.

If it gets you wrong, press **Show camera** during a block. The box must be on your own face. If it is on a
poster, a photo or another person, move your seat or the laptop so that they are out of the picture.

## Keys during a block

| Key | What it does |
|---|---|
| W | Washroom. Pauses the clock and starts again by itself when you sit back down |
| P | Park a thought: write it down now, see it again in the break |
| H | Hide the numbers if watching the clock distracts you |

## Hoot

Hoot the owl watches you while the camera is on. In the browser he sits in the corner of the page. His eyes follow you.

| You | Hoot |
|---|---|
| Smile, wink, yawn, look surprised | does it back |
| Thumbs up, victory, open hand, love sign | does it back |
| Thumbs down | cheers you up |
| Fist, pointing up (only outside a block) | fist bump, points |
| Read your book | reads his own |
| Look away | shouts with the alarm |

**He knows what you hold.** Show him a calculator, money, earbuds, headphones, a mouse, a phone, a watch, a pen, a bottle, a
cup, a book, a snack, a remote, a game controller, keys, glasses or a toy, and he says something about it. Each friend has his own
opinion: ask the cat about a mouse. During a block he says something at most every two minutes, and says nothing about a pen
while you look at your book. Turn it off in Settings.

**He dances to your music** (in the app). Play a song anywhere on the computer: he wakes up, puts headphones on and dances in time
with the beat. Four moves, and a slow sway when a song has no clear beat. While you study he only nods, and during talking, such as a
lecture, he sits still. The alarm always comes before the music. Turn it off in Settings.

During a block he answers briefly and without sound. If you play with him too much, he tells you to study and
ignores you for 3 minutes. Outside a block he sleeps with the camera off. Click him to wake him up (in the app: click
him, then Play with Hoot). He goes back to sleep after 3 minutes.

In Chrome, **Pop out** puts him and the clock in a small window, so you can see him over a PDF or another tab. If that window
hides behind others, right-click its title bar and choose Always on Top. You can make him calm or hide him in settings.

## YouTube guard (optional)

The camera cannot tell a lecture from a random video: both look like "eyes on laptop".
This small extension asks "Is this video for Physics?" whenever you open a video during a block.
It also closes Shorts and hides suggestions. Outside a block it does nothing.

1. Download `focusX-YouTube-guard.zip` from Releases and unpack it. (Or use the `extension` folder of this project.)
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose that folder.
4. Reload any YouTube tab that is already open.

It works with the default port, 4747.

## What it can and cannot see

- It notices: looking away with your head or only your eyes, closed eyes, leaving the desk, a phone in view.
- Eyes that read a book look just as shut to a camera as eyes that sleep. So closed eyes count only while your head is
  up at the laptop. If you fall asleep over your book, it does not notice.
- It cannot notice: thinking about something else while looking at the page, or playing with a pen
  while looking at the book, because that looks like writing. That is why each block ends with "What pulled you away?" and
  "What do you remember?".
- With your head very low over a book it may lose your face. It then checks if your head points down at
  the book, and asks to see your face again after 8 minutes.
- Things in your hand are recognised only when your hand is in the picture, and sometimes wrongly. That is why they never stop
  the clock. Only a phone does, and you can turn that off.
- Looking down at something next to the book, or in your lap, looks the same as reading.

## Privacy

Video is checked on this computer, a few pictures a second, and is never saved or sent. The page is
not allowed to connect to anything except this local server. The face-tracking library (Google
MediaPipe) tries to send usage statistics, and that rule blocks it.

When something plays on the computer, the app listens to that sound to find the beat. It never uses the microphone, and every piece of
sound is measured on this computer and forgotten at once. GNOME and other Linux desktops show their microphone sign for any program
that listens, so you may see it while music plays. With "Dance to my music" off in Settings, the app does not listen at all.

Your log is one file, `focusx.json`, with one backup per day beside it. The installed app keeps it in
`%APPDATA%\focusX\data` (Windows) or `~/.config/focusX/data` (Linux). From this folder it is `data/`. It also keeps the head angles (numbers
only) of your latest block, to help tune the tracker if it gets you wrong.

## Paper and pen

The pages look like squared paper or like a blackboard, with a highlighter for what you chose. In Settings, under "Paper and
pen", you choose the page (or let it follow your computer) and the colour of the highlighter.

## Playing with Hoot

- **He has weight.** He swings from the point where you hold him (by the feet he hangs upside down), his scarf and hat
  swing too, and he stands up again after every fall. Shake him with the mouse and he gets dizzy. In a study block he
  plays along three times, then he sends you back to work. This part is only in the app, not in the browser.
- **Shake the laptop** and he tumbles. Laptops rarely have a motion sensor, so focusX uses the camera: when the laptop
  shakes, the whole room jumps in the picture. It works only while the camera is on, and it needs something to see
  around you. In front of an empty wall or in the dark it notices nothing.
- **Make him yours**: click Hoot, then **Change look** (or open Settings). Choose an owl, cat, dog, fox, panda, bunny,
  penguin or robot, give it a name, and pick a colour, a size, hats, glasses and scarves. There is also a slider to mix
  any colour you like.
- **"By the day"** lets him choose: a red scarf, a Santa hat and snow from 15 to 30 December, a party hat for New Year,
  a graduation cap on exam day, a nightcap when he sleeps at night.
- **He knows the hour.** Sun in the morning, sunset in the evening, moon at night, and a greeting that counts the days to
  your next exam. After 23:00 he suggests short blocks and going to bed.

## For developers

- `tests/update.mjs` installs an old version, updates it and logs in again, to see that nothing gets lost. It runs on GitHub.
- `npm test` checks the logic, `npm run dist` builds the installer for the system you are on, and
  `node tests/smoke.mjs dist/linux-unpacked/focusx pictures` starts the finished app and uses it like a new user. GitHub does all of
  this on Windows and Linux for every change. A tag like `v1.0.0` publishes a release.
- `server.js` serves the pages and saves the log. The app runs it inside itself.
- `desktop/` is the app. `main.js` opens a hidden full window that does all the work, and `web/widget.html`, the
  floating Hoot, who only shows the state and passes on your clicks. They talk through `preload.cjs`.
- `web/physics.js` moves Hoot, `web/shake.js` notices a shaking laptop, `web/looks.js` picks his clothes. All three are
  plain maths with tests. While he flies he is drawn in `web/sky.html`, a see-through window that lets clicks pass.
- `web/friends.js` holds the characters. To add one, draw what is behind the body, on the face and the nose; eyes, moods,
  clothes and physics come by themselves.
- `web/held.js` decides which part of the picture shows your hand and what your friend says. `web/held-worker.js` names the thing.
  To teach it a new thing, add words to `tools/make-things.py`, run it, and add a remark and an icon.
- `web/beat.js` finds the beat and tells music from talking, `web/ears.js` gives it the sound (`desktop/ears.js` on Linux), and
  `web/dance.js` keeps the moves in `web/hoot.css` in time. Tuned on 28 pieces of music and 32 recordings of
  talking and noise, then tried on 26 new ones: none of 17 talks made him dance, 8 of 9 songs did. `node tests/music.mjs <path to the app>` plays a song and watches the friend dance.
- `web/attention.js` decides what a look means, `web/engine.js` is the clock, `web/stats.js` the report numbers.
  None of them touch the browser, so `npm test` covers them without a camera.
- The angles in `web/attention.js` were tuned on the Pointing'04 head pose pictures (15 people, set-up on one
  session, tested on the other): about 1% of look-aways missed, 3 to 8% of single looks at work misjudged.
  The alarm needs 4 seconds of looking away, so single wrong looks do not set it off.
- `web/vision-worker.js` runs MediaPipe in a worker so tracking keeps its speed in a background tab.

## Made with

Everything is inside, so the app works offline. The licences are next to the files in `web/vendor/`.

- [MediaPipe](https://github.com/google-ai-edge/mediapipe) and its face, pose, hand and object models by Google (Apache 2.0)
- [Perception Encoder](https://github.com/facebookresearch/perception_models) PE-Core-S16-384 by Meta (Apache 2.0), changed to 8-bit
  weights, and [ONNX Runtime](https://onnxruntime.ai) by Microsoft (MIT), for the things in your hand
- [Lucide](https://lucide.dev) icons (ISC)
- The fonts [Baloo 2](https://github.com/EkType/Baloo2) and [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/) (OFL)

focusX itself is under the [MIT licence](LICENSE).
