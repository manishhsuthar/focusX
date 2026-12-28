# focusX

A study clock that only runs while you are really studying. Your webcam checks if you are
looking at your laptop or your book. Look away for 4 seconds and the clock stops, the page turns red and an
alarm repeats until you look back. A small friend sits on your screen and studies with you: an owl called Hoot, or
another character with the name you give it.

## Install it as an app (Linux)

```
git clone https://github.com/manishhsuthar/focusX
cd focusX
desktop/install.sh
```

Then open your apps, search for **focusX** and click it. Only your study friend appears, on top of every other
window and on every workspace. The first time, you choose who it is. (This page calls him Hoot.) No password is
needed. It uses the `electron` package if you have it, and downloads it if not.

- **Click Hoot** to start a block, pause for the washroom, park a thought, end the block, write what you remember and
  see your break.
- **Drag him** anywhere and put him down gently. He remembers the place.
- **Throw him** and he flies, bounces off the edges and lands at the bottom of the screen.
- **Look away** and he gets big and red, and the alarm rings.
- **Report**, **Settings** and the camera set-up open in a normal window. Close it and Hoot stays.
- **Quit** is in his panel too. A running block is saved first.

Keep this folder where it is, because the app runs from it. To take it away again: `desktop/install.sh --remove`.
Your study log stays.

## Or use it in the browser

```
python3 server.py
```

It opens http://127.0.0.1:4747 in your browser (Chrome or Brave work best). Nothing to install.
Stop it with Ctrl+C. Use the app or a browser tab, not both at once: only one of them can have the camera.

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

During a block he answers briefly and without sound. If you play with him too much, he tells you to study and
ignores you for 3 minutes. Outside a block he sleeps with the camera off. Click him to wake him up (in the app: click
him, then Play with Hoot). He goes back to sleep after 3 minutes.

In Chrome, **Pop out** puts him and the clock in a small window, so you can see him over a PDF or another tab. If that window
hides behind others, right-click its title bar and choose Always on Top. You can make him calm or hide him in settings.

## YouTube guard (optional)

The camera cannot tell a lecture from a random video: both look like "eyes on laptop".
This small extension asks "Is this video for Physics?" whenever you open a video during a block.
It also closes Shorts and hides suggestions. Outside a block it does nothing.

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension` folder in this project.
3. Reload any YouTube tab that is already open.

It works with the default port, 4747.

## What it can and cannot see

- It notices: looking away with your head or only your eyes, closed eyes, leaving the desk, a phone in view.
- Eyes that read a book look just as shut to a camera as eyes that sleep. So closed eyes count only while your head is
  up at the laptop. If you fall asleep over your book, it does not notice.
- It cannot notice: thinking about something else while looking at the page, or playing with a pen
  while looking at the book. That is why each block ends with "What pulled you away?" and
  "What do you remember?".
- With your head very low over a book it may lose your face. It then checks if your head points down at
  the book, and asks to see your face again after 8 minutes.
- Looking down at something next to the book, or in your lap, looks the same as reading.

## Privacy

Video is checked on this computer, a few pictures a second, and is never saved or sent. The page is
not allowed to connect to anything except this local server. The face-tracking library (Google
MediaPipe) tries to send usage statistics, and that rule blocks it.

Your log is `data/focusx.json`, with one backup per day beside it. It also keeps the head angles (numbers
only) of your latest block, to help tune the tracker if it gets you wrong.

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

- `desktop/` is the app. `main.js` opens a hidden full window that does all the work, and `web/widget.html`, the
  floating Hoot, who only shows the state and passes on your clicks. They talk through `preload.cjs`.
- `web/physics.js` moves Hoot, `web/shake.js` notices a shaking laptop, `web/looks.js` picks his clothes. All three are
  plain maths with tests. While he flies he is drawn in `web/sky.html`, a see-through window that lets clicks pass.
- `web/friends.js` holds the characters. To add one, draw what is behind the body, on the face and the nose; eyes, moods,
  clothes and physics come by themselves.
- `web/attention.js` decides what a look means, `web/engine.js` is the clock, `web/stats.js` the report numbers.
  None of them touch the browser, so `npm test` covers them without a camera.
- The angles in `web/attention.js` were tuned on the Pointing'04 head pose pictures (15 people, set-up on one
  session, tested on the other): about 1% of look-aways missed, 3 to 8% of single looks at work misjudged.
  The alarm needs 4 seconds of looking away, so single wrong looks do not set it off.
- `web/vision-worker.js` runs MediaPipe in a worker so tracking keeps its speed in a background tab.
- `web/vendor/` holds MediaPipe tasks-vision 1.5.0 (Apache 2.0) and Google's face landmarker, pose
  landmarker, gesture recognizer and EfficientDet-Lite0 models, so the app works offline.
