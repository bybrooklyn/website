# imgQuire: models that could run in the browser

13 November 2026

This is research for imgQuire, not a decision. It lists models that could be fetched once into the
browser and run on ONNX Runtime Web (ORT), for each tool imgQuire might have. Every size here was read
from the repository's file listing on 13 November 2026 (Hugging Face API, `?blobs=true` or the tree API).
Sizes are in MB of 1,000,000 bytes. Licences were read from the model card metadata, the model card text
or the upstream project's licence file. Where a claim could not be checked, it says so, and the section
"Not verified" at the end collects those.

The rule followed: models may read, find, cut out, restore, upscale, denoise, remove objects and fill gaps
from the surrounding picture. Generating an image from a text prompt is ruled out. Nothing below does that.
Some models do invent detail (upscalers with a GAN, face restorers, colourisers, inpainters). Each one is
marked.

## Things that apply to every tool

**The runtime.** The site ships onnxruntime-web 1.31.1 (since 24 December 2026; what is measured below was on
1.24.1, and the models in use were tried again on the new one), JSEP build only (WebGPU kernels written in
JavaScript), with the plain WASM build as the fallback (see `src/quire/md/dictation/parakeet/RUNTIME.md`). ORT's WebGPU operator table on `main` lists most vision operators, including
Conv, ConvTranspose, Resize, GridSample (opsets 16 to 19), DFT, Einsum, InstanceNormalization,
LayerNormalization, GatherND, ScatterND and MatMulNBits. It does **not** list TopK, NonMaxSuppression,
RoiAlign, NonZero, Loop, Mod, QuantizeLinear, MatMulInteger, ConvInteger or DynamicQuantizeLinear.
Operators without a WebGPU kernel fall back to the CPU, with copies between GPU and CPU. Whether the
table for 1.24.1 matches the table on `main` is not verified.

**What precision to fetch.** Because MatMulInteger, ConvInteger and DynamicQuantizeLinear have no WebGPU
kernel, the files named `_int8` or `_quantized` (dynamic int8) mostly run on the CPU even when WebGPU is
on. For WebGPU, `_fp16` and `_q4` (MatMulNBits, 4-bit weights) are the useful ones. For WASM, `_int8` is
the useful one. Dictation found the same thing: only JSEP gave correct output for its quantized encoders.

**Big tensors on WebGPU.** One third-party rewrite of BiRefNet lite reports that the stock export does
not run on WebGPU: some shaders need more storage buffers than the 8 per shader WebGPU promises, and its
int64 index maths and `Sum` nodes have no WebGPU kernel. Expect the same with other large segmentation
graphs. Every model has to be tested on the site's own ORT build before it is offered.

