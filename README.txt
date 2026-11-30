# Swap Color

A Figma plugin for switching bound color variables between groups within a selected variable collection across your current selection[cite: 1, 2, 3].

It reads local color variables structured with slash-separated group names (such as `GroupName/ColorName`), replaces matching variable bindings in fills, strokes, gradient stops, effects, and styled text ranges, and appends or updates the `-{ToGroup}` suffix on selected containers (`Frame`, `Component`, or `Instance`) where actual changes occurred[cite: 1, 3].

---

## 1. How to Load into Figma

Local plugins in Figma require the **Figma Desktop App**[cite: 2].

1. Download or clone this repository so that `manifest.json`, `code.js`, and `ui.html` are in the same folder[cite: 1, 2, 3].
2. Open the **Figma Desktop App** and open a design file.
3. In the top menu, go to **Plugins** → **Development** → **Import plugin from manifest...**
4. Select the **`manifest.json`** file from the plugin folder[cite: 2].
5. **Swap Color** will appear under **Plugins** → **Development**[cite: 2, 3].

---

## 2. How to Use

### Variable Naming Requirement
* Color variables in your local collection must use a `/` separator to define a group and a color name (for example, `Light/Surface` and `Dark/Surface`)[cite: 1].
* Matching is based on identical color names after the first `/` within the selected collection (`From group` → `To group`)[cite: 1].

### Step-by-Step Workflow
1. Select one or more frames, components, instances, or other layers on the canvas[cite: 1, 3].
2. Launch **Swap Color** from **Plugins** → **Development** → **Swap Color**[cite: 2, 3].
3. Choose a local variable **Collection** (click **Refresh collections** if you recently added or edited variables)[cite: 1, 3].
4. Choose the source palette in **From group** and the target palette in **To group** — the 2×2 swatch previews show up to four resolved colors from each group (including variable aliases and default mode values)[cite: 1, 3].
5. Click **Swap colors**[cite: 3].

### What Happens After Running
* **Variable replacement:** Updates bound color variables in solid fills, strokes, gradient stops, effects, and text segments where a variable with the same color name exists in `To group`[cite: 1]. If a source color has no counterpart in `To group`, it is skipped and reported under missing matching variables[cite: 1, 3].
* **Container renaming:** Any selected `FRAME`, `COMPONENT`, or `INSTANCE` that contains at least one replaced color has its trailing `-{FromGroup}` replaced with `-{ToGroup}`, or `-{ToGroup}` appended to its name[cite: 1, 3].
* **Summary report:** The plugin displays counts of updated fills/strokes/gradients, effects, text ranges, changed elements, any errors, and renamed containers[cite: 1, 3].

---

## 3. License

MIT License

Copyright (c) Artem Pashinsky[cite: 3]

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.