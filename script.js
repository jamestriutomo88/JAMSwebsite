(function () {
    "use strict";

    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
    var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

    document.body.insertAdjacentHTML("afterbegin",
        '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="paw" viewBox="230 232 776 620">' +
        '<circle cx="619.49" cy="357.08" r="121.95"/><circle cx="880.98" cy="488.89" r="121.95"/><circle cx="355.1" cy="488.89" r="121.95"/>' +
        '<path d="M856.07,677.38c-44.05-43.67-121.67-110.89-234.36-161.5-1.41-.63-3.04-.63-4.45,0-112.69,50.61-190.31,117.83-234.36,161.5-2.19,2.17-2.11,5.76.23,7.77,24.31,20.89,52.5,37.7,67.04,45.13,1.79.91,2.91,2.74,2.91,4.74v47.54c0,2.45,1.12,4.8,3.06,6.31,58.41,45.54,120.54,56,163.36,56s104.95-10.46,163.36-56c1.94-1.51,3.06-3.85,3.06-6.31v-47.54c0-2.01,1.12-3.83,2.9-4.74,14.54-7.43,42.73-24.24,67.04-45.13,2.34-2.01,2.42-5.6.23-7.77Z"/>' +
        '</symbol></svg>');

    document.body.insertAdjacentHTML("beforeend",
        '<div class="notice-overlay" id="notice" aria-hidden="true">' +
        '<div class="notice" role="dialog" aria-label="You will be redirected">' +
        '<svg class="paw" aria-hidden="true"><use href="#paw"/></svg>' +
        '<p>You Will Be Redirected to the Chat in Another App</p>' +
        '<small>CLICK ANYWHERE TO CLOSE THIS</small></div></div>');

    var notice = $("#notice");
    function openNotice() { notice.classList.add("show"); notice.setAttribute("aria-hidden", "false"); }
    function closeNotice() { notice.classList.remove("show"); notice.setAttribute("aria-hidden", "true"); }

    document.addEventListener("click", function (e) {
        var t = e.target.closest("[data-notice]");
        if (!t) return;
        e.preventDefault();
        closeMenu();
        openNotice();
    });
    notice.addEventListener("click", closeNotice);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeNotice(); });

    
    var nav = $("#myNavbar"), menuIcon = $("#menuIcon");
    function closeMenu() {
        if (!nav.classList.contains("responsive")) return;
        nav.classList.remove("responsive");
        menuIcon.textContent = "☰";
    }
    menuIcon.addEventListener("click", function (e) {
        e.preventDefault();
        var on = nav.classList.toggle("responsive");
        menuIcon.textContent = on ? "✕" : "☰";
    });

    var ticking = false;
    function onScroll() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(function () {
            nav.classList.toggle("scrolled", window.scrollY > 8);
            if (!reduced) {
                $$(".hero").forEach(function (h) {
                    var r = h.getBoundingClientRect();
                    if (r.bottom > 0 && r.top < innerHeight) h.style.setProperty("--py", (-r.top * 0.12) + "px");
                });
            }
            ticking = false;
        });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();


    /* shared smooth scrubbing (position follows the wheel, then settles on a card) */
    function wrap(x, n) { return x - n * Math.round(x / n); }          /* shortest signed distance on a loop of n */
    function mod(x, n) { return ((x % n) + n) % n; }

    /* A free-spinning wheel with momentum, like a toy: the wheel pushes it, friction slows it down,
       and a soft spring (with a tiny bounce) settles it on the nearest card. Flicks can spin through several cards. */
    function Scrub(onFrame, start) {
        var PX = 360;          /* wheel pixels that equal one card: higher = calmer, easier to land on a card */
        var TAU = 0.6;         /* glide: higher = longer, floatier ease-out */
        var K = 40, C = 10.5;  /* settle spring: stiffness and damping (just under critical = soft, no wobble) */
        var MIN = 10;          /* even a 10px nudge always moves one card */
        var MAXV = 7;          /* cards per second, so a hard flick never becomes a blur */
        var pos = start, vel = 0, dest = start, rest0 = start;
        var snapping = false, resting = true, raf = 0, t0 = 0, lastWheel = 0;

        function enterSnap() {
            var rest = pos + vel * TAU * 0.8;                                /* where the glide would naturally stop */
            var d = Math.round(rest);
            if (d === rest0 && Math.abs(rest - rest0) >= MIN / PX) d = rest0 + (rest > rest0 ? 1 : -1);
            dest = d;
            snapping = true;
        }

        function frame(t) {
            var dt = t0 ? Math.max(0, Math.min(0.05, (t - t0) / 1000)) : 0.016;
            t0 = t;
            if (!snapping) {
                vel *= Math.exp(-dt / TAU);                                  /* glide */
                if (performance.now() - lastWheel > 80 && Math.abs(vel) < 1.8) enterSnap();
            }
            if (snapping) vel += (K * (dest - pos) - C * vel) * dt;          /* settle on a card */
            pos += vel * dt;
            if (snapping && Math.abs(dest - pos) < 0.0006 && Math.abs(vel) < 0.02) {
                pos = dest; vel = 0; resting = true; raf = 0; t0 = 0;
                onFrame(pos);
                return;
            }
            onFrame(pos);
            raf = requestAnimationFrame(frame);
        }
        function kick() { if (!raf) raf = requestAnimationFrame(frame); }

        var rmLock = 0;
        function wheel(px) {
            if (reduced) {                                                   /* reduced motion: one plain step per scroll */
                var now = Date.now();
                if (now - rmLock > 400 && Math.abs(px) > 4) { rmLock = now; step(px > 0 ? 1 : -1); }
                return;
            }
            if (resting) { resting = false; rest0 = Math.round(pos); }
            snapping = false;
            lastWheel = performance.now();
            /* each bit of wheel movement is a push; total glide distance equals px / PX cards */
            vel = Math.max(-MAXV, Math.min(MAXV, vel + Math.max(-200, Math.min(200, px)) / PX / TAU));
            kick();
        }
        function base() { return snapping ? dest : Math.round(pos); }
        function step(d) {
            if (reduced) { pos = dest = base() + d; snapping = false; resting = true; vel = 0; onFrame(pos); return; }
            var b = base();
            resting = false; rest0 = b; dest = b + d; snapping = true;
            kick();
        }
        return {
            wheel: wheel, step: step, render: function () { onFrame(pos); },
            front: function (n) { return mod(base(), n); }
        };
    }


    /* the wheel: stories, events, learn, "read other" (loops endlessly) */
    function Roll(root) {
        var stage = $(".roll-stage", root), cards = $$(".roll-card", root), n = cards.length;
        var prev = $(".c-prev", root), next = $(".c-next", root), dotsBox = $(".roll-dots", root), hint = $(".roll-hint", root);
        var TH = 36, shown = -1;
        var start = (parseInt(root.dataset.start || "0", 10) || 0) % n;

        var dots = cards.map(function (_, i) {
            var b = document.createElement("button");
            b.type = "button"; b.className = "dot";
            b.setAttribute("aria-label", "Show card " + (i + 1));
            b.addEventListener("click", function () { go(i); });
            dotsBox.appendChild(b);
            return b;
        });

        function geom() {
            var h = cards[0].offsetHeight;
            var R = (h / 2) / Math.tan((TH / 2) * Math.PI / 180);
            cards.forEach(function (c) { c.style.transformOrigin = "50% 50% " + (-R) + "px"; });
        }

        function draw(pos) {
            cards.forEach(function (c, i) {
                var o = wrap(i - pos, n), a = Math.abs(o);
                c.style.transform = "rotateX(" + (-o * TH) + "deg)";
                /* fades to nothing at the back of the roll, so the wrap-around is never seen */
                c.style.opacity = a <= 1 ? 1 - 0.3 * a : Math.max(0, 0.7 * (1.5 - a) / 0.5);
                c.style.filter = "brightness(" + (1 - Math.min(a, 1) * 0.22) + ")";
                c.style.zIndex = Math.round(30 - a * 5);
                c.style.pointerEvents = a > 1.3 ? "none" : "auto";
            });
            var f = mod(Math.round(pos), n);
            if (f !== shown) {
                shown = f;
                cards.forEach(function (c, i) {
                    c.classList.toggle("is-front", i === f);
                    if (i !== f) c.classList.remove("open");           /* event info closes when the card rolls away */
                });
                dots.forEach(function (d, k) { d.classList.toggle("on", k === f); });
            }
        }

        var sc = Scrub(draw, start);
        function hideHint() { if (hint) hint.classList.add("gone"); }
        function go(i) { var d = wrap(i - sc.front(n), n); if (d) { hideHint(); sc.step(d); } }
        root._go = go;

        root.addEventListener("wheel", function (e) {
            if (e.ctrlKey) return;
            e.preventDefault();                       /* anywhere over the wheel: the page stays put */
            if (Math.abs(e.deltaY) < 1) return;
            hideHint();
            sc.wheel(e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 600 : 1));
        }, { passive: false });

        stage.addEventListener("click", function (e) {
            var c = e.target.closest(".roll-card");
            if (!c) return;
            var i = cards.indexOf(c);
            if (i !== sc.front(n)) { e.preventDefault(); go(i); return; }
            if (c.classList.contains("event") && !e.target.closest("[data-notice]")) {
                /* event cards open and close their info in place */
                if (!c.classList.contains("open")) c.classList.add("open");
                else if (e.target.closest(".info-close")) c.classList.remove("open");
            }
        });

        root.addEventListener("keydown", function (e) {
            if (e.key === "ArrowDown") { e.preventDefault(); hideHint(); sc.step(1); }
            if (e.key === "ArrowUp") { e.preventDefault(); hideHint(); sc.step(-1); }
        });

        prev.addEventListener("click", function () { hideHint(); sc.step(-1); });
        next.addEventListener("click", function () { hideHint(); sc.step(1); });

        geom(); sc.render();
        window.addEventListener("resize", geom);
        window.addEventListener("load", geom);
    }
    $$("[data-roll]").forEach(Roll);

    /* footer / external links such as what-we-do.html#programs choose the matching event card */
    function applyHash() {
        var h = location.hash.slice(1);
        if (h !== "events" && h !== "programs") return;
        var c = $("[data-roll] .roll-card[data-hash]");
        if (!c) return;
        var root = c.closest("[data-roll]");
        var i = $$(".roll-card", root).findIndex(function (x) { return x.dataset.hash === h; });
        if (i > -1) root._go(i);
    }
    applyHash();
    window.addEventListener("hashchange", applyHash);


    /* get involved: breathing cards -> detail view */
    var cr = $("[data-contribute]");
    if (cr) {
        var ccs = $$(".cc", cr), panels = $$(".detail-card", cr), current = null;

        var withTransition = function (fn) {
            if (document.startViewTransition && !reduced) return document.startViewTransition(fn);
            fn(); return null;
        };
        function paint(key) {
            cr.classList.toggle("detail", !!key);
            ccs.forEach(function (c) { c.classList.toggle("active", c.dataset.k === key); c.setAttribute("aria-expanded", c.dataset.k === key ? "true" : "false"); });
            panels.forEach(function (p) { p.hidden = p.dataset.k !== key; });
        }
        function show(key, animate) {
            var wasClosed = current === null;
            current = key;
            if (animate && wasClosed) {
                var vt = withTransition(function () { paint(key); });
                var done = function () { cr.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" }); };
                if (vt && vt.finished) vt.finished.then(done); else done();
            } else paint(key);
        }
        function hide() {
            if (current === null) return;
            current = null;
            withTransition(function () { paint(null); });
        }

        ccs.forEach(function (c) {
            c.addEventListener("click", function () {
                if (current === c.dataset.k) hide(); else show(c.dataset.k, true);
            });
        });
        $$(".detail-close", cr).forEach(function (b) { b.addEventListener("click", hide); });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape" && current) hide(); });

        paint(null);
        var start = location.hash.slice(1);
        if (ccs.some(function (c) { return c.dataset.k === start; })) show(start, false);
        window.addEventListener("hashchange", function () {
            var k = location.hash.slice(1);
            if (ccs.some(function (c) { return c.dataset.k === k; })) show(k, current === null);
        });
    }


    /* what we do: read more */
    var rm = $(".read-more");
    if (rm) {
        var extra = $("#aboutExtra");
        rm.addEventListener("click", function () {
            var open = extra.classList.toggle("open");
            rm.setAttribute("aria-expanded", open ? "true" : "false");
            $(".rm-label", rm).textContent = open ? "SHOW LESS" : "READ MORE";
        });
    }


    /* home hero video: stays still for visitors who prefer reduced motion */
    var hv = $(".hero-video");
    if (hv && reduced) { hv.removeAttribute("autoplay"); hv.pause(); }
})();
