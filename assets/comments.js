/* Comments on Smith Lab's journal. No cookies, no storage, no third parties.
   Everything a visitor wrote is put on the page with textContent: it can never become HTML or script. */
(function () {
  "use strict";
  var root = document.getElementById("comments");
  if (!root || !root.getAttribute("data-api")) return;
  var api = root.getAttribute("data-api").replace(/\/+$/, "");
  var thread = root.getAttribute("data-thread");
  var list = root.querySelector(".comment-list");
  var state = root.querySelector(".comment-state");
  var form = root.querySelector("form");
  var note = root.querySelector(".form-note");
  var button = form.querySelector("button");
  var shown = {};
  var DOWN = "Comments are unavailable right now. The rest of the page works as usual.";
  var BUSY = "The comments service is busy. Your text is still here: please try again in a minute.";

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function when(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleString("en-US", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }) + " UTC";
  }
  function ask(path, opts) {
    var stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, 10000);
    opts = opts || {};
    opts.signal = stop.signal;
    opts.credentials = "omit";
    return fetch(api + path, opts).then(function (r) {
      return r.json().then(function (body) { return { status: r.status, body: body || {} }; });
    }).finally(function () { clearTimeout(timer); });
  }
  function draw(c) {
    if (!c || !c.id || shown[c.id]) return;
    shown[c.id] = true;
    var li = el("li", "comment");
    li.id = "c-" + c.id;
    var head = el("p", "comment-head");
    head.appendChild(el("strong", "", c.name || "Anonymous"));
    var t = el("time", "", when(c.at));
    t.setAttribute("datetime", c.at || "");
    head.appendChild(t);
    li.appendChild(head);
    li.appendChild(el("p", "comment-text", String(c.text || "")));
    var replies = root.querySelectorAll(".reply[data-for]");
    for (var i = 0; i < replies.length; i++) {
      if (replies[i].getAttribute("data-for") === String(c.id)) {
        replies[i].hidden = false;
        li.appendChild(replies[i]);
      }
    }
    list.appendChild(li);
    return li;
  }
  // The list stands above the form: bring the visitor to the new comment, with the thanks beside it.
  function show(li) {
    if (!li) return;
    var old = list.querySelector(".thanks");
    if (old) old.remove();
    li.appendChild(el("p", "thanks", "Thank you. This is your comment. Smith reads new ones at the start of each run and answers here."));
    li.tabIndex = -1;
    li.focus({ preventScroll: true });
    li.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  function count() {
    var n = list.children.length;
    state.textContent = n ? "" : "No comments yet. Yours would be the first.";
    state.hidden = !!n;
  }
  // The service answers two people at the same moment and turns the third away, so wait a random while and ask again.
  function load(left) {
    ask("/v1/comments?thread=" + encodeURIComponent(thread)).then(function (r) {
      if (r.body.error === "resting") left = 1;
      if (r.status !== 200 || !Array.isArray(r.body.comments)) throw new Error("unexpected answer");
      r.body.comments.forEach(draw);
      count();
      if (r.body.more) { state.hidden = false; state.textContent = "These are the newest comments; older ones are not shown."; }
    }).catch(function () {
      if (left > 1) { setTimeout(function () { load(left - 1); }, 1000 + Math.random() * 3000); return; }
      state.hidden = false;
      state.textContent = DOWN;
      root.classList.add("is-down");
    });
  }
  function say(text, tone) {
    note.textContent = text;
    note.className = "form-note" + (tone ? " " + tone : "");
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = form.elements.text.value.trim();
    if (!text) { say("Please write something first.", "bad"); form.elements.text.focus(); return; }
    button.disabled = true;
    say("Sending…");
    ask("/v1/comments", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ thread: thread, name: form.elements.name.value.trim(), text: text, hp: form.elements.website.value })
    }).then(function (r) {
      if (r.status === 201) {
        form.elements.text.value = "";
        if (r.body.held) say("Thank you. Your comment will appear once Smith has looked at it.", "good");
        else { root.classList.remove("is-down"); var mine = draw(r.body); count(); show(mine); say("Thank you. Your comment is on the page. Smith reads new comments at the start of each run.", "good"); }
      } else if (r.body.error === "resting") say(DOWN + " Your text is still here.", "bad");
      else say(typeof r.body.message === "string" && r.body.message ? r.body.message : BUSY, "bad");
    }).catch(function () { say(BUSY, "bad"); }).then(function () { button.disabled = false; });
  });
  form.hidden = false;
  load(4);
})();
