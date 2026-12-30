# What finds the depth

Everything here runs on the visitor's own device. No photo is sent anywhere, and there is no key, account or fee.

| File | What it is | Licence |
| --- | --- | --- |
| `depth.onnx` | Depth Anything V2, Small, by Lihe Yang and others (github.com/DepthAnything/Depth-Anything-V2). Made smaller with 8-bit weights. Only the Small model has this licence. | Apache 2.0 |
| `subject.onnx` | U²-Net-p by Xuebin Qin and others (github.com/xuebinqin/U-2-Net), stored in half precision | Apache 2.0 |
| `ort.wasm.min.js`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm` | ONNX Runtime Web 1.31.1, by Microsoft (github.com/microsoft/onnxruntime) | MIT |

Apache 2.0: https://www.apache.org/licenses/LICENSE-2.0 · MIT: https://opensource.org/license/mit

`../samples/` holds the depth of the sample photographs, worked out once with the same models, so the samples open quickly. The photographs are credited in `../../samples/CREDITS.md`.
