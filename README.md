# Bitter End

**Five tiny AIs. Flip the right bit in one's brain and it dies.**

![Pip the tomato gets nervous, then dies](demo.gif)

[Play it](https://ayazai.github.io/bitter-end/) (nothing to install, works on phones)

Each creature is a small neural network that paints its own face, live, on your device. The wall of squares next to it is the network's entire memory: 15,512 ones and zeros. About 45 of them are fatal. You get ten flips to hit one.

The creature knows where they are, and it is bad at hiding it. Move over the wall and watch its face.

## What happens when you flip a bit

Nothing is faked. The page changes that one bit in memory, and the network keeps painting with whatever number it now has. Swirls, static, blank squares and photo negatives are what the broken network really paints.

![Here lies Gulp](card.png)

A creature is dead when less than 10% of its face is left, measured as the correlation between the picture before and after. The overall tint is ignored, so a tomato that turns green is still alive.

## The surprising part

`train/autopsy.py` flips all 77,560 bits, one at a time.

| | Bits | Fatal |
|---|---|---|
| Weights and biases (8-bit) | 76,280 | **0** |
| Scale numbers (32-bit) | 1,280 | **223** |

More than three quarters of all flips cost the creature less than 1% of its face. No single weight can kill it.

The weak spot is the scale numbers. To save space, each weight is stored as a small whole number from -127 to 127, and each group of weights shares one ordinary 32-bit number that says how big they really are. There are only eight of those per creature. Break one and a whole layer breaks with it. One flip can turn 0.0174 into 5,900,000,000,000,000,000,000,000,000,000,000,000.

Big models have been broken with one bit too. [SBFA](https://arxiv.org/abs/2509.21843) (2025) reports pushing language models below random guessing with a single flip, and [BitSifter](https://arxiv.org/abs/2510.00490) (2025) looks for such bits in quantized model files. [bitflip-ml](https://github.com/minson0530/bitflip-ml) explores the same thing in PyTorch.

## How the creatures work

- **The network** takes a point on the picture, where to look, how closed the eyes are and how scared to be. It gives back the colour of that point. It has three hidden layers of 28 neurons with sine activations.
- **The fear** is an input to the network. The page works out how close you are to a fatal bit, from a map of all of them, and passes that in. The network paints the reaction. Later creatures only notice when you get closer.
- **The memory** is laid out in a new order every round, so you can't memorise the answer.

## Change it

`index.html` is the whole game in one file. It is built from `src/` and `data/`:

```
node build.js     # rebuild index.html
node test.js      # check the map of fatal bits against the code that paints
```

To train your own creature, draw it in `train/creatures.py`, then (needs `torch` and `numpy`):

```
cd train
python train.py pip       # a few minutes on a laptop CPU
python autopsy.py pip     # flips every bit and maps the damage
cp out/pip.json ../data/
```

A new creature also needs its name added to `build.js`, `test.js` and the `CAST` list in `src/page.js`.

## Licence

MIT. The fonts, Darumadrop One and Sometype Mono, are under the SIL Open Font License (see `src/`).
