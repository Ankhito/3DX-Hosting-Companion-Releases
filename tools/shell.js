document.body.insertAdjacentHTML('afterbegin', `
<main>
<header class="app-header">
<a id="brand-home" class="brand" href="index.html"><span class="brand-mark" aria-hidden="true">☥</span> Ankh DX Tools</a>
<nav class="actions mode-switch" aria-label="Tools">
  <a id="home-mode" href="index.html" aria-current="page">Home</a>
  <a id="profile-mode" href="profile.html">Profile</a>
  <a id="gift-mode" href="gift.html">Gift</a>
  <a id="gallery-mode" href="gallery.html">Gallery</a>
  <a href="outfit.html">Outfit</a>
</nav>
</header>
<section id="home" aria-labelledby="home-heading">
  <div class="home-hero">
    <div>
      <h1 id="home-heading">Make 3DX<br><em>feel like you.</em></h1>
      <p>Design your profile, write a gift worth keeping, and frame your favourite gallery photos.</p>
      <div class="actions hero-actions">
        <a class="primary" href="profile.html">Open profile editor <span aria-hidden="true">↗</span></a>
        <a href="gift.html">Create a gift</a>
      </div>
    </div>
    <div class="hero-stage">
      <div class="hero-preview">
        <div class="hero-preview-top">
          <strong>Live preview</strong>
          <div class="hero-tabs" role="group" aria-label="Example previews">
            <button type="button" data-example="profile" aria-pressed="true">Profile</button>
            <button type="button" data-example="gift" aria-pressed="false">Gift</button>
            <button type="button" data-example="gallery" aria-pressed="false">Gallery</button>
          </div>
        </div>
        <div id="example-profile" class="hero-example example-profile">
          <div class="sample-avatar" aria-hidden="true">☥</div>
          <div><h2>After Hours</h2><p>Music, moonlight &amp; good company.</p><div class="sample-divider" aria-hidden="true"></div><em>Come say hi.</em></div>
        </div>
        <div id="example-gift" class="hero-example example-gift" hidden>
          <img src="gift-preview.svg" width="65" height="72" alt="Wrapped gift">
          <div><h2>A little something for you.</h2><p>Thanks for making my night.</p></div>
        </div>
        <div id="example-gallery" class="hero-example example-gallery" hidden>
          <div class="sample-frame" aria-hidden="true"><div>✦</div></div>
          <div><h2>Circle frame</h2><p>Square crop · PNG export</p></div>
        </div>
      </div>
    </div>
  </div>
  <div class="home-tools" role="group" aria-label="Choose a tool">
    <a class="home-tool" href="profile.html"><strong>Profile editor</strong><span class="tool-arrow" aria-hidden="true">↗</span><span>Build a bio with colour, gradients, and reusable templates.</span></a>
    <a class="home-tool" href="gift.html"><strong>Gift editor</strong><span class="tool-arrow" aria-hidden="true">↗</span><span>Preview a centered message and check its byte count.</span></a>
    <a class="home-tool" href="gallery.html"><strong>Gallery photo editor</strong><span class="tool-arrow" aria-hidden="true">↗</span><span>Crop, frame, and export a PNG.</span></a>
    <a class="home-tool" href="outfit.html"><strong>Outfit Lab</strong><span class="tool-arrow" aria-hidden="true">↗</span><span>Browse Match3D clothing and plan an outfit by slot and colour.</span></a>
    <a class="home-tool" href="https://3dxhost.site/"><strong>SNL Host Companion</strong><span class="tool-arrow" aria-hidden="true">↗</span><span>Windows toolkit for hosting in 3DXChat.</span></a>
  </div>
</section>
<div id="text-workspace" class="workspace" data-mobile-view="edit" hidden>
<div class="mobile-view" role="group" aria-label="Mobile editor view">
  <button type="button" data-mobile-view="edit" aria-pressed="true">Edit</button>
  <button type="button" data-mobile-view="preview" aria-pressed="false">Preview</button>
  <p id="mobile-editor-status" role="status"></p>
</div>
<section class="panel editor-panel" aria-labelledby="editor-heading">
<div class="panel-header"><h2 id="editor-heading">Bio editor</h2><button id="add" type="button">+ Add text block</button></div>
<div class="actions composer-bar">
  <button id="mode" type="button">Edit markup</button>
  <button id="use-blocks" type="button">Use text blocks</button>
  <button id="undo" type="button">Undo</button>
  <button id="redo" type="button">Redo</button>

<button class="workspace-jump" type="button" data-jump="tools-heading">Tools ↓</button></div>
<details id="center-tools" class="gradient-tools centering-tools">
  <summary>Center text with spaces</summary>
  <p>Center against the browser preview, or use a line you’ve positioned in-game as the reference. The preview compensates for the offset while keeping the copied spaces.</p>
  <div class="actions">
    <button id="center-tested-preset" type="button">Load tested preset (59 a’s, +23)</button>
    <button id="center-lines" type="button">Center lines</button>
    <button id="center-all" type="button">Center all</button>
    <button id="center-reference" type="button">Use current line as reference</button>
    <button id="center-reset" type="button" disabled>Reset reference</button>
    <label>Offset <input id="center-offset" type="number" min="-40" max="40" step="1" value="0" aria-label="Center offset in spaces"> spaces</label>
    <label><input id="preview-unwrapped" type="checkbox"> Show full lines in preview</label>
  </div>
  <p id="center-reference-status" aria-live="polite"></p>
  <details class="gradient-tools">
    <summary>Calibrate with an in-game wrap test</summary>
    <p>Paste a long line into the game at the default size. Enter the first full line from the rendered profile.</p>
    <div class="actions">
      <button id="copy-wrap-test" type="button">Copy test line</button>
      <input id="wrap-test-sample" readonly hidden aria-label="Wrap test text">
      <input id="wrap-test-result" type="text" placeholder="First line as shown in-game" aria-label="First line of wrap test">
      <button id="apply-wrap-test" type="button">Use wrap result</button>
      <button id="use-59-a" type="button">Use tested 59 a’s</button>
    </div>
  </details>
</details>
<div id="quick-drafts" class="actions" role="group" aria-label="Quick draft slots" hidden></div>


<div id="raw-tools" hidden>
  <p>Select text to format it, or type &lt; to see supported tags. Enter accepts the first suggestion.</p>

  <div class="actions">
    <button type="button" data-tag="b">Bold</button>
    <button type="button" data-tag="i">Italic</button>
    <button type="button" data-tag="size">Size</button>
    <input id="raw-size" type="number" min="10" max="100" value="24" aria-label="Size">
    <button type="button" data-tag="color">Color</button>
    <input id="raw-color" type="color" value="#a77bff" aria-label="Color">
  </div>
  <details class="gradient-tools">
    <summary>Gradients</summary>
    <div class="actions">
    <button type="button" data-tag="gradient">Gradient</button>
    <input id="end-color" type="color" value="#58d9d4" aria-label="Gradient end color">
    <label>Gradient by
      <select id="gradient-unit">
        <option value="letter">Letter</option>
        <option value="word">Word</option>
        <option value="line">Line</option>
      </select>
    </label>
    <label>Gradient colors
      <select id="gradient-mode">
        <option value="two">Two colors</option>
        <option value="rainbow">Rainbow</option>
        <option value="custom">Custom stops</option>
      </select>
    </label>
  </div>
  <div id="gradient-custom" class="actions" style="margin-top: 8px" hidden>
    <div id="gradient-stops" class="actions"></div>
    <button id="add-gradient-stop" type="button">Add color stop</button>
  </div>
  </details>
  <textarea id="raw" rows="9" aria-label="Bio markup" placeholder="Write your bio…" style="margin-top: 12px"></textarea>
  <div id="tag-suggestions" class="actions" role="group" aria-label="Tag suggestions" hidden></div>
</div>
<div id="block-tools">
<p>Each block starts on a new line. Add another block when you want a different style on the next line.</p>

<div id="blocks"></div>
</div>






</section>
<section class="panel preview-panel" aria-labelledby="preview-heading">
<div class="panel-header"><h2 id="preview-heading" tabindex="-1">Live preview</h2><button id="copy" class="primary" type="button">Copy bio</button></div>
<div class="preview-viewport">
  <div id="preview-card">
    <img id="gift-art" class="gift-art" src="gift-preview.svg" width="210" height="232" alt="Plum gift box with a pink ribbon" hidden>
    <header id="profile-card-header" hidden>
      <div class="profile-titlebar"><strong id="profile-card-name">Profile bio</strong></div>
    </header>
    <div class="profile-bio">
      <h3 id="profile-about-heading" hidden>About me</h3>
      <div id="preview" class="preview"></div>
    </div>
  </div>
</div>
<p id="count"></p>
<p id="length-warning" role="status" hidden></p>
<details id="export"><summary>Export text</summary><textarea id="markup" rows="5" readonly aria-label="Export text"></textarea></details>
<p id="status" role="status"></p>
</section>
<section id="editor-tools" class="panel tool-panel" aria-labelledby="tools-heading">
  <h2 id="tools-heading" tabindex="-1">Editor tools</h2>
  <div class="tool-tabs actions" role="group" aria-label="Tool groups">
    <button type="button" data-tool-group="design" aria-pressed="true" aria-controls="tools-design">Design</button>
    <button type="button" data-tool-group="drafts" aria-pressed="false" aria-controls="tools-drafts">Drafts &amp; templates</button>
    <button type="button" data-tool-group="find" aria-pressed="false" aria-controls="tools-find">Find &amp; replace</button>
    <button type="button" data-tool-group="share" aria-pressed="false" aria-controls="tools-share">Files &amp; sharing</button>
  </div>
  <div id="tools-design"><details class="toolbox">
  <summary>Symbols and text art</summary>
  <input id="symbol-search" type="search" placeholder="Search inserts" aria-label="Search inserts">
  <select id="symbol-category" aria-label="Insert category">
    <option value="">All categories</option><option>Symbols</option><option>Arrows</option>
    <option>Lines</option><option>Headings</option><option>Text art</option>
  </select>
  <button id="pin-mode" type="button" aria-pressed="false">Pin favourites</button>
  <div id="favourites" class="actions" role="group" aria-label="Pinned favourites" hidden></div>
  <div id="symbols" class="actions"></div>
</details>
<details class="toolbox">
  <summary>Unicode styles</summary>
  <textarea id="unicode-input" rows="2" placeholder="Type or paste text to try different styles…" aria-label="Text to style"></textarea>
  <div id="unicode-styles" class="unicode-results"></div>
  <p id="unicode-status" role="status"></p>
</details>
<details class="toolbox">
  <summary>Frames and palettes</summary>
  <div class="actions">
    <input id="frame-title" aria-label="Frame title" placeholder="Frame title">
    <label>Width <input id="frame-width" type="number" min="4" max="40" value="16"></label>
    <button id="insert-frame" type="button">Add frame</button>
  </div>
  <div id="palettes" class="actions" aria-label="Color palettes"></div>
  <div class="actions">
    <input id="palette-color" type="color" value="#a77bff" aria-label="Favourite color">
    <button id="save-color" type="button">Save colour</button>
    <button id="remove-color" type="button">Remove colour</button>
  </div>
  <div id="saved-colors" class="actions" aria-label="Saved colours"></div>
</details></div>
  <div id="tools-drafts" hidden>
    <details id="preset-tools" class="toolbox" open>
      <summary>Ready-made templates</summary>
      <label>Category <select id="preset-category"></select></label>
      <div id="preset-grid" class="preset-grid"></div>
      <section id="preset-customizer" class="preset-customizer" aria-labelledby="preset-custom-title" hidden>
        <h3 id="preset-custom-title"></h3>
        <div id="preset-custom-fields" class="preset-custom-fields"></div>
        <div id="preset-custom-preview" class="preset-art"></div>
        <p id="preset-custom-length"></p>
        <div class="actions">
          <button id="preset-custom-add" type="button" class="primary">Add custom template</button>
          <button id="preset-custom-close" type="button">Close</button>
        </div>
      </section>
    </details>
    <div class="toolbox draft-tools">

<div class="actions">
  <input id="draft-name" aria-label="Draft name" placeholder="Draft name" maxlength="80">
  <button id="save-draft" type="button">Save named draft</button>
  <select id="draft-list" aria-label="Saved drafts"></select>
  <button id="load-draft" type="button">Open draft</button>
  <button id="open-draft" type="button">Add saved draft</button>
  <button id="pin-draft" type="button">Pin draft</button>
</div>
</div>
    <details class="toolbox template-tools">
  <summary>Template library</summary>
  <div class="actions">
    <input id="template-name" placeholder="Template name" aria-label="Template name" maxlength="80">
    <input id="template-tags" placeholder="Tags, comma separated" aria-label="Template tags" maxlength="250">
    <button id="template-save" type="button">Save current as template</button>
    <button id="template-cancel" type="button" hidden>Cancel edit</button>
  </div>
  <div class="actions">
    <input id="template-search" type="search" placeholder="Search templates" aria-label="Search templates">
    <select id="template-tag-filter" aria-label="Filter by template tag"></select>
    <button id="template-import" type="button">Import library</button>
    <input id="template-file" type="file" accept=".json,application/json" hidden>
    <button id="template-export" type="button">Export library</button>
  </div>
  <div id="template-list" class="template-list"></div>
  <p id="template-status" role="status"></p>
</details>
  </div>
  <div id="tools-find" hidden><div class="tool-body">
  
  <div class="actions">
    <input id="find-text" type="search" aria-label="Find text" placeholder="Find text">
    <input id="replace-text" aria-label="Replacement text" placeholder="Replace with">
    <button id="find-next" type="button">Find next</button>
    <button id="replace-next" type="button">Replace next</button>
    <button id="replace-all" type="button">Replace all</button>
  </div>
</div></div>
  <div id="tools-share" hidden>
    <div class="actions tool-body">  <button id="import" type="button">Import text</button>
  <input id="file" type="file" accept=".txt,text/plain" hidden>
  <button id="download" type="button">Export text</button></div>
    <details id="share-tools" class="toolbox share-tools">
  <summary>Share links</summary>
  <p id="share-help">Links contain the current text. Anyone with the link can read it.</p>
  <div class="actions">
    <button id="share-current" type="button">Copy share link</button>
    <input id="share-output" aria-label="Generated share link" readonly hidden>
  </div>
  <div class="actions">
    <input id="share-input" type="text" aria-label="Share link to open" placeholder="Paste a share link">
    <button id="open-share" type="button">Open link</button>
  </div>
</details>
    <details id="gift-batch" class="toolbox" hidden>
  <summary>Personalized gifts</summary>
  <p>Use %username% in your message and enter one recipient per line.</p>
  <button id="insert-recipient" type="button">Insert %username%</button>
  <textarea id="recipients" rows="3" aria-label="Gift recipients" placeholder="One recipient per line"></textarea>
  <div id="gift-results"></div>
</details>
  </div>
</section>
</div>
<section id="gallery-tools" class="panel gallery-tools" aria-labelledby="gallery-heading" hidden>
  <h2 id="gallery-heading">Gallery photo editor</h2>
  <div id="gallery-drop" class="gallery-drop">
    <div><strong id="gallery-drop-title">Drop a photo here</strong><br><small id="gallery-file-name">PNG, JPEG, or WebP</small></div>
    <button id="gallery-choose" type="button">Choose photo</button>
    <input id="gallery-file" type="file" accept="image/*" aria-label="Gallery photo" hidden>
  </div>
  <div id="gallery-controls" hidden>
    <div class="gallery-sidebar">
    <fieldset id="gallery-looks">
      <legend>Frame &amp; effect presets</legend>
      <div id="gallery-built-in-looks" class="gallery-look-buttons" aria-label="Ready-made presets"></div>
      <div class="actions gallery-look-saved">
        <input id="gallery-look-name" type="text" maxlength="60" placeholder="Name your preset" aria-label="Gallery preset name">
        <button id="gallery-save-look" type="button">Save preset</button>
      </div>
      <div class="actions">
        <select id="gallery-saved-looks" aria-label="Saved gallery presets"></select>
        <button id="gallery-apply-look" type="button">Apply</button>
        <button id="gallery-delete-look" type="button">Delete</button>
      </div>
      <div class="actions">
        <button id="gallery-import-looks" type="button">Import presets</button>
        <input id="gallery-look-file" type="file" accept=".json,application/json" hidden>
        <button id="gallery-export-looks" type="button">Export presets</button>
      </div>
      <p id="gallery-look-status" role="status"></p>
    </fieldset>
    <fieldset class="actions">
      <legend>Crop and position</legend>
      <label>Crop <select id="gallery-ratio">
        <option value="1">Square (1:1)</option>
        <option value="0.8">Portrait (4:5)</option>
        <option value="1.25">Landscape (5:4)</option>
        <option value="1.7777777777777777">Wide (16:9)</option>
        <option value="original">Original ratio</option>
      </select></label>
      <label>Horizontal % <input id="gallery-x" type="number" min="0" max="100" step="1" value="50"></label>
      <label>Vertical % <input id="gallery-y" type="number" min="0" max="100" step="1" value="50"></label>
    </fieldset>
    <fieldset class="actions">
      <legend>Frame</legend>
      <label>Frame <select id="gallery-frame">
        <option value="none">None</option><option value="solid">Solid</option>
        <option value="double">Double line</option><option value="corners">Corner accents</option>
        <option value="circle">Circle</option><option value="gradient">Gradient</option>
        <option value="dashed">Dashed</option><option value="film">Film strip</option>
      </select></label>
      <label>Colour <input id="gallery-color" type="color" value="#d8b67a"></label>
      <label id="gallery-accent-label" hidden>End colour <input id="gallery-accent" type="color" value="#a77bff"></label>
      <label>Width % <input id="gallery-width" type="number" min="1" max="16" value="4"></label>
    </fieldset>
    <div id="gallery-palette" class="actions" role="group" aria-label="Frame color swatches" hidden>
      <div id="gallery-swatches" class="actions"></div>
      <button id="gallery-eyedropper" type="button" aria-pressed="false">Eyedropper</button>
      <button id="gallery-save-swatch" type="button">Save swatch</button>
      <button id="gallery-remove-swatch" type="button">Remove saved swatch</button>
    </div>
    <fieldset class="actions">
      <legend>Effects</legend>
      <label>Tone <select id="gallery-tone">
        <option value="none">Original</option><option value="mono">Black &amp; white</option>
        <option value="warm">Warm film</option><option value="cool">Cool tint</option>
        <option value="vivid">Vivid</option>
      </select></label>
      <label><input id="gallery-vignette" type="checkbox"> Vignette</label>
      <label><input id="gallery-glow" type="checkbox"> Edge glow</label>
      <label><input id="gallery-keyline" type="checkbox"> Inner line</label>
    </fieldset>
    </div>
    <div class="gallery-stage">
      <div class="gallery-canvas-wrap"><canvas id="gallery-canvas" tabindex="0" aria-label="Photo crop. Drag or use arrow keys to reposition. Use plus or minus to zoom."></canvas></div>
      <small class="gallery-stage-help">Drag to reposition. Scroll over the focused photo to zoom.</small>
      <div class="actions">
        <button id="gallery-zoom-out" type="button" aria-label="Zoom out">−</button>
        <label class="gallery-nowrap"><input id="gallery-zoom" type="number" min="100" max="400" step="1" value="100" aria-label="Zoom percent">%</label>
        <button id="gallery-zoom-in" type="button" aria-label="Zoom in">+</button>
        <button id="gallery-reset-crop" type="button">Reset crop</button>
        <button id="gallery-export" class="primary" type="button">Download PNG</button>
      </div>
    </div>
  </div>
  <p id="gallery-status" role="status"></p>
</section>
</main>
`);
