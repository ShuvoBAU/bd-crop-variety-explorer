(function () {
  "use strict";

  var D = window.VARIETY_DATA;
  var $ = function (id) { return document.getElementById(id); };
  var cropSel = $("crop"), cgStep = $("cg-step"), filterIn = $("filter"),
      varSel = $("variety"), detail = $("detail");
  var cgRadios = Array.prototype.slice.call(document.querySelectorAll('input[name="cg"]'));

  var byId = {};
  D.varieties.forEach(function (v) { byId[v.id] = v; });
  var cropInfo = {};
  D.crops.forEach(function (c) { cropInfo[c.name] = c; });

  var state = { crop: "", cg: "", id: "" };

  // ---------- small DOM helper ----------
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "class") n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (k) {
      if (k == null) return;
      n.appendChild(typeof k === "string" ? document.createTextNode(k) : k);
    });
    return n;
  }

  // Text with any web addresses turned into links (built with DOM nodes, never innerHTML)
  var URL_RE = /(https?:\/\/[^\s<>()"]+[^\s<>()".,;:])/g;
  function rich(text) {
    var frag = document.createDocumentFragment();
    var last = 0, m;
    URL_RE.lastIndex = 0;
    while ((m = URL_RE.exec(text)) !== null) {
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      frag.appendChild(el("a", { href: m[0], target: "_blank", rel: "noopener noreferrer", text: m[0] }));
      last = m.index + m[0].length;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    return frag;
  }

  function isCrop(section) { return section === "Crops"; }

  // ---------- step 1: crops ----------
  function fillCrops() {
    cropSel.textContent = "";
    cropSel.appendChild(el("option", { value: "", text: "Choose a crop" }));
    var groups = {};
    D.crops.forEach(function (c) {
      if (!groups[c.section]) {
        groups[c.section] = el("optgroup", { label: c.section });
        cropSel.appendChild(groups[c.section]);
      }
      groups[c.section].appendChild(el("option", {
        value: c.name, text: c.name + " (" + (c.cgiar + c.non_cgiar) + ")"
      }));
    });
  }

  // ---------- step 2: CGIAR / non-CGIAR ----------
  function syncCg() {
    var c = cropInfo[state.crop];
    cgStep.disabled = !c;
    cgRadios.forEach(function (r) {
      var n = c ? (r.value === "cgiar" ? c.cgiar : c.non_cgiar) : 0;
      r.disabled = !c || n === 0;
      r.checked = state.cg === r.value;
      document.querySelector('[data-count="' + r.value + '"]').textContent = c ? "(" + n + ")" : "";
    });
  }

  // ---------- step 3: varieties ----------
  function currentList() {
    if (!state.crop || !state.cg) return [];
    var wantCg = state.cg === "cgiar";
    return D.varieties.filter(function (v) { return v.crop === state.crop && v.cgiar === wantCg; });
  }

  function fillVarieties() {
    var ready = !!(state.crop && state.cg);
    var c = cropInfo[state.crop];
    $("variety-word").textContent = c && !isCrop(c.section) && c.section !== "Fish" ? "Innovation" : "Variety";
    filterIn.disabled = !ready;
    varSel.disabled = !ready;
    varSel.textContent = "";

    var all = currentList();
    var q = filterIn.value.trim().toLowerCase();
    var list = q ? all.filter(function (v) {
      return (v.name + " " + v.local_name).toLowerCase().indexOf(q) !== -1;
    }) : all;

    var word = $("variety-word").textContent.toLowerCase();
    var ph = !ready ? "Choose steps 1 and 2 first"
      : q ? (list.length ? "Choose from " + list.length + " match" + (list.length === 1 ? "" : "es") : "No names match “" + filterIn.value.trim() + "”")
      : "Choose " + (/^[aeiou]/.test(word) ? "an " : "a ") + word + " (" + list.length + ")";
    varSel.appendChild(el("option", { value: "", text: ph }));

    // Names that appear twice get a small marker so they can be told apart
    var seen = {};
    all.forEach(function (v) { seen[v.name] = (seen[v.name] || 0) + 1; });
    var dupNo = {};
    function label(v) {
      var t = v.name;
      var squash = function (s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "").replace(/0+(\d)/g, "$1"); };
      if (v.local_name && squash(v.local_name) !== squash(v.name)) t += " — " + v.local_name;
      if (seen[v.name] > 1) { dupNo[v.name] = (dupNo[v.name] || 0) + 1; t += " [entry " + dupNo[v.name] + "]"; }
      return t.length > 140 ? t.slice(0, 137) + "…" : t;
    }

    var hasSubs = list.some(function (v) { return v.sub; });
    var groups = {};
    list.forEach(function (v) {
      var parent = varSel;
      if (hasSubs) {
        var g = v.sub || state.crop;
        if (!groups[g]) { groups[g] = el("optgroup", { label: g }); varSel.appendChild(groups[g]); }
        parent = groups[g];
      }
      parent.appendChild(el("option", { value: v.id, text: label(v) }));
    });
    varSel.value = list.some(function (v) { return v.id === state.id; }) ? state.id : "";
  }

  // ---------- detail ----------
  function fact(label, value) {
    return el("div", null, [el("dt", { text: label }), el("dd", null, [rich(value || "")])]);
  }

  function renderDetail() {
    detail.textContent = "";
    var v = byId[state.id];
    if (!v) {
      var total = D.varieties.length, nCrops = D.crops.filter(function (c) { return isCrop(c.section); }).length;
      detail.appendChild(el("div", { class: "empty" }, [
        el("p", null, [el("strong", { text: total + " entries" }), " across " + nCrops + " crops, fish and other innovations."]),
        el("p", { text: "Make your choice above to see the details of one variety." })
      ]));
      return;
    }

    var tags = el("div", { class: "tags" }, [
      el("span", { class: "tag", text: v.crop }),
      v.sub && v.sub !== v.crop ? el("span", { class: "tag", text: v.sub }) : null,
      el("span", { class: "tag " + (v.cgiar ? "cg" : "non"), text: v.cgiar ? "CGIAR" : "Non-CGIAR" })
    ]);

    var facts = el("dl", { class: "facts" }, [
      fact("Local/official name of the variety", v.local_name),
      fact("Year of release", v.year),
      fact("Type (OPV, Hybrid, HYV, etc.)", v.type),
      fact("Germplasm origin", v.origin),
      fact("Genetic line", v.genetic_line),
      fact("Parental line", v.parental_line)
    ]);

    var head = el("tr", null, [el("th", { scope: "col" }, [el("span", { class: "sr-only", text: "Measure" })])]
      .concat(D.seasons.map(function (s) { return el("th", { scope: "col", text: s }); })));
    var body = el("tbody", null, D.measures.map(function (m) {
      var vals = v.seasonal[m[0]] || ["", "", ""];
      return el("tr", null, [el("th", { scope: "row", text: m[1] })]
        .concat(vals.map(function (x) { return el("td", null, [rich(x)]); })));
    }));
    var table = el("div", { class: "table-scroll" }, [
      el("table", { class: "season" }, [
        el("caption", { class: "sr-only", text: "Yield potential, on-farm yield, growth duration and plant height by growing season" }),
        el("thead", null, [head]), body
      ])
    ]);

    var traits = v.traits.length
      ? el("ul", { class: "traits" }, v.traits.map(function (t) { return el("li", null, [rich(t)]); }))
      : el("p", { class: "prose" });

    detail.appendChild(el("article", { class: "card" }, [
      el("div", { class: "card-head" }, [tags, el("h2", { text: v.name })]),
      el("div", { class: "card-body" }, [
        el("section", { class: "block" }, [el("h3", { text: "Release and pedigree" }), facts]),
        el("section", { class: "block" }, [el("h3", { text: "Yield potential and performance by growing season" }), table]),
        el("div", { class: "two" }, [
          el("section", { class: "block" }, [el("h3", { text: "Notable characteristics / special traits" }), traits]),
          el("section", { class: "block" }, [el("h3", { text: "Target ecosystem" }), el("p", { class: "prose" }, [rich(v.ecosystem || "")])])
        ])
      ])
    ]));
  }

  // ---------- links (#v=<id>) ----------
  function writeHash() {
    var h = state.id ? "#v=" + state.id : "";
    if (location.hash !== h) history.replaceState(null, "", h || location.pathname + location.search);
  }
  function readHash() {
    var m = /^#v=(.+)$/.exec(location.hash);
    var v = m && byId[decodeURIComponent(m[1])];
    if (!v) return false;
    state.crop = v.crop; state.cg = v.cgiar ? "cgiar" : "non"; state.id = v.id;
    return true;
  }

  function renderAll() {
    cropSel.value = state.crop;
    syncCg();
    fillVarieties();
    renderDetail();
    writeHash();
  }

  // ---------- events ----------
  cropSel.addEventListener("change", function () {
    state.crop = cropSel.value; state.cg = ""; state.id = ""; filterIn.value = "";
    var c = cropInfo[state.crop];
    if (c && c.cgiar === 0) state.cg = "non";       // only one choice possible
    else if (c && c.non_cgiar === 0) state.cg = "cgiar";
    renderAll();
  });
  cgRadios.forEach(function (r) {
    r.addEventListener("change", function () {
      if (!r.checked) return;
      state.cg = r.value; state.id = ""; filterIn.value = "";
      renderAll();
    });
  });
  filterIn.addEventListener("input", fillVarieties);
  varSel.addEventListener("change", function () {
    if (!varSel.value) return;
    state.id = varSel.value;
    renderDetail();
    writeHash();
  });
  window.addEventListener("hashchange", function () { if (readHash()) { filterIn.value = ""; renderAll(); } });

  // ---------- start ----------
  $("source").textContent = D.source;
  $("built").textContent = D.built;
  fillCrops();
  readHash();
  renderAll();
})();
