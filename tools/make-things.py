#!/usr/bin/env python3
"""Makes the two files that recognise the things in your hand. You only need this to teach your friend new things.

    uv venv && uv pip install torch torchvision open_clip_torch onnx onnxruntime onnxscript
    python tools/make-things.py            # both files (downloads the model, about 180 MB)
    python tools/make-things.py --words    # only web/things.json, after you changed THINGS

The model is Perception Encoder PE-Core-S16-384 by Meta (Apache 2.0). Here its picture half is saved for ONNX Runtime
with 8-bit weights, and its text half turns the words below into numbers. After you add a thing, give it a remark in web/held.js.
"""
import base64
import json
import sys
import tempfile
from pathlib import Path

import open_clip
import torch

MODEL, SIZE = 'PE-Core-S-16-384', 384
WEB = Path(__file__).resolve().parent.parent / 'web'

THINGS = {
    'phone': ['a hand holding a smartphone', 'a person holding a mobile phone', 'a cell phone in a hand'],
    'calculator': ['a hand holding a calculator', 'a pocket calculator', 'a scientific calculator in a hand'],
    'money': ['a hand holding banknotes', 'a hand holding cash money', 'paper currency in a hand', 'a hand holding coins'],
    'earbuds': ['wireless earbuds in a hand', 'a hand holding an AirPods case', 'a small white earbuds charging case'],
    'headphones': ['a hand holding headphones', 'over-ear headphones'],
    'mouse': ['a hand holding a computer mouse', 'a computer mouse'],
    'watch': ['a wrist watch on an arm', 'a hand holding a wristwatch', 'a smartwatch on a wrist'],
    'pen': ['a hand holding a pen', 'a person playing with a pen in the hand', 'a hand holding a pencil'],
    'bottle': ['a hand holding a water bottle', 'a person drinking from a bottle'],
    'cup': ['a hand holding a mug', 'a hand holding a cup of tea or coffee'],
    'book': ['hands holding a book', 'a person holding an open notebook'],
    'food': ['a hand holding a snack', 'a hand holding fruit', 'a person eating food'],
    'remote': ['a hand holding a remote control'],
    'gamepad': ['hands holding a game controller'],
    'keys': ['a hand holding keys'],
    'glasses': ['a hand holding eyeglasses'],
    'toy': ["a hand holding a Rubik's cube", 'a hand playing with a toy'],
    # These get no remark. They are here so that an empty hand is not called a phone.
    'paper': ['a hand holding a sheet of paper', 'a hand holding a plastic card'],
    'keyboard': ['hands typing on a laptop keyboard'],
    'empty': ['an empty hand', 'an open palm', 'a fist', 'a hand gesture with nothing in the hand', 'a hand on a chin',
              'a person sitting at a desk', 'fingers touching a face', 'a hand in front of a shirt'],
}


def unit(v):
    return v / v.norm(dim=-1, keepdim=True)


class Pictures(torch.nn.Module):
    def __init__(self, visual):
        super().__init__()
        self.visual = visual

    def forward(self, picture):
        return unit(self.visual(picture))


def save_words(model):
    tokens = open_clip.get_tokenizer(MODEL)
    things = {}
    for name, words in THINGS.items():
        mean = unit(unit(model.encode_text(tokens(words))).mean(0))
        things[name] = base64.b64encode(mean.numpy().astype('<f4').tobytes()).decode()
    text = json.dumps({'model': MODEL, 'size': SIZE, 'scale': round(model.logit_scale.exp().item(), 3), 'things': things}, indent=1)
    (WEB / 'things.json').write_text(text + '\n')
    print(len(things), 'things')


def save_model(model):
    from onnxruntime.quantization import QuantType, quantize_dynamic
    from onnxruntime.quantization.shape_inference import quant_pre_process

    out = WEB / 'vendor/models/pe_core_s16_384_int8.onnx'
    with tempfile.TemporaryDirectory() as folder:
        big, ready = f'{folder}/big.onnx', f'{folder}/ready.onnx'
        torch.onnx.export(Pictures(model.visual).eval(), (torch.rand(1, 3, SIZE, SIZE),), big, input_names=['picture'],
                          output_names=['meaning'], opset_version=18, dynamo=True, external_data=False)
        quant_pre_process(big, ready, skip_symbolic_shape=True)
        quantize_dynamic(ready, out, weight_type=QuantType.QInt8, per_channel=True, op_types_to_quantize=['MatMul', 'Gemm'])
    print(out.name, round(out.stat().st_size / 1e6, 1), 'MB')


if __name__ == '__main__':
    net = open_clip.create_model(MODEL, pretrained='meta').eval()
    with torch.no_grad():
        save_words(net)
        if '--words' not in sys.argv:
            save_model(net)