**Pinning.** Every Hugging Face repository below can be pinned. The tree API gives each weight file's
SHA-256 (the `lfs.oid` field), and `resolve/<commit>/<path>` fetches the file at that commit. Small files
kept in git rather than LFS (configs, `inference.yml` dictionaries) only carry a git SHA-1, so their
SHA-256 has to be computed once by hand. GitHub release assets from before 2025 carry no digest in the
API (Real-ESRGAN's do not), so they need one download to compute it. Weights kept only on Google Drive
(MI-GAN's originals) cannot be pinned; use the Hugging Face copy.

**Gated repositories cannot be used.** A visitor's browser has no Hugging Face token, so a gated file
cannot be fetched. `briaai/RMBG-2.0` and `facebook/sam3` are gated.

**The site's licences.** The writing is CC BY-NC 4.0. The code is MIT with three conditions and public on
GitHub. Models are fetched by the visitor's browser from Hugging Face, as dictation's are, so the site does
not itself redistribute weights unless it mirrors them.

## 1. OCR (reading text)

OCR needs two models at least: a **detector** that finds text lines and gives boxes, and a **recogniser**
that reads each cropped line. A small **orientation** classifier helps with rotated lines. Boxes come from
the detector, so any detector here gives line boxes; word boxes need splitting a line by the recogniser's
character positions (CTC models give these) or a word-level detector (docTR's).

### Candidates

| Model | Repository | Licence | ONNX sizes | In the browser? | Quality |
|---|---|---|---|---|---|
| PP-OCRv6 tiny det | `PaddlePaddle/PP-OCRv6_tiny_det_onnx` | Apache-2.0 | 1.78 (fp32 only) | ORT Web not verified for v6 | Maker's own benchmark: 80.6 detection Hmean, above PP-OCRv5 mobile (75.2) |
| PP-OCRv6 tiny rec | `PaddlePaddle/PP-OCRv6_tiny_rec_onnx` | Apache-2.0 | 4.46 | not verified | 73.5 weighted accuracy, the same as PP-OCRv5 mobile (73.7); weak on handwriting (EN 39.3) |
| PP-OCRv6 small det | `PaddlePaddle/PP-OCRv6_small_det_onnx` | Apache-2.0 | 9.88 | not verified | 84.1 Hmean, above PP-OCRv5 server (81.6) |
| PP-OCRv6 small rec | `PaddlePaddle/PP-OCRv6_small_rec_onnx` | Apache-2.0 | 21.16 | not verified | 81.3; Screen 79.7, Printed EN 93.3, Handwritten EN 61.1 |
| PP-OCRv6 medium det | `PaddlePaddle/PP-OCRv6_medium_det_onnx` | Apache-2.0 | 62.03 | not verified | 86.2 Hmean |
| PP-OCRv6 medium rec | `PaddlePaddle/PP-OCRv6_medium_rec_onnx` | Apache-2.0 | 76.55 | not verified | 83.2; Screen 82.5, Printed EN 94.1, Handwritten EN 67.8 |
| PP-OCRv5 mobile det + rec | `PaddlePaddle/PP-OCRv5_mobile_det_onnx`, `..._mobile_rec_onnx` | Apache-2.0 | 4.83 + 16.53 | Yes. Three browser packages run it on ORT Web (official `@paddleocr/paddleocr-js`, `ppu-paddle-ocr`, `ffocr`); `ffocr` patches the files to work on WebGPU | 75.2 Hmean, 73.7 rec; superseded by v6 |
| PP-OCRv5 server det + rec | `PaddlePaddle/PP-OCRv5_server_det_onnx`, `..._server_rec_onnx` | Apache-2.0 | 88.12 + 84.50 | Probably (same ops as mobile), not verified | 81.6 / 78.1; v6 small beats it at a tenth of the size |
| PP-OCRv5 per-language rec | `monkt/paddleocr-onnx` (english, latin, eslav, arabic, korean, greek, thai, hindi, tamil, telugu) | Apache-2.0 | 7.8 to 13.4 each | as v5 mobile | Covers scripts the main model may not; v6 per-language files are not published by Paddle |
| PP-LCNet text line orientation | `PaddlePaddle/PP-LCNet_x1_0_textline_ori_onnx` | Apache-2.0 | 6.78 | likely, plain CNN | Turns upside-down lines the right way up |
| PP-LCNet document orientation | `PaddlePaddle/PP-LCNet_x1_0_doc_ori_onnx` | Apache-2.0 | 6.79 | likely | Detects a page rotated 90, 180 or 270 degrees |
| RapidOCR packaging | `SWHL/RapidOCR` (PP-OCR v1 to v4 as ONNX) | Apache-2.0 | v4 det 4.75, rec 10.86, server det 113.35, server rec 90.53 | as PP-OCR | Same Paddle models, older versions; no reason to prefer it now that Paddle publishes ONNX itself |
| docTR (OnnxTR) det | `Felix92/onnxtr-db-mobilenet-v3-large`, `onnxtr-fast-tiny`, `onnxtr-db-resnet50` | Apache-2.0 | 16.08, 34.11, 100.92 | Not verified on ORT Web; docTR has its own TensorFlow.js demo | Strong on documents, gives word boxes; not tuned for screenshots |
| docTR (OnnxTR) rec | `Felix92/onnxtr-crnn-mobilenet-v3-small`, `onnxtr-viptr-tiny`, `onnxtr-parseq-multilingual-v1` | Apache-2.0 | 8.33, 20.10, 96.71 | not verified | PARSeq multilingual covers Latin-script languages; no CJK |
| EasyOCR | `JaidedAI/EasyOCR` (GitHub), `qualcomm/EasyOCR` (no files on Hugging Face) | Apache-2.0 | none published; would need export | No | Older CRAFT + CRNN design; behind PP-OCR in every comparison seen |
| Tesseract (tesseract.js) | `naptha/tesseract.js`, `tesseract-ocr/tessdata_fast`, `tessdata_best` | Apache-2.0 | core WASM 3.45; `eng` fast 4.11, best 15.40 | Yes, it is built for it, but it is a second library, not ORT | Good on clean scanned pages; poor on screenshots, dark themes and photos |
| TrOCR small printed / handwritten | `Xenova/trocr-small-printed`, `Xenova/trocr-small-handwritten` | MIT (upstream `microsoft/unilm`) | encoder int8 23.08 + decoder merged int8 40.53 (fp16: 43.95 + 79.95) | Yes, transformers.js | Line recogniser only, English only; the handwritten one is trained on IAM and is good on English handwriting |
| TrOCR base | `Xenova/trocr-base-handwritten`, `...-printed` | MIT | int8 88 + 250 | Yes, but too big | Better than small; over budget |
| Surya OCR 2 / 2.5 | `datalab-to/surya-ocr-2`, `datalab-to/surya-ocr-2.5` | Code Apache-2.0; weights a modified AI Pubs OpenRAIL-M (free for research, personal use and companies under $5M) | 1,372 safetensors, no ONNX | No | Very strong document OCR with layout, in Python on a GPU |
| GOT-OCR 2.0 | `stepfun-ai/GOT-OCR2_0`; ONNX `ningpp/GOT-OCR-2.0-ONNX` | Apache-2.0 | ONNX 2,865 in all | No, far too big | Strong end-to-end OCR; no boxes by default |
| Florence-2 base | `onnx-community/Florence-2-base-ft` | MIT | q4 set about 215 (vision 81.24, encoder 30.06, decoder merged 64.39, embed int8 39.39); fp16 set about 543 | Yes, transformers.js WebGPU demo (`Xenova/florence2-webgpu`) | Has an `<OCR_WITH_REGION>` task that returns line boxes; input is fixed at 768 x 768, so small UI text in a large screenshot is lost unless tiled |
| SmolVLM 256M | `HuggingFaceTB/SmolVLM-256M-Instruct` (has `onnx/`) | Apache-2.0 | q4 set about 179 (decoder 86.56, vision 63.78, embed int8 28.39) | Yes, WebGPU demo exists | Reads text into prose; no boxes; makes things up on dense text |
| granite-docling 258M | `onnx-community/granite-docling-258M-ONNX` | Apache-2.0 | q4 set about 226 (decoder 104.72, vision 63.50, embed int8 57.80) | Yes, WebGPU demo (`ibm-granite/granite-docling-258M-WebGPU`) | Turns a page into structured text with tables and layout; documents, not screenshots |
| moondream2 | `Xenova/moondream2` | Apache-2.0 | q4 set about 1,200 | WebGPU demo exists, but far over budget | Good captions and reading; too big |
| PaddleOCR-VL 1.5 | `onnx-community/PaddleOCR-VL-1.5-ONNX` | Apache-2.0 | q4 set about 890 | not verified, too big | Top document parser; too big |
| LightOnOCR 2 1B | `onnx-community/LightOnOCR-2-1B-ONNX` | Apache-2.0 | q4 set about 755 | not verified, too big | Strong; too big |
| LFM2.5-VL 450M | `LiquidAI/LFM2.5-VL-450M-ONNX` | LFM Open License 1.0 | q4 set about 675 | WebGPU demo exists | Its own card says it is "not well-suited for ... fine-grained OCR" |

**Layout and tables.**

| Model | Repository | Licence | ONNX size | Notes |
|---|---|---|---|---|
| OnnxTR table detector | `Felix92/onnxtr-tablecenternet` | Apache-2.0 | 29.37 | Finds tables; quality not verified |
| OnnxTR layout | `Felix92/onnxtr-lw-detr-s` | Apache-2.0 | 47.30 | Small layout detector; classes not verified |
| Table Transformer (detection, structure) | `Xenova/table-transformer-detection`, `Xenova/table-transformer-structure-recognition-v1.1-all` | MIT upstream (`microsoft/table-transformer`); not stated on the Xenova copies | int8 30.04 each, fp16 58.23 | transformers.js; DETR, so slow per image |
| PP-DocLayout S | `PaddlePaddle/PP-DocLayout-S` | Apache-2.0 | 4.80 Paddle format, no ONNX published | Would need export with paddle2onnx |
| PP-DocLayout plus L | `PaddlePaddle/PP-DocLayout_plus-L_onnx` | Apache-2.0 | 129.74 | 20 region classes; RT-DETR |
| PP-DocLayoutV3 | `Bei0001/PP-DocLayoutV3-ONNX` (third party) | Apache-2.0 | 141.86 | Newest Paddle layout model |
| Docling layout Heron | `docling-project/docling-layout-heron-onnx` | Apache-2.0 | 171.22 | RT-DETRv2; strong on documents |

### Recommendation

The clear choice is **PP-OCRv6**. It came out on 11 June 2026, its official repositories ship ONNX, it is
Apache-2.0, and its three tiers fall almost exactly on the three sizes asked for. Its own benchmark has a
"Screen" category (UI text), and medium and small beat PP-OCRv5 server on it by a wide margin (82.5 and
79.7 against 68.1). Those figures are the maker's own and not independently checked. The v5 models are
known to run on ORT Web, and v6 uses ordinary convolution blocks, but v6 on the site's ORT build is not
verified. That is the first thing to test.

| Size | Files | Total | Why |
|---|---|---|---|
| Small | v6 tiny det + v6 tiny rec | 6.2 MB | Detection as good as v5 mobile at a third of the size; reading as good as v5 mobile. Enough to find names and tokens in a clear screenshot |
| Medium | v6 small det + v6 small rec + text line orientation | 37.8 MB | The best value. Beats v5 server. Handles rotated lines |
| Large | v6 medium det + v6 medium rec + text line and document orientation | 152.2 MB | Best open small OCR seen. Handwriting is better (67.8 on English handwriting), though still not good |

### Verified on the site's build (14 November 2026)

Every PP-OCRv6 file and both PP-LCNet files run on the site's onnxruntime-web 1.24.1, on WebAssembly
(`ort.wasm.min.mjs`) and on WebGPU (the JSEP build, `ort.min.mjs`), with no patching: their operators
are all plain ones (Conv, ConvTranspose, Resize, Erf, HardSigmoid, ReduceMean, MatMul, Softmax and the
shape arithmetic; no TopK, no NonMaxSuppression, no quantized operator). The outputs on the two agree
to four places. Read out of the files by a small protobuf walk:

- detectors (opset 14): Add, Concat, Conv, ConvTranspose, Div, Erf, GlobalAveragePool (not medium),
  HardSigmoid, MaxPool, Mul, ReduceMean, Relu, Resize, Sigmoid;
- recognizers (opset 11): Add, AveragePool, BatchNormalization, Concat, Conv, Div, Erf, HardSigmoid,
  Identity, MatMul, MaxPool, Mul, Pow, ReduceMean, Relu, Reshape, Shape, Sigmoid, Slice, Softmax, Sqrt,
  Squeeze, Sub, Transpose, Unsqueeze (tiny has fewer);
- PP-LCNet (opset 7): Add, BatchNormalization, Concat, Conv, GlobalAveragePool, HardSigmoid, Identity,
  MatMul, Mul, Relu, Reshape, Shape, Slice, Softmax.

The recognizers' outputs are the CTC blank, the dictionary in `inference.yml` (6,904 characters for
tiny, 18,708 for small and medium), and a space: 6,906 and 18,710 classes. One model run, a random input,
in headless Chromium on four cores (two WebAssembly threads where the page is isolated: in milliseconds,
warm, the first run on the card compiling its programs and taking 75 to 350 ms more):

| Model | WebAssembly, 960 square | WebAssembly, 1920 by 1088 | WebGPU (RTX 3070 Ti), 960 square | WebGPU, 1920 by 1088 |
|---|---|---|---|---|
| tiny det | 64 | 156 | 53 | 122 |
| small det | 162 | 375 | 60 | 135 |
| medium det | 975 | 2,195 | 50 | 114 |

| Model | WebAssembly, 1 line 320 wide | WebAssembly, 8 lines 480 wide | WebGPU, 1 line | WebGPU, 8 lines |
|---|---|---|---|---|
| tiny rec | 5 to 11 | 41 | 4 | 10 |
| small rec | 15 | 173 | 6 | 21 |
| medium rec | 85 | 1,045 | 7 | 38 |
| text line orientation (160 by 80) | 4 (8 lines: 30) | | 4 | |
| document orientation (224 square) | 3 | | 4 | |

Whole readings with imgQuire's own steps, and how well they read, are in [imgQuire](imgQuire.md) under
Reading text. In short: every size read a 1920 by 1080 settings screenshot, light and dark, with all
454 characters right; tiny took 0.6 s on WebAssembly and 0.25 s on the card, large 12.4 s and 0.38 s.
Without a graphics card headless Chromium has no WebGPU, and a software one is not used.

The files' own settings, from their `inference.yml`: the detectors take ImageNet's mean and spread
applied to blue, green and red in that order (OpenCV's order), cut the map at 0.2, keep a line above
0.4 (tiny) or 0.45 (small, medium) and grow it by 1.4; the recognizers take 48 high, each value from
-1 to 1; the orientation models take 160 by 80 (lines: 0 or 180 degrees) and 224 square after the
shorter side is made 256 (pages: 0, 90, 180 or 270).

Add-ons worth offering separately:

- **English handwriting:** TrOCR small handwritten, int8, 63.6 MB, run on lines PP-OCRv6 has found.
- **Scripts v6 may not cover** (Cyrillic, Arabic, Devanagari, Korean and others): the PP-OCRv5 per-language
  recognisers in `monkt/paddleocr-onnx`, 7.8 to 13.4 MB each, behind the same detector.
- **Tables:** `Felix92/onnxtr-tablecenternet` at 29.4 MB.
- **Describing a whole page as structured text:** granite-docling, about 226 MB, as a separate "read this
  document" tool. It gives no boxes, so it cannot drive hiding or selection.

Not recommended: Tesseract (it is a second library, and it is weak on screenshots); Surya, GOT-OCR,
PaddleOCR-VL and LightOnOCR (far too big for a browser); SmolVLM and moondream for OCR (no boxes, and they
invent text).

## 2. Background removal and subject cut-out

### Candidates

| Model | Repository | Licence | ONNX sizes | In the browser? | Quality |
|---|---|---|---|---|---|
| U2-Net small (u2netp) | `BritishWerewolf/U-2-Netp` | Apache-2.0 | 4.57 (fp32) | likely, plain CNN at 320 x 320 | Rough edges; the old baseline |
| U2-Net | `BritishWerewolf/U-2-Net` | Apache-2.0 | 176.00 | likely | Superseded by ISNet at the same size |
| MODNet | `Xenova/modnet` | Apache-2.0 | fp32 25.89, fp16 12.98, int8 6.63 | Yes, `webml-community/remove-background-webgpu` uses it | Portraits only; fast; soft hair edges |
| MediaPipe selfie segmentation | `onnx-community/mediapipe_selfie_segmentation` | Apache-2.0 | 0.46 | likely | People only, low resolution; for a blur, not a cut-out |
| ISNet (DIS) general | `imgly/isnet-general-onnx` (MIT on the card); `onnx-community/ISNet-ONNX` (AGPL-3.0 on the card) | Upstream `xuebinqin/DIS` is Apache-2.0 | fp32 176.15, fp16 88.15; int8 44.31 in the onnx-community copy | likely, same graph family as RMBG-1.4 | Good general objects; RMBG-1.4 is this network retrained |
| ormbg | `onnx-community/ormbg-ONNX` | Apache-2.0 | fp32 176.12, fp16 88.12, int8 44.32 | Yes, transformers.js | ISNet trained on synthetic people; good on people, weaker on objects |
| RMBG-1.4 (BRIA) | `briaai/RMBG-1.4` | BRIA RMBG 1.4 licence: "source-available model for non-commercial use" | fp32 176.15, fp16 88.22, int8 44.40 | Yes, `Xenova/remove-background-webgpu` uses it | Clearly better than ISNet on mixed images in BRIA's own comparison |
| RMBG-2.0 (BRIA) | `briaai/RMBG-2.0` | CC BY-NC 4.0, **gated** | fp32 1,024, fp16 513.58, int8 366.09 | No: gated, and too big | Strong (BiRefNet trained on BRIA data) |
| BiRefNet lite | `onnx-community/BiRefNet_lite-ONNX`; WebGPU rewrite `wonfy/BiRefNet_lite-ONNX-webgpu`; 512 x 512 version `shozebDev/birefnet-lite-512-onnx` | MIT | stock fp16 114.54; rewrite fp16 123.21; 512 fp16 98.45 | The stock export does not run on WebGPU (see above); the rewrite is reported to | Very clean edges at 1024 x 1024; the best open option near this size |
| BiRefNet (full) | `onnx-community/BiRefNet-ONNX`, `...-portrait-ONNX`; matting `ZhengPeng7/BiRefNet-matting`, `ZhengPeng7/BiRefNet_HR-matting` | MIT | fp16 489.67 | Too big | State of the art on DIS5K; too big |
| BEN2 base | `onnx-community/BEN2-ONNX`, `PramaLLC/BEN2` | MIT | fp16 219.12 (fp32 222.93 in PramaLLC) | transformers.js copy exists; WebGPU not verified | Maker reports better hair and edges than BiRefNet; maker's claim |
| InSPyReNet SwinB | `OS-Software/InSPyReNet-SwinB-Plus-Ultra-ONNX` | MIT | fp32 395.32, fp16 199.13 | not verified | Excellent edges at high resolution; heavy |

**Click to select (a point or a box picks the object).**

| Model | Repository | Licence | ONNX sizes (encoder + decoder) | In the browser? | Quality |
|---|---|---|---|---|---|
| SlimSAM 77 | `Xenova/slimsam-77-uniform` | Apache-2.0 | int8 8.88 + 4.90; fp16 12.17 + 8.55 | Yes, `Xenova/segment-anything-webgpu` | SAM pruned to 1.4 percent; masks are coarser than SAM but usable |
| SlimSAM 50 | `Xenova/slimsam-50-uniform` | Apache-2.0 | int8 30.07 + 4.90; fp16 48.65 + 8.55 | Yes | Better than 77 |
| MobileSAM | `PulpCut/mobilesam-onnx` (third party) | Apache-2.0 upstream | 28.20 + 16.51 (8.84 quantized) | Widely used in browsers with ORT Web; this copy not verified | About as good as the original SAM on single objects |
| EdgeSAM | `chongzhou/EdgeSAM` | S-Lab License 1.0, non-commercial | 22.10 + 15.94 | not verified | Better than MobileSAM per its paper |
| SAM 2.1 tiny | `onnx-community/sam2.1-hiera-tiny-ONNX` | Apache-2.0 upstream (`facebookresearch/sam2`); not stated on the copy | q4 43.76 + 7.13; int8 52.57 + 8.66; fp16 67.01 + 10.45 | transformers.js | Clearly better masks than SAM 1 and its small copies |
| SAM 2.1 small / base plus | `onnx-community/sam2.1-hiera-small-ONNX`, `...-base-plus-ONNX` | Apache-2.0 upstream | small q4 48.26 + 7.13; base plus q4 74.62 + 7.13, fp16 152.78 + 10.45 | transformers.js | Better again |
| SAM 3 tracker | `onnx-community/sam3-tracker-ONNX` | SAM License (custom), upstream is gated | q4 368.95 + 8.24 | Too big | Too big |

**Hair and fine edges (matting).**

| Model | Repository | Licence | ONNX sizes | Notes |
|---|---|---|---|---|
| ViTMatte small | `Xenova/vitmatte-small-composition-1k`, `...-distinctions-646` | MIT upstream (`hustvl/ViTMatte`); the HF original is tagged Apache-2.0 | fp32 103.89, int8 27.50 | Needs a trimap (sure, unsure, background), which can be made from a SAM or BiRefNet mask. Composition-1k is built from the Adobe matting set, whose own terms are research-only; whether that reaches the weights is not settled |
| BiRefNet matting | `ZhengPeng7/BiRefNet_HR-matting` | MIT | 444.47 safetensors, no ONNX | Too big |

### Recommendation

| Size | Model | Total | Why |
|---|---|---|---|
| Small | MODNet fp16 for people, plus SlimSAM 77 int8 for clicking on anything | 13.0 + 13.8 = 26.8 MB (or 6.6 MB MODNet int8 alone) | Nothing small cuts out general objects well. MODNet does people; SlimSAM lets her click the object she means |
| Medium | ormbg int8 for one-press removal, plus SAM 2.1 tiny q4 for clicking | 44.3 + 50.9 = 95.2 MB, or either alone at about 50 | ormbg is Apache and good on people; SAM 2.1 tiny gives clean masks on anything she points at. RMBG-1.4 is better but its licence is BRIA's non-commercial one |
| Large | BiRefNet lite fp16 (the WebGPU rewrite, or the 512 x 512 version at 98 MB) | 123.2 MB | MIT, and edges are clearly better than anything smaller. Pair with ViTMatte small int8 (27.5 MB) for hair if needed |

BEN2 (219 MB, MIT) and InSPyReNet (199 MB, MIT) are the choices just over the large size.

### For grading's parts: verified on the site's build (14 November 2026)

Grading a thing a model found offers two choices, quietly, as reading text does: small, SlimSAM 77 int8 to press a
thing and MODNet fp16 for Subject and Background (27 MB); better, SAM 2.1 tiny q4 and ormbg int8 (96 MB). The
owner allowed these four repositories, with their small config files, to be downloaded to this machine once; they
are in `~/.cache/quire-model-trials/parts/`, each checked against its listing's digest. Pinned
(`src/quire/img/parts/models.ts`):

| Repository | Commit | File | Bytes | SHA-256 |
|---|---|---|---|---|
| `Xenova/slimsam-77-uniform` | 5850ab45f587c112167512ffef949107115e26a0 | onnx/vision_encoder_quantized.onnx | 8,882,165 | cce23c7b…2e5d4f330932738fb67ba518e04b0d99ccdd1cccd22a7da4e01f2971 |
| | | onnx/prompt_encoder_mask_decoder_quantized.onnx | 4,903,810 | cb90b279…f549d2cab7fd6e20c38522438c65d84bdcca3d2a764cff7d857fdce2 |
| `Xenova/modnet` | fa2fa546052fba4c08921230a26cc69a333fca12 | onnx/model_fp16.onnx | 12,984,781 | 25f165da…9bfd30830a575f1f0490f1acd995975cb349bc02f3d79332e1fe5cf6 |
| `onnx-community/sam2.1-hiera-tiny-ONNX` | 814a066640debee5a91e70aa401fb8e17e030503 | onnx/vision_encoder_q4.onnx (+ .onnx_data) | 366,089 + 43,758,848 | c3efeef6… + ca3afaa9… |
| | | onnx/prompt_encoder_mask_decoder_q4.onnx (+ .onnx_data) | 226,444 + 7,130,112 | 9d07a46c… + 5e912af5… |
| `onnx-community/ormbg-ONNX` | 034e2d884afbab897e10e78fc5bb566b29533fd6 | onnx/model_int8.onnx | 44,315,136 | 905f6c0d…4e10d64e9ee54216ab2ae0f6ee01f5ee017dadedaba120c4eb854714 |

The full digests are in the table in code. SAM 2.1's q4 files keep their weights in an `.onnx_data` file beside
them, given to ONNX Runtime as external data. Inputs, read from the sessions: SlimSAM's encoder `pixel_values`
(1, 3, 1024, 1024) to `image_embeddings` and `image_positional_embeddings`, its decoder `input_points`,
`input_labels` (int64) and the two embeddings to `iou_scores` and `pred_masks` (three 256 square masks); SAM
2.1's encoder gives `image_embeddings.0` to `.2`, its decoder takes those, the points, labels and `input_boxes`
(given empty) and gives `iou_scores`, `pred_masks` and `object_score_logits`; ormbg `pixel_values` (1, 3, 1024,
1024, from 0 to 1) to `alphas`; MODNet `input` (shorter side 512 in steps of 32, from -1 to 1) to `output`.

Every session loads and runs right on WebAssembly. On WebGPU (the JSEP build): both image encoders run right;
SlimSAM's decoder runs right but slower there (210 against 100 ms); SAM 2.1's decoder runs but gives a wrong
mask (none of a figure pressed); MODNet's fp16 file will not load (a `com.microsoft.FusedConv` node with no
WebGPU kernel), nor ormbg ("using ceil() in shape computation is not yet supported for MaxPool"). So only the
encoders are put on the card. Times, a 1200 by 800 scene, four cores (two WebAssembly threads), RTX 3070 Ti:

| Choice | First press (sessions and encoding), WebAssembly | The same, encoder on the card | A press after | Subject |
|---|---|---|---|---|
| Small | 2.7 s | 2.5 s | 90 to 110 ms | 0.6 s |
| Better | 3.8 s | 1.4 s | 60 ms | 19 to 20 s |

A press on a drawn figure outlined all of its coat and none of the far sky with either choice; presses on the
sky with an Alt-press on the figure gave 94 to 95 percent of the sky and none of the coat; both subject models
took 81 percent of the figure and nothing else. SAM 2.1's ONNX copy says no licence on its card; its upstream,
`facebookresearch/sam2`, is Apache-2.0.

### For the cut-out: BiRefNet lite at 512 on WebAssembly (15 November 2026)

| Repository | Commit | File | Bytes | SHA-256 |
|---|---|---|---|---|
| `studioludens/birefnet-lite-512` | 962e67969ec6acec9c19fab76acee4f5e22e990c | onnx/model_fp16.onnx | 98,484,532 | eff9216bb2f9d3f023d9c2b7196845a7485739ab1f231593633e4d2344ffc516 |

MIT; its card says the weights are a converted copy of ZhengPeng7/BiRefNet_lite (MIT), copyright ZhengPeng (2024)
and Studio Ludens V.O.F. (2026); both are credited in the models' notices. It takes the picture stretched to 512 by
512 with ImageNet's mean and spread and gives logits at 512 by 512. The owner allowed the download; it was fetched
once into `~/.cache/quire-model-trials/parts/`.

Why it is Best: the 1024 BiRefNet took more than 4.4 GB of the graphics card's memory and ran it out beside the
owner's programs, so it mostly ended with "the graphics card was too busy to finish". ormbg at 1024 on WebAssembly
took 12 to 17 s on seven of her photographs and came out washed-out and patchy on things that are not people; the
512 BiRefNet's raw mask was clean and solid on six of the seven (on the seventh, a mineral on a wall, it found
nothing), in 2.0 to 3.4 s warm on four WebAssembly threads, 4 to 6 s the first time. On the graphics card the 512
file gives an empty mask with no failure from ONNX Runtime: the card refuses one shader ("no matching constructor
for 'i32(vec4<u32>)'", pipeline `computeSliceOffsets`), so it is never put there. In this repository's test
(`cutout/real.test.ts`, the drawn figure on green) it kept 94 percent of the figure and none of the ground, in 2.7
to 2.8 s warm at 2 and 12 megapixels. Its mask is kept at 512 a side and laid on by the cut-out's edge step at that
size; what that does to the edges is in [cutout](cutout.md).

### For the cut-out: verified on the site's build (14 November 2026)

The cut-out offers two qualities, quietly, as reading text does: Quick, MODNet fp16 (13 MB), and Best, BiRefNet
lite at 512 by 512 fp16 (98 MB), where it starts, both on WebAssembly. The section after this one says how Best came
to be. Until 15 November 2026 there were three: Quick, Better (ormbg int8, 44 MB) and Best, BiRefNet lite at 1024
fp16 (123 MB) on a graphics card only. What follows here is kept as what was tried then. The owner
allowed exactly two more files to be fetched to this machine once, with their small config files, into
`~/.cache/quire-model-trials/parts/`; each was checked against its listing's digest:

| Repository | Commit | File | Bytes | SHA-256 |
|---|---|---|---|---|
| `onnx-community/BiRefNet_lite-ONNX` | de15b22ba131738a16dff04aab8bdf8dc32e3ac1 | onnx/model_fp16.onnx | 114,538,221 | d39b897c…8bfec402 |
| `wonfy/BiRefNet_lite-ONNX-webgpu` | c40eaa22fb1af9edcf75c7b79d25ed8a8e901140 | onnx/model_fp16.onnx | 123,210,389 | 2290313b…e9cff2d7 |

The full digests were in `src/quire/img/parts/models.ts` (`BIREFNET_FILES`) until BiRefNet was taken out; they are in that file's history. The rebuild's card says MIT, names
`ZhengPeng7/BiRefNet_lite` as its base and `onnx-community/BiRefNet_lite-ONNX` as where it started, says the weights
are unchanged and only the graph rewritten (constants folded, wide Concat and Split nodes made trees, Sum nodes
made chains of Add, the deformable convolutions' GatherND made a Gather with no int64 left, so every node uses at
most 7 storage buffers), carries an MIT licence file (Copyright 2024 ZhengPeng) and the scripts that made it. Its
input is `input_image` (1, 3, 1024, 1024, ImageNet's mean and spread), its output logits.

On the site's onnxruntime-web 1.24.1 in headless Chromium (four cores, two WebAssembly threads, an RTX 3070 Ti),
each model in a worker and a runtime of its own, on a drawn figure with a head of fine strands on green, at 2
and 12 megapixels (the model's own work is the same; times warm):

| Model | WebAssembly | WebGPU | Figure kept, ground kept |
|---|---|---|---|
| MODNet fp16 | 0.6 s | will not load there (fused convolution); runs on WebAssembly | 70 to 73 percent, 0 |
| ormbg int8 | 19.5 s | will not load there (pooling); runs on WebAssembly | 94, 0 |
| BiRefNet lite, stock fp16 | out of memory (`std::bad_alloc` in OrtRun) | out of memory in its operators that fall back to the processor | |
| BiRefNet lite, rebuild fp16 | out of memory (`std::bad_alloc`) | 0.86 s (2.5 s the first time), 0.90 s at 12 MP | 94, 0 |

So the rebuild was the one offered, on the card only, until it was taken out. Whether it gives the stock export's mask within a small
bound could not be checked here, since the stock file runs nowhere on the site's runtime, and no other runtime
is on this machine; its card's own comparison (fp16 against the fp32 stock on the processor: at most 0.07
percent of pixels moved by more than 1/255) is its maker's claim. Once, with the machine busy with another
test run, the rebuild gave a mask that was all kept; run again alone it gave the right one; the cut-out refuses
a mask all kept or all gone.

## 3. Upscaling and restoration

Upscalers trained with a GAN invent texture that was not in the picture. Those trained for PSNR (plain
fidelity) invent much less and look softer. Each row says which.

### Candidates

| Model | Repository | Licence | ONNX sizes | In the browser? | Invents? | Quality |
|---|---|---|---|---|---|---|
| Real-ESRGAN general x4v3 (SRVGG compact) | weights: GitHub release `v0.2.5.0/realesr-general-x4v3.pth` (4.89); ONNX copies `TheGuy444/Real-ESRGAN-ONNX` (4.84), `xrds/realesrgan-x4v3-fixed` (int8 4.87) | BSD-3-Clause | about 4.9 | Likely (plain conv + PixelShuffle); these copies not verified | GAN, mild | The usual small real-photo upscaler; there is also a `wdn` version with a denoise strength |
| Real-ESRGAN x4plus | `imgdesignart/realesrgan-x4-onnx`; `lxfater/inpaint-web/realesrgan-x4.onnx` | BSD-3-Clause upstream; the copies state none or GPL-3.0 (inpaint-web) | fp32 67.05, fp16 33.75 | Yes, inpaint-web runs it with ORT Web, WebGPU or WASM | GAN, strong | Sharp, sometimes painterly; the reference most others compare to |
| Real-ESRGAN x4plus anime 6B | GitHub release `RealESRGAN_x4plus_anime_6B.pth` (17.94) | BSD-3-Clause | needs export, about 18 | not verified | GAN | For drawings and anime |
| Swin2SR lightweight x2 | `Xenova/swin2SR-lightweight-x2-64` | Apache-2.0 (upstream `mv-lab/swin2sr`) | fp32 8.08, fp16 7.52, q4 5.68 | Yes, transformers.js | No (PSNR) | Clean 2x for clean pictures |
| Swin2SR real-world x4 | `Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr` | Apache-2.0 | fp32 52.77, fp16 32.36, int8 21.44 | Yes, transformers.js | Little (PSNR) | Honest 4x for real photos; softer than Real-ESRGAN |
| Swin2SR compressed x4 | `Xenova/swin2SR-compressed-sr-x4-48` | Apache-2.0 | fp16 32.74, int8 21.64 | Yes | Little | Trained on JPEG-damaged input; good on screenshots that were recompressed |
| Swin2SR classical x2 | `Xenova/swin2SR-classical-sr-x2-64` | Apache-2.0 | fp16 32.43, int8 21.47 | Yes | No | Best fidelity of the Swin2SR set on clean input |
| RealPLKSR x2 / x4 | `darktable-org/upscale-realplksr-onnx` | MIT | 29.63 / 29.71 | not verified in browsers; darktable chose it for its own upscaler | Mild | Modern, fast pure-conv design; a good middle choice |
| APISR | `Xenova/4x_APISR_GRL_GAN_generator-onnx`, `Xenova/2x_APISR_RRDB_GAN_generator-onnx` | **GPL-3.0** | 4x: fp32 6.49, fp16 5.21; 2x: fp16 9.03 | Yes, transformers.js | GAN | Anime only |
| waifu2x (nunif) | `deepghs/waifu2x_onnx` (CUNet 5.2, Swin-UNet 16.8 to 19.0 per file); `nunif/waifu2x` zips | MIT upstream (`nagadomi/nunif`); the `nunif/waifu2x` HF copy is tagged AGPL-3.0 | 5.2 to 19.0 | Yes, the official waifu2x site runs these ONNX files in the browser | Little | Excellent for drawings and art scans, with noise levels 0 to 3; has a "photo" Swin-UNet too |
| Real-CUGAN | `bilibili/ailab` | MIT | needs export (from ncnn or PyTorch) | not verified | GAN | Anime |
| SPAN, OmniSR, DAT light | `hongyuanyu/SPAN` (Apache-2.0); `Acly/Omni-SR` (Apache-2.0, 1.7 safetensors); `zhengchen1999/DAT` (Apache-2.0) | as listed | no ONNX published; would need export | not verified | No (these weights are PSNR) | Small and accurate on clean input; not trained for real-world damage |
| SwinIR | `Heliosoph/swinir-onnx` (realSR x4 121.76, denoise 54.86); `rocca/swin-ir-onnx` (61.32) | Apache-2.0 | as listed | `rocca` built it for a browser demo; not verified on current ORT | GAN (realSR) | Good, but Swin2SR is its successor |
| HAT real GAN | `MahoCommerce/Real_HAT_GAN_sharper-ONNX` | Apache-2.0 (upstream `XPixelGroup/HAT`) | 161.11 | not verified; attention at this size will be slow | GAN | Among the best real-world upscalers in benchmarks |
| ESPCN, FSRCNN | OpenCV `dnn_superres` models (GitHub) | Apache-2.0 (OpenCV) | under 0.1 | likely | No | Barely better than a good resize; not worth a download |

**Denoise, deblur, JPEG repair.**

| Model | Repository | Licence | ONNX size | Notes |
|---|---|---|---|---|
| SCUNet | `Heliosoph/scunet-onnx` (colour 15, 25, 50, real PSNR, real GAN; grey) | Apache-2.0 | 3.80 graph + 73.14 data each | Strong blind denoiser for real photos; the "real PSNR" one invents least |
| NAFNet deblur | `opencv/deblurring_nafnet` | MIT | 91.74 | Motion deblur (GoPro); not verified in browsers |
| NAFNet denoise | `qualcomm/NAFNet-DeNoise` (no files on Hugging Face), `litert-community/NAFNet-SIDD-width32-LiteRT` | MIT | width32 needs export | Excellent on the SIDD phone-noise benchmark |
| Restormer | `swz30/Restormer` | MIT | no ONNX found; would need export | Strong but heavy (26M parameters); attention over channels exports cleanly in principle |
| FBCNN | `jiaxi-jiang/FBCNN` | Apache-2.0 | no ONNX found; would need export | Built for JPEG artifacts, with a quality knob; size of the export not verified |
| SwinIR denoise | `Heliosoph/swinir-onnx` | Apache-2.0 | 54.86 | Fixed noise level 25 |

**Face restoration.** These do cross into inventing. They draw a plausible face from a prior learned on
thousands of faces, so eyes, teeth and skin are made up, and the result can look like someone else.

| Model | Repository | Licence | ONNX sizes | Notes |
|---|---|---|---|---|
| GFPGAN 1.4 | `netrunner-exe/Face-Upscalers-onnx`, `Meeperomi/GFPGANv1.4-onnx` | Apache-2.0 with listed third-party parts (upstream `TencentARC/GFPGAN`) | fp32 340.26, fp16 170.26 | Over budget; strong invention |
| RestoreFormer | `netrunner-exe/Face-Upscalers-onnx` | Apache-2.0 (RestoreFormer++ upstream) | fp16 146.22 | Same caution |
| CodeFormer | `yuvraj108c/codeformer-onnx`, `netrunner-exe/Face-Upscalers-onnx` | **S-Lab License 1.0, non-commercial** | fp32 337.17 to 376.80, fp16 188.58 | Has a fidelity dial, but still invents |
| GPEN | `netrunner-exe/Face-Upscalers-onnx` | No licence file upstream; the author withdrew models "due to commercial issues" | 256: fp16 38.03; 512: fp16 142.33 | Licence unclear; avoid |

### Recommendation

| Size | Model | Total | Why |
|---|---|---|---|
| Small | Real-ESRGAN general x4v3 for photos (4.9 MB), Swin2SR lightweight x2 for a faithful 2x (7.5 MB), waifu2x CUNet for art (5.2 MB) | 17.6 MB for all three, or about 5 each | Each is tiny. The ESRGAN one invents a little; the other two hardly at all |
| Medium | Swin2SR real-world x4 fp16 (32.4 MB) as the honest default, RealPLKSR x4 (29.7 MB) or Real-ESRGAN x4plus fp16 (33.8 MB) as the sharp one, SCUNet real PSNR (77 MB) as the denoiser | 32 to 110 MB | Gives her a choice between faithful and sharp, and a real denoiser |
| Large | HAT real GAN (161 MB) for upscaling, or Swin2SR compressed x4 plus SCUNet for damaged screenshots and photos | about 110 to 160 MB | HAT is the strongest real-world upscaler with an Apache licence and an ONNX file. Its speed in a browser is the open question |

Face restoration is not recommended for the first version. It invents faces and the good ones are either
over 150 MB or non-commercial.

### JPEG repair and enlarging: tried on the site's build (15 November 2026)

The owner allowed nine files to be downloaded to this machine once for a trial, each from its repository at a
pinned commit; they are in `~/.cache/quire-model-trials/restore/`, one folder each, and their SHA-256 were worked
out from those copies (every size matched the listing's). The files were read only by ONNX Runtime in the browser
and by a plain protobuf reader written for the trial.

| Model | Repository at commit, file | Bytes | SHA-256 |
|---|---|---|---|
| Swin2SR lightweight x2, fp16 | `Xenova/swin2SR-lightweight-x2-64` 92a21aca5713f20faf9a87590cdfbdce2e34112c, onnx/model_fp16.onnx | 7,524,409 | 96a120768ff28d61591be145e5bc9d71be62cd3df7dcc386fdbd36f15f2235dd |
| Swin2SR real-world x4, fp16 | `Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr` d0e9926970c93e472ce2392373d72597fc849027, onnx/model_fp16.onnx | 32,357,522 | 492b744c779e549212b5e10ab6eb0dacbb53566bc8b55cb608f47cbfcfd29d7d |
| Swin2SR real-world x4, fp32 | the same, onnx/model.onnx | 52,772,645 | f496dc73dcc01d778b1a12eb4c4038d6b27cd1c0b5bcd4258455ed6d7816c835 |
| RealPLKSR x4 | `darktable-org/upscale-realplksr-onnx` 0bb636eeeed5fffd256571c3cc440d9fdf62467e, onnx/model_x4.onnx | 29,711,010 | 8ce692652494e2e5c31e1f7c7ab61eb084e9a450cde727a374f5d6746cfe054b |
| Real-ESRGAN general x4v3, fp16 | `vlad-grig/realesr-general-x4v3-onnx` 0e95d93e454cf6b5de9bdf5a1c9e7ec340d38231, onnx/model_fp16.onnx | 2,444,980 | 19e86172c2f4345a40ac5b3467bcaa6702623d24f3defdf9feceb7a070f28288 |
| NMKD Jaywreck3 Lite, fp16 | `colpona/dejpeg-models` 3cc3250ce83e61bffdc1c6ffcfb27161951f5e9f, other-models/1x-NMKD-Jaywreck3-Lite-fp16.onnx | 10,114,140 | 4f72d8532e0632e87bcb0d03ff611bdac348e615873bb7c990c6291b0f08a495 |
| SCUNet real PSNR, fp16 | the same, scunet/scunet_color_real_psnr_fp16.onnx | 37,746,503 | 8923b09e240e0078b3247964e9b105cbfbb4da01e260b29a961d038f8fa7791a |
| 1xDeJPG RealPLKSR otf, fp32 | `nesaorg/1xDeJPG_realplksr_otf_fp32_fullyoptimized` 29a817ea2316bcf1f36c60dfc72dd510e9a24444, 1xDeJPG_realplksr_otf_fp32_fullyoptimized.onnx | 29,620,809 | 70832d4536202d7e83603debb7b3e47a798553f0b534e708a498a23939c905b2 |
| FBCNN colour, fp16 | `colpona/dejpeg-models` 3cc3250ce83e61bffdc1c6ffcfb27161951f5e9f, fbcnn/fbcnn_color_fp16.onnx | 143,910,675 | 1a678ff4f721b557fd8a7e560b99cb94ba92f201545c7181c703e7808b93e922 |

The commit of `colpona/dejpeg-models` above is gone (404, found on 24 December 2026): its history was written over.
The site now reads SCUNet and FBCNN from 8b3a030943c31183e0fc2d3f7ce6ec4001064b85 (`img/restore/models.ts`).
SCUNet's file is the same. FBCNN's is a new conversion that takes 256 by 256 and nothing else: on the drawn scene
at quality 30 it took the JPEG from 31.93 to 39.98 dB, a 1.2 megapixel picture in about two and a half seconds.

**Where each runs.** On the site's onnxruntime-web 1.24.1 in headless Chromium 157, four cores (two WebAssembly
threads), an RTX 3070 Ti for WebGPU, each model run through `tiles.ts` over a photograph from the photos page (1200
by 1600 for the repair models, 600 by 800 for the enlarging ones), and each answer checked by making it back to the
input's size and comparing (a right answer is near its input; a wrong one is far, whatever ONNX Runtime said). Times
are seconds a megapixel of what the model is given, the first tile (which builds the card's programs) included.
Memory is the browser's resident memory before and at the run's worst, and the card's memory in use, the whole
card's (other programs use it too, so it is rough):

| Model | Input | WebGPU | WebAssembly | Memory at worst |
|---|---|---|---|---|
| Swin2SR lightweight x2 fp16 | any size, given in whole steps of 8; loads only once its output is untied from its input's size (below) | **wrong answer, no error**: a fine pattern laced through the picture, 29.8 dB from the WebAssembly answer; 7.5 s | right; 98 s, with the "extended" rewriting only | 1.9 to 2.0 GB browser; card 3.0 to 3.3 GB |
| Swin2SR real-world x4 fp16 | as above | **wrong**, nothing like the picture; 21 s | right; 670 s, "extended" only | 2.6 to 2.8 GB browser |
| Swin2SR real-world x4 fp32 | steps of 8 | **wrong** at any rewriting and tile size (tiles of 256 and 128; the card's memory reached 7.8 of 8 GB at 256 with no error said); 16 to 27 s | right; 518 s | 2.6 to 3.2 GB browser |
| RealPLKSR x4 | fixed, 256 square (a tile is reflected out to it) | right; 75 s | right; 520 s | 3.4 to 3.8 GB browser |
| Real-ESRGAN general x4v3 fp16 | any size | right; 1.3 s | right; 69 s | 1.2 to 1.3 GB browser |
| Jaywreck3 Lite fp16 | any size, given in 16 bits | right; 1.7 s | right; 233 s | 1.5 GB browser; card 2.1 to 3.4 GB |
| SCUNet real PSNR fp16 | any size, in 16 bits | right with the "basic" rewriting only (the fuller ones fuse a convolution the card's runtime lacks); 8.7 s | right with "extended"; 93 s | 1.0 to 1.5 GB browser; card 3.1 to 5.0 GB |
| 1xDeJPG RealPLKSR | fixed, 256 square | right; 123 s | right; 359 s | under 1.9 GB browser |
| FBCNN colour fp16 | any size, with its quality as a second input | right; 1.0 s | right; 63 s | 1.6 GB browser; card 3.2 to 5.1 GB |

Every model loads and gives an answer somewhere, so none is dropped for not running. Half precision works where
the table says, on both. The fp16 Swin2SR exports name their output's height and width with their input's own
names, so ONNX Runtime sets aside an output the input's size and the run fails; renaming those names in the file's
bytes after its digest is checked (the output's and the half-precision value's before it, the last letter made
`_`, every length kept: `src/quire/img/restore/graph.ts`) lets both load. That Swin2SR comes out wrong on the card
in every file and every setting tried is ONNX Runtime 1.24.1's WebGPU, not the files: the same files are right on
WebAssembly. A browser just started gives no graphics adapter for its first moments; the tests wait before asking.

**What each is worth: repair.** The no-model repair's own pictures and qualities (`deblock.test.ts`: three
photographs from the photos page made small, three screenshots kept as PNG, a chart drawn in the test and the
Torrens Serif cover, each compressed by libjpeg through sharp at 4:2:0), each model run on the card over the decoded
JPEG; PSNR of red, green and blue, and SSIM of the luminance, against the clean picture. Gain over the no-model
repair, the mean of the kind, and in brackets the worst single picture's PSNR gain:

| Kind and model | 10 | 20 | 30 | 50 | 75 | 90 |
|---|---|---|---|---|---|---|
| Photographs, Jaywreck3 | +0.11 dB / +0.002 (-0.03) | +0.45 / +0.007 | +0.38 / +0.004 | -0.18 / -0.005 | -1.52 / -0.015 | -4.40 / -0.024 |
| Photographs, SCUNet | +1.00 / +0.016 (0.73) | +1.30 / +0.011 | +1.36 / +0.007 | +1.34 / +0.003 (0.59) | +1.10 / -0.001 (0.22) | -0.20 / -0.006 (-1.29) |
| Photographs, FBCNN | +1.40 / +0.021 (1.18) | +1.62 / +0.017 | +1.77 / +0.015 | +1.92 / +0.012 (1.09) | +2.05 / +0.008 (1.16) | +2.00 / +0.003 (1.11) |
| Photographs, DeJPG | | -1.82 / -0.055 (-4.19) | | -2.20 / -0.043 (-5.19) | | |
| Screenshots, Jaywreck3 | +0.89 / +0.016 | +0.55 / +0.015 | +0.28 / +0.011 (-0.54) | -1.44 / +0.003 | -4.48 / -0.003 | -9.25 / -0.007 |
| Screenshots, SCUNet | +1.09 / +0.013 (0.75) | +2.03 / +0.013 | +2.28 / +0.013 | +2.54 / +0.011 (0.59) | +1.43 / +0.004 (-0.62) | -2.70 / -0.001 (-4.99) |
| Screenshots, FBCNN | +2.39 / +0.029 (2.17) | +2.81 / +0.022 | +3.14 / +0.020 | +3.06 / +0.012 (0.87) | +3.25 / +0.006 (2.18) | +1.82 / +0.002 (1.51) |
| Screenshots, DeJPG | | +1.06 / +0.015 | | +0.18 / +0.007 (-0.53) | | |
| Drawings, Jaywreck3 | +1.92 / +0.013 | +2.40 / +0.011 | +1.05 / +0.006 | +0.51 / +0.001 | -2.21 / -0.002 | -5.26 / -0.004 |
| Drawings, SCUNet | +2.20 / +0.012 | +3.83 / +0.013 | +2.95 / +0.008 | +2.62 / +0.003 (1.00) | +1.53 / +0.000 (-0.78) | -1.24 / -0.003 (-3.06) |
| Drawings, FBCNN | +2.99 / +0.019 (0.19) | +5.47 / +0.016 | +4.68 / +0.010 | +5.66 / +0.005 | +6.15 / +0.003 | +4.72 / +0.001 |

(DeJPG was run at 20 and 50 only: at 123 seconds a megapixel on the card the full table would have taken an hour.)
FBCNN is told the file's quality as `1 - quality / 100`, as its makers' code gives it; told the other way round at
20 it gave 0.4 to 2.1 dB over the no-model repair, against 1.6 to 5.5 told right. In the editor, a 1280 by 960
scene compressed by Chromium at quality 30 went from 31.93 dB to 32.17 with the no-model repair, 38.04 with SCUNet
and 39.99 with FBCNN.

**How much each invents, looked at at 200%.** FBCNN: the blocks and the ringing go and the texture that was there
stays (bark, dew on grass, a screenshot's letters); nothing was seen that the clean picture lacks; it stays closest.
SCUNet: the blocks go, and with them some fine texture, which it smooths into a soft wash (a tree's bark at 20, the
dew drops at 50); it invents nothing but loses detail, more as the quality rises, which is why it does worse than
the no-model repair above 50. Jaywreck3: smooths hard, takes the dew away at 50, and gives dark screenshots a warm
cast they did not have; dropped. DeJPG: sharpens and adds contrast and halos round edges, the grass greener and
crisper than the clean picture; it **invents visibly** and is not offered.

**What each is worth: enlarging.** The same photographs and screenshots and the Torrens Serif cover, each made two
and four times smaller (cut to a whole number of the factor first, made smaller by sharp's Lanczos-3), enlarged
again, against the original. The editor's own filter is Lanczos-3 with pixel middles lined up; sharp's enlargement
was found half a pixel off (best matched one pixel up and left), which cost it about 3 dB at twice, so the baseline
is a Lanczos-3 written for the trial with the middles lined up. Gain over that, the mean of the kind (the worst
picture's in brackets); the drawing is the cover alone:

| Model | Photographs | Screenshots | Drawing |
|---|---|---|---|
| Swin2SR lightweight, twice | +1.93 dB / +0.029 (1.09) | +5.96 / +0.035 (3.78) | +8.42 / +0.020 |
| Swin2SR lightweight run twice, four times | +1.08 / +0.073 (0.78) | +1.33 / +0.044 (0.76) | +4.35 / +0.041 |
| RealPLKSR, four times | +0.40 / +0.061 (-0.44) | +1.07 / +0.035 (0.68) | +3.66 / +0.038 |
| Swin2SR real-world fp16, four times | -0.35 / +0.026 (-0.96) | +0.95 / +0.036 (0.53) | +3.93 / +0.048 |
| Real-ESRGAN general x4v3, four times | -1.83 / -0.021 (-2.73) | -0.72 / +0.018 (-1.47) | +0.65 / +0.022 |

These pictures were made smaller by a clean filter, which is what the Swin2SR lightweight model was trained on; a
picture that came small from a camera or a screenshot tool will gain less. Looked at at 200%: Swin2SR lightweight
gives sharp, faithful edges and leaves soft what was soft; at four times its edges are crisp where the original's
were, a little cleaner than the original in places, but nothing new appears. RealPLKSR is a little sharper than the
filter, with some edges drawn harder than they were. Swin2SR real-world paints soft, smooth blobs, a watercolor of
the flowers. Real-ESRGAN paints hard-edged shapes and texture over the flowers that were not there: it **invents
visibly** and is not offered.

**Chosen.** For repair, two sizes beside the no-model repair, which stays the first choice: Better, SCUNet (38 MB),
offered for files at quality 50 or below; Best, FBCNN (144 MB), better than SCUNet everywhere and by a margin seen
at 200% (texture kept against texture washed). Both on the graphics card only: on WebAssembly a megapixel takes 63
(FBCNN) to 93 (SCUNet) seconds, about a quarter of an hour for a phone's photograph. There is no 10 MB size: the one
candidate near it, Jaywreck3, does worse than the no-model repair above quality 30 and shifts colours.

For enlarging, one size: Sharp, Swin2SR lightweight (8 MB), twice as large, run a second time over its own answer
for four times. It beat every four-times model on photographs, invents least, and is the smallest; RealPLKSR and
Swin2SR real-world, at 30 to 53 MB, are not better by any measure here, and Real-ESRGAN invents. It runs on
WebAssembly everywhere, since it is wrong on the card: about a minute and a half for a megapixel given at twice,
and five times that for four times (the second pass is over four times the pixels).

Dropped: Jaywreck3 (worse above 30, a colour cast), DeJPG (invents), Real-ESRGAN (invents), RealPLKSR and both
Swin2SR real-world files (not better than the smaller model, and slow: 75 seconds a megapixel on the card, 520 to
670 on WebAssembly).

**Licenses, as far as they could be confirmed.**

- Swin2SR lightweight (offered): `Xenova/swin2SR-lightweight-x2-64` is tagged Apache-2.0 on its card; upstream,
  `mv-lab/swin2sr`, is Apache-2.0. Xenova converts models for transformers.js from their makers' weights; the
  conversion itself was not checked against the upstream weights.
- SCUNet and FBCNN (offered): `colpona/dejpeg-models` is tagged Apache-2.0 as a whole repository, and its README
  says only that the files were converted with the scripts at codeberg.org/dryerlint/dejpeg. The tag cannot be read
  file by file: the same repository also holds BRIA's RMBG, whose own license is non-commercial, so the tag is not a
  statement about each file. Upstream, `cszn/SCUNet` and `jiaxi-jiang/FBCNN` are Apache-2.0, and a plain conversion
  of their weights carries that license. Not confirmed: that these files are those weights converted and nothing
  else, and the converter's own terms. The converter's note that the fp16 files "may or may not work" was not seen
  in the README read; both files were found to run right here.
- Not offered, for the record: Jaywreck3 said to be WTFPL (not read); DeJPG's author's card says CC-BY-4.0 and the
  upload has no card; RealPLKSR MIT (darktable's card); Real-ESRGAN BSD-3 upstream, a third party's upload.

## 4. Removing objects and filling gaps (inpainting, no text prompt)

| Model | Repository | Licence | ONNX size | In the browser? | Resolution | Quality |
|---|---|---|---|---|---|---|
| MI-GAN 512 Places2 | `andraniksargsyan/migan` (`migan_pipeline_v2.onnx` 28.08, `migan.onnx` 29.55); `anyisalin/migan-onnx` | MIT (code and weights, Picsart) | 28.1 | **Yes.** Built for mobile and web; `inpaint-web` runs it in the browser on ORT Web, WebGPU or WASM | The pipeline file takes any size, crops around the mask, works at 512 x 512 and blends back | Close to LaMa on Places2 at a fraction of the size, per its ICCV 2023 paper; best for small and medium holes |
| LaMa (big-lama) | `Carve/LaMa-ONNX` (`lama_fp32.onnx` 208.04); `anyisalin/big-lama-onnx` (207.48); `smile-forge/big-lama-onnx` (208.85) | Apache-2.0 | 208 | Not verified on ORT Web. Uses DFT (opset 17), which is on ORT's WebGPU list | Carve's export is fixed at 512 x 512; other sizes need re-export | The reference for large holes and repeating texture (fences, brick, tiles) |
| LaMa (OpenCV) | `opencv/inpainting_lama` | Apache-2.0 | 92.59 | not verified | not verified | The OpenCV card names Carve's fp32 file as its source, but the file is under half the size; what changed is not verified |
| AOT-GAN | `Liiesl/aot-inpainting-onnx` | not stated | 23.07 | not verified | not verified | Older; licence unknown |
| MAT | `fenglinglwb/MAT` | **CC BY-NC 4.0** | no ONNX | No | 512 | Good on large holes; too heavy and non-commercial |
| ZITS | `DQiaole/ZITS_inpainting` | Apache-2.0 | no ONNX; several networks | No | | Good on buildings and lines; too complex to port |

Tiling: neither model needs tiling in the usual sense. Both work on a crop around the mask, resized to
512 x 512, and the result is blended back at full resolution. For a large hole in a large picture, the crop
is scaled down, so the fill is soft; the MI-GAN authors suggest small strokes for large areas.

### Recommendation

| Size | Model | Total | Why |
|---|---|---|---|
| Small | MI-GAN pipeline | 28.1 MB | MIT, proven in a browser, handles crop and blend itself |
| Medium | MI-GAN pipeline | 28.1 MB | There is no good model between 30 and 200 MB. The OpenCV LaMa file at 92.6 MB might be one, if testing shows it is LaMa unchanged |
| Large | LaMa big-lama fp32 (Carve) | 208 MB | Best open fill for large holes and textures. Just over the size; an fp16 export would be about 104 MB (not published) |

## 5. Understanding a picture

A useful trick for tagging: zero-shot models (CLIP, SigLIP) need a text tower to turn words into
vectors, and the text tower is the big half. If the list of tags is fixed, the text vectors can be worked
out once ahead of time and shipped as a small table, so only the vision tower is downloaded.

### Candidates

| Job | Model | Repository | Licence | ONNX sizes | In the browser? | Quality |
|---|---|---|---|---|---|---|
| Classify (1,000 ImageNet classes) | MobileNetV4 conv small | `onnx-community/mobilenetv4_conv_small.e2400_r224_in1k` | Apache-2.0 (timm); not stated on the copy | fp32 15.09, fp16 7.56, int8 3.93 | Yes, transformers.js | 73.8 percent top-1 on ImageNet (timm); ImageNet classes are odd for real use |
| Classify | MobileNetV4 conv medium | `onnx-community/mobilenetv4_conv_medium.e500_r256_in1k` | Apache-2.0 | fp16 19.43, int8 10.00 | Yes | About 80 percent top-1 |
| Zero-shot tags | SigLIP 2 base 224 | `onnx-community/siglip2-base-patch16-224-ONNX` | Apache-2.0 (upstream `google-research/big_vision`) | vision q4 63.27, fp16 186.04, int8 94.55; text int8 283.44 | Yes, transformers.js | The best open zero-shot family; with precomputed tag vectors only the vision part is needed |
| Zero-shot tags | CLIP ViT-B/32 | `onnx-community/clip-vit-base-patch32-ONNX` | MIT | whole model int8 153.48, q4 189.45 | Yes | Older and weaker than SigLIP 2 |
| Zero-shot tags | MobileCLIP S0 / S2 | `Xenova/mobileclip_s0`, `Xenova/mobileclip_s2` | **Apple ML Research licence: "for the sole purpose of scientific research"** | S0 vision int8 11.85, text int8 42.80 | Yes | Very good for its size, but research-only |
| Tagging | RAM++ | `xinyu1205/recognize-anything-plus-model` | Apache-2.0 | 3,010 PyTorch, no ONNX | No | 4,585 tags, strong; far too big |
| Tagging (anime only) | WD SwinV2 tagger v3 | `SmilingWolf/wd-swinv2-tagger-v3` | Apache-2.0 | 467.46, quint8 170.42 (third party) | likely | Only for drawings |
| Objects (80 COCO classes) | D-FINE nano | `onnx-community/dfine_n_coco-ONNX` | Apache-2.0 (upstream `Peterande/D-FINE`) | fp32 15.26, fp16 7.87, int8 4.48 | Yes, transformers.js | 42.8 AP on COCO (paper), better than YOLO nano models |
| Objects (365 classes) | D-FINE small Objects365 | `onnx-community/dfine_s_obj365-ONNX` | Apache-2.0 | fp16 21.34, int8 11.33 | Yes | Many more everyday classes |
| Objects | RF-DETR nano / small / medium | `onnx-community/rfdetr_nano-ONNX`, `..._small-ONNX`, `..._medium-ONNX` | Apache-2.0 | nano q4 25.04, fp16 54.36; medium fp16 60.86 | Yes, transformers.js | Highest COCO AP in this size class at release (Roboflow's figures) |
| Objects | RT-DETR v2 r18 | `onnx-community/rtdetr_v2_r18vd-ONNX` | Apache-2.0 | fp16 40.75, int8 20.99 | Yes | Good; D-FINE and RF-DETR beat it |
| Objects | YOLOv10, YOLO11, YOLO26 | `onnx-community/yolov10n`, `onnx-community/yolo26n-ONNX` | **AGPL-3.0** | fp16 4.74 to 4.98 | Yes | Good, but see licences below |
| Objects by name | OWLv2, Grounding DINO tiny | `onnx-community/owlv2-base-patch16-ensemble-ONNX`, `onnx-community/grounding-dino-tiny-ONNX` | Apache-2.0 | int8 163.17; int8 203.82 | Yes | Finds anything named in words; slow and big |
| Faces | YuNet | `opencv/face_detection_yunet` | MIT (OpenCV zoo) | 0.23, int8 0.10 | likely, tiny CNN | Fast and good to about 10 px faces; made for this |
| Faces | BlazeFace | `garavv/blazeface-onnx` (third party) | Apache-2.0 upstream (MediaPipe); copy not stated | 0.54 | likely | Made for near selfie faces; misses small faces in crowds |
| Faces | SCRFD | `immich-app/scrfd_34g_gnkps` and others | Code MIT; **models "for non-commercial research purposes only"** (insightface) | 0.6 to 17 | likely | Best accuracy, licence restricted |
| Caption | Florence-2 base | `onnx-community/Florence-2-base` | MIT | q4 set about 215 | Yes, WebGPU demo | Captions at three lengths, object detection, OCR with regions, in one model |
| Caption | SmolVLM 256M | `HuggingFaceTB/SmolVLM-256M-Instruct` | Apache-2.0 | q4 set about 179 | Yes | Answers questions about a picture; sometimes wrong |
| Caption | ViT-GPT2 | `Xenova/vit-gpt2-image-captioning` | Apache-2.0 | int8 87.45 + 158.60 | Yes | Old and generic |
| Caption | BLIP base | `ningpp/blip-image-captioning-base-ONNX` | BSD-3-Clause | 990 | Too big | |
| Caption | moondream2 | `Xenova/moondream2` | Apache-2.0 | q4 set about 1,200 | WebGPU demo | Too big |
| NSFW | Marqo NSFW 384 | `Marqo/nsfw-image-detection-384` | Apache-2.0 | 22.40 safetensors; no ONNX found | would need export (timm ViT tiny) | Maker reports 98.6 percent on its test set |
| NSFW | NSFWJS | `Sunxyw/nsfwjs-onnx` (third party) | MIT upstream (`infinitered/nsfwjs`) | int8 17.32 | likely | Five classes (drawing, hentai, neutral, porn, sexy); older |
| NSFW | ViT base detectors | `AdamCodd/vit-base-nsfw-detector` (has `onnx/`), `onnx-community/nsfw_image_detection-ONNX` (Falconsai) | Apache-2.0 | q4 57.93, int8 88.50 | Yes | Good, but four times bigger than Marqo |
| Depth | Depth Anything V2 small | `onnx-community/depth-anything-v2-small` | Apache-2.0 | fp32 99.06, fp16 49.64, int8 27.26 | Yes, transformers.js WebGPU demos | Fine relative depth; enough for a background blur |
| Depth | Depth Anything V3 small | `onnx-community/depth-anything-v3-small` | Apache-2.0 | 0.64 + 104.70 data (fp32 only) | not verified | Newer; base and large of both versions are bigger, and V2 base and large are CC BY-NC |
| Depth | Depth Pro | `onnx-community/DepthPro-ONNX` | Apple sample code licence | q4 746 | Too big | |

### Recommendation

| Size | Models | Total | Why |
|---|---|---|---|
| Small | YuNet (faces, 0.2 MB), D-FINE nano int8 (objects, 4.5 MB), MobileNetV4 small int8 (3.9 MB) | 8.6 MB | Finds faces to blur and common objects, all Apache or MIT |
| Medium | YuNet, D-FINE small Objects365 fp16 (21.3 MB), Depth Anything V2 small int8 (27.3 MB), Marqo NSFW once exported (about 22 MB) | about 71 MB | Adds depth for background blur, 365 object classes, and a safety check |
| Large | Florence-2 base q4 (about 215 MB), plus YuNet | about 215 MB | One model gives captions, object boxes and a second OCR. Or SigLIP 2 vision q4 (63 MB) with a precomputed tag table, plus the medium set, at about 140 MB |

## 6. Colour and light

Most of this is better done without a model: grey-world or white-patch white balance, histogram
stretching and curves are exact, instant and invent nothing. The models below are the exceptions.

| Job | Model | Repository | Licence | Size | Notes |
|---|---|---|---|---|---|
| White balance | Deep White Balance | `mahmoudnafifi/Deep_White_Balance` | **CC BY-NC-SA 4.0** | PyTorch only, would need export | Fixes and changes white balance on sRGB pictures; non-commercial and share-alike |
| Low light | Zero-DCE | `mlboydaisuke/zero-dce-litert` (TFLite 0.34) | **Non-commercial** ("for non-commercial use only", and CC BY-NC 4.0 for Zero-DCE++) | under 1 MB; needs ONNX export | Tiny curve estimator; brightens dark photos without inventing |
| Low light | Retinexformer | `CaiYuanhao/Retinexformer` | MIT (upstream code) | 6.48 PyTorch per checkpoint; needs export | Stronger than Zero-DCE on the LOL benchmarks; licence of the Hugging Face copy not stated |
| Colourise | DDColor | `piddnad/ddcolor_paper_tiny` (220.37 PyTorch), `piddnad/ddcolor_modelscope`, `piddnad/ddcolor_artistic` (911.91 each); ONNX `Diogo122333/ddcolor-512-fp16` (456.54, third party) | Apache-2.0 | tiny needs export, about 110 at fp16 (estimate) | Best open colouriser. **It invents colour** |
| Colourise | DeOldify | `xrds/deoldify` (int8 64.02, third party) | MIT upstream (`jantic/DeOldify`) | 64 | Older, browner. **Invents colour** |

### Recommendation

| Size | Model | Why |
|---|---|---|
| Small | No model. Classical white balance, auto levels and curves | Exact and free; nothing small and freely licensed does better |
| Medium | Retinexformer for low light, once exported (about 7 MB) | MIT, small, does not invent |
| Large | DDColor tiny, exported to fp16 (about 110 MB, estimate) | Only if colourising is wanted; it should be labelled as invented colour |

## Licences that are a problem

- **AGPL-3.0 (YOLOv8, YOLO11, YOLO26 by Ultralytics; YOLOv10 by THU).** Ultralytics treats its weights as
  AGPL and says any software that uses them must be released under AGPL. The site's code is MIT, and
  running the model in the visitor's browser is close to the network-use case AGPL was written for.
  D-FINE and RF-DETR are Apache-2.0 and as good or better, so there is no reason to take the risk.
- **AGPL tag on `onnx-community/ISNet-ONNX`.** The upstream DIS weights are Apache-2.0, and
  `imgly/isnet-general-onnx` says MIT. Use the upstream weights or export them, not that copy.
- **AGPL tag on `nunif/waifu2x`.** The upstream project is MIT. Use upstream or `deepghs/waifu2x_onnx`,
  and check the zip's own licence file before use.
- **GPL-3.0 (APISR, and `lxfater/inpaint-web`).** Using GPL weights inside MIT code is unclear. APISR is only
  for anime, so it can be left out. The Real-ESRGAN file in inpaint-web is BSD upstream; take it from
  upstream, not from that repository.
- **BRIA RMBG-1.4.** BRIA calls it a "source-available model for non-commercial use" under its own
  agreement. A free personal site looks like non-commercial use, but the agreement page it links to
  returned 404 on 13 November 2026, so the exact terms could not be read.
- **BRIA RMBG-2.0.** CC BY-NC 4.0, and gated behind a form that asks for name, email and company. A
  visitor's browser cannot fetch it. Unusable.
- **CC BY-NC (MAT, Depth Anything V2 base and large, Zero-DCE++) and CC BY-NC-SA (Deep White Balance).**
  These match the site's own CC BY-NC content, and a free site is non-commercial. But the code is MIT, so
  anyone who copies the site for a commercial use would lose these models. Share-alike adds a condition on
  anything made from the model.
- **S-Lab License 1.0 (CodeFormer, EdgeSAM).** Non-commercial redistribution only, with notice. Same
  situation as CC BY-NC.
- **Research only (Apple MobileCLIP and FastVLM, the Apple ML Research licence; insightface models such as
  SCRFD; Zero-DCE).** "Research" is narrower than "non-commercial"; a public editor is not research. Avoid.
- **Modified OpenRAIL-M (Surya).** Free for personal use and small companies, with use restrictions. Too big
  for a browser anyway.
- **LFM Open License 1.0 (LiquidAI).** Free below a revenue line; not needed, since its own card says it is
  weak at OCR.
- **SAM License (SAM 3).** Custom and gated. SAM 2.1 is Apache-2.0 and is the one to use.
- **No licence stated** on several third-party copies (`imgdesignart/realesrgan-x4-onnx`,
  `anyisalin/big-lama-onnx`, `anyisalin/migan-onnx`, `opencv/inpainting_lama`, `PulpCut/mobilesam-onnx`,
  `onnx-community/sam2.1-*`, `onnx-community/dfine_*`, `Liiesl/aot-inpainting-onnx`). Where the upstream
  is clearly licensed, the upstream licence carries over to a straight conversion, but the safest course
  is to export from upstream weights or use the copy that states its licence.
- **Training data.** ViTMatte's Composition-1k weights come from the Adobe matting dataset, whose terms are
  research-only. Whether that reaches the weights is unsettled.

## Not verified

- (Verified since: PP-OCRv6, every tier, runs on the site's 1.24.1 build on WebGPU and WASM; see
  "Verified on the site's build" under OCR.) What `ffocr` patched in v5 for WebGPU is still not known,
  and v6 needed no patch.
- Which languages PP-OCRv6's single recogniser covers. Its cards say both 50 and 48 languages and do not
  list them. Third-party Cyrillic fine-tunes of v6 suggest Cyrillic is not covered well.
- PP-OCRv6's accuracy figures are the maker's own in-house benchmark. No independent comparison was found.
- Whether ORT's WebGPU operator table on `main` matches 1.24.1.
- Speed in a browser for almost every model. No trustworthy published figures were found. Only the
  existence of working browser demos was checked (Florence-2, SmolVLM, granite-docling, moondream,
  SlimSAM, MODNet, RMBG-1.4, Depth Anything, MI-GAN and Real-ESRGAN in inpaint-web).
- Whether LaMa runs on ORT Web at all (it needs DFT), and what `opencv/inpainting_lama` (92.6 MB) changed
  from Carve's 208 MB file.
- Whether the stock `onnx-community/BiRefNet_lite-ONNX` fails on WebGPU. The claim comes from the author of
  `wonfy/BiRefNet_lite-ONNX-webgpu`, a single third party.
- BEN2's and InSPyReNet's ONNX files on WebGPU.
- The ONNX size of FBCNN, NAFNet width32, Restormer, Marqo NSFW and DDColor tiny once exported. The DDColor
  figure above is an estimate (half the PyTorch file at fp16).
- Whether docTR's ONNX files (OnnxTR) run on ORT Web.
- BRIA's RMBG-1.4 agreement text (the linked page returned 404).
- Speed of HAT and the Swin-based upscalers on WebGPU at useful sizes.
- Which ImageNet top-1 figures apply to the exact MobileNetV4 checkpoints (taken from timm's tables, not
  re-measured).

## Sources

Hugging Face model listings and cards (all at `https://huggingface.co/<id>`, sizes from
`https://huggingface.co/api/models/<id>?blobs=true` and `https://huggingface.co/api/models/<id>/tree/main`):

- PaddlePaddle/PP-OCRv6_tiny_det_onnx, PP-OCRv6_tiny_rec_onnx, PP-OCRv6_small_det_onnx,
  PP-OCRv6_small_rec_onnx, PP-OCRv6_medium_det_onnx, PP-OCRv6_medium_rec_onnx, PP-OCRv5_mobile_det_onnx,
  PP-OCRv5_mobile_rec_onnx, PP-OCRv5_server_det_onnx, PP-OCRv5_server_rec_onnx,
  PP-LCNet_x1_0_doc_ori_onnx, PP-LCNet_x1_0_textline_ori_onnx, PP-DocLayout-S, PP-DocLayout_plus-L_onnx,
  PP-DocLayoutV2_onnx, PaddleOCR-VL-1.6
- monkt/paddleocr-onnx, SWHL/RapidOCR, webnn/PP-OCRv5-ONNX, Bei0001/PP-DocLayoutV3-ONNX,
  docling-project/docling-layout-heron-onnx
- Felix92/onnxtr-db-mobilenet-v3-large, onnxtr-fast-tiny, onnxtr-fast-base, onnxtr-db-resnet50,
  onnxtr-crnn-mobilenet-v3-small, onnxtr-crnn-vgg16-bn, onnxtr-parseq, onnxtr-parseq-multilingual-v1,
  onnxtr-viptr-tiny, onnxtr-tablecenternet, onnxtr-lw-detr-s
- Xenova/trocr-small-printed, Xenova/trocr-small-handwritten, Xenova/trocr-base-handwritten,
  Xenova/trocr-base-printed, Xenova/table-transformer-detection,
  Xenova/table-transformer-structure-recognition-v1.1-all, qualcomm/EasyOCR
- datalab-to/surya-ocr-2, datalab-to/surya-ocr-2.5, vikp/surya_det3, stepfun-ai/GOT-OCR2_0,
  ningpp/GOT-OCR-2.0-ONNX
- onnx-community/Florence-2-base, onnx-community/Florence-2-base-ft, onnx-community/Florence-2-large-ft,
  HuggingFaceTB/SmolVLM-256M-Instruct, HuggingFaceTB/SmolVLM-500M-Instruct,
  onnx-community/granite-docling-258M-ONNX, Xenova/moondream2, onnx-community/PaddleOCR-VL-1.5-ONNX,
  onnx-community/LightOnOCR-2-1B-ONNX, LiquidAI/LFM2.5-VL-450M, LiquidAI/LFM2.5-VL-450M-ONNX,
  onnx-community/FastVLM-0.5B-ONNX, onnx-community/Qwen2-VL-2B-Instruct
- briaai/RMBG-1.4, briaai/RMBG-2.0, onnx-community/BiRefNet_lite-ONNX, onnx-community/BiRefNet-ONNX,
  onnx-community/BiRefNet_512x512-ONNX, onnx-community/BiRefNet-portrait-ONNX, ZhengPeng7/BiRefNet,
  ZhengPeng7/BiRefNet_lite, ZhengPeng7/BiRefNet-matting, ZhengPeng7/BiRefNet_HR-matting,
  wonfy/BiRefNet_lite-ONNX-webgpu, shozebDev/birefnet-lite-512-onnx
- onnx-community/ISNet-ONNX, imgly/isnet-general-onnx, BritishWerewolf/U-2-Netp, BritishWerewolf/U-2-Net,
  Xenova/modnet, onnx-community/mediapipe_selfie_segmentation, PramaLLC/BEN2, onnx-community/BEN2-ONNX,
  OS-Software/InSPyReNet-SwinB-Plus-Ultra-ONNX, onnx-community/ormbg-ONNX, schirrmacher/ormbg
- Xenova/slimsam-77-uniform, Xenova/slimsam-50-uniform, onnx-community/sam2.1-hiera-tiny-ONNX,
  onnx-community/sam2.1-hiera-small-ONNX, onnx-community/sam2.1-hiera-base-plus-ONNX,
  PulpCut/mobilesam-onnx, chongzhou/EdgeSAM, onnx-community/sam3-tracker-ONNX, facebook/sam3,
  Xenova/vitmatte-small-composition-1k, Xenova/vitmatte-small-distinctions-646,
  hustvl/vitmatte-small-composition-1k
- imgdesignart/realesrgan-x4-onnx, TheGuy444/Real-ESRGAN-ONNX, xrds/realesrgan-x4v3-fixed,
  lxfater/inpaint-web, Xenova/swin2SR-lightweight-x2-64, Xenova/swin2SR-classical-sr-x2-64,
  Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr, Xenova/swin2SR-compressed-sr-x4-48,
  Xenova/4x_APISR_GRL_GAN_generator-onnx, Xenova/2x_APISR_RRDB_GAN_generator-onnx,
  deepghs/waifu2x_onnx, nunif/waifu2x, darktable-org/upscale-realplksr-onnx, Heliosoph/scunet-onnx,
  Heliosoph/swinir-onnx, rocca/swin-ir-onnx, MahoCommerce/Real_HAT_GAN_sharper-ONNX, Acly/Omni-SR,
  opencv/deblurring_nafnet, qualcomm/NAFNet-DeNoise
- netrunner-exe/Face-Upscalers-onnx, Meeperomi/GFPGANv1.4-onnx, yuvraj108c/codeformer-onnx
- andraniksargsyan/migan, anyisalin/migan-onnx, Carve/LaMa-ONNX, anyisalin/big-lama-onnx,
  smile-forge/big-lama-onnx, opencv/inpainting_lama, Liiesl/aot-inpainting-onnx
- onnx-community/mobilenetv4_conv_small.e2400_r224_in1k, onnx-community/mobilenetv4_conv_medium.e500_r256_in1k,
  onnx-community/siglip2-base-patch16-224-ONNX, onnx-community/clip-vit-base-patch32-ONNX,
  Xenova/mobileclip_s0, Xenova/mobileclip_s2, apple/MobileCLIP2-S0,
  xinyu1205/recognize-anything-plus-model, SmilingWolf/wd-swinv2-tagger-v3
- onnx-community/dfine_n_coco-ONNX, onnx-community/dfine_s_coco-ONNX, onnx-community/dfine_s_obj365-ONNX,
  ustc-community/dfine_n_coco, onnx-community/rfdetr_nano-ONNX, onnx-community/rfdetr_small-ONNX,
  onnx-community/rfdetr_medium-ONNX, onnx-community/rtdetr_v2_r18vd-ONNX, onnx-community/yolov10n,
  onnx-community/yolo26n-ONNX, onnx-community/owlv2-base-patch16-ensemble-ONNX,
  onnx-community/grounding-dino-tiny-ONNX
- opencv/face_detection_yunet, garavv/blazeface-onnx, Marqo/nsfw-image-detection-384,
  Falconsai/nsfw_image_detection, AdamCodd/vit-base-nsfw-detector,
  onnx-community/nsfw_image_detection-ONNX, Sunxyw/nsfwjs-onnx
- onnx-community/depth-anything-v2-small, onnx-community/depth-anything-v2-base,
  onnx-community/depth-anything-v3-small, onnx-community/DepthPro-ONNX, Xenova/vit-gpt2-image-captioning,
  ningpp/blip-image-captioning-base-ONNX
- piddnad/ddcolor_paper_tiny, piddnad/ddcolor_modelscope, piddnad/ddcolor_artistic,
  Diogo122333/ddcolor-512-fp16, xrds/deoldify, mlboydaisuke/zero-dce-litert, CaiYuanhao/Retinexformer
- Spaces (checked to exist and which model they load): https://huggingface.co/spaces/Xenova/florence2-webgpu,
  https://huggingface.co/spaces/HuggingFaceTB/SmolVLM-256M-Instruct-WebGPU,
  https://huggingface.co/spaces/ibm-granite/granite-docling-258M-WebGPU,
  https://huggingface.co/spaces/Xenova/experimental-moondream-webgpu,
  https://huggingface.co/spaces/Xenova/segment-anything-webgpu,
  https://huggingface.co/spaces/webml-community/remove-background-webgpu,
  https://huggingface.co/spaces/Xenova/remove-background-webgpu,
  https://huggingface.co/spaces/Xenova/webgpu-realtime-depth-estimation,
  https://huggingface.co/spaces/LiquidAI/LFM2.5-VL-450M-WebGPU

Upstream projects and licence files (licence read through the GitHub API):

- https://github.com/PaddlePaddle/PaddleOCR, https://github.com/RapidAI/RapidOCR,
  https://github.com/mindee/doctr, https://github.com/felixdittrich92/OnnxTR,
  https://github.com/JaidedAI/EasyOCR, https://github.com/naptha/tesseract.js,
  https://github.com/tesseract-ocr/tessdata_fast, https://github.com/tesseract-ocr/tessdata_best,
  https://github.com/datalab-to/surya, https://github.com/microsoft/unilm, https://github.com/vikhyat/moondream
- https://github.com/xuebinqin/DIS, https://github.com/xuebinqin/U-2-Net, https://github.com/ZHKKKe/MODNet,
  https://github.com/plemeri/InSPyReNet, https://github.com/ZhengPeng7/BiRefNet,
  https://github.com/ChaoningZhang/MobileSAM, https://github.com/chongzhou96/EdgeSAM,
  https://github.com/facebookresearch/sam2, https://github.com/czg1225/SlimSAM,
  https://github.com/hustvl/ViTMatte
- https://github.com/xinntao/Real-ESRGAN (and its releases), https://github.com/JingyunLiang/SwinIR,
  https://github.com/mv-lab/swin2sr, https://github.com/XPixelGroup/HAT, https://github.com/zhengchen1999/DAT,
  https://github.com/Kiteretsu77/APISR, https://github.com/hongyuanyu/SPAN, https://github.com/bilibili/ailab,
  https://github.com/nagadomi/nunif, https://github.com/megvii-research/NAFNet, https://github.com/cszn/SCUNet,
  https://github.com/swz30/Restormer, https://github.com/jiaxi-jiang/FBCNN, https://github.com/TencentARC/GFPGAN,
  https://github.com/sczhou/CodeFormer, https://github.com/yangxy/GPEN,
  https://github.com/wzhouxiff/RestoreFormerPlusPlus
- https://github.com/advimman/lama, https://github.com/Picsart-AI-Research/MI-GAN (README and
  LICENSE-WEIGHTS), https://github.com/fenglinglwb/MAT, https://github.com/DQiaole/ZITS_inpainting,
  https://github.com/lxfater/inpaint-web (src/adapters/cache.ts, src/adapters/inpainting.ts)
- https://github.com/Peterande/D-FINE, https://github.com/roboflow/rf-detr, https://github.com/lyuwenyu/RT-DETR,
  https://github.com/THU-MIG/yolov10, https://github.com/ultralytics/ultralytics,
  https://github.com/deepinsight/insightface, https://github.com/DepthAnything/Depth-Anything-V2,
  https://github.com/ByteDance-Seed/Depth-Anything-3, https://github.com/xinyu1205/recognize-anything,
  https://github.com/apple/ml-mobileclip, https://github.com/google-research/big_vision,
  https://github.com/infinitered/nsfwjs, https://github.com/openai/CLIP
- https://github.com/piddnad/DDColor, https://github.com/jantic/DeOldify,
  https://github.com/mahmoudnafifi/Deep_White_Balance, https://github.com/Li-Chongyi/Zero-DCE,
  https://github.com/caiyuanhao1998/Retinexformer
- https://github.com/opencv/opencv_zoo (per-model LICENSE files for YuNet, LaMa, NAFNet)

Runtime and browser OCR:

- https://github.com/microsoft/onnxruntime/blob/main/js/web/docs/webgpu-operators.md
- https://www.paddleocr.ai/latest/en/version3.x/inference_deployment/cross_platform/browser.html
- https://cdn.jsdelivr.net/npm/ppu-paddle-ocr@6.0.0/README.md
- https://cdn.jsdelivr.net/npm/ffocr@0.1.13/README.md
- https://arxiv.org/pdf/2606.13108 (PP-OCRv6 technical report)
- https://data.jsdelivr.com/v1/packages/npm/tesseract.js-core@7.0.0 (WASM sizes)
- https://bria.ai/bria-huggingface-model-license-agreement/ (returned 404)
- `src/quire/md/dictation/parakeet/RUNTIME.md` in this repository
