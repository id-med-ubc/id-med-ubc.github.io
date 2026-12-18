function initUBCPublications() {

    const ROOT = document.getElementById("ubc-id-pubs");

    // Only initialize when the publications container exists
    if (!ROOT || ROOT.dataset.pubsInitialized === "true") return;

    ROOT.dataset.pubsInitialized = "true";

    const DATA_BASE = "https://id-med-ubc.github.io/";

    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[c]));

    const surname = n => n.trim().split(/\s+/).pop();

    const slug = n => n.toLowerCase()
        .normalize("NFKD")
        .replace(/[^a-z0-9]+/g, "-");

    const byName = (a, b) =>
        surname(a).localeCompare(surname(b)) || a.localeCompare(b);

    const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

    let pubs = [];
    let people = [];
    let trainees = new Set();
    let sites = {};

    // sites.json: paper key -> {author: ["HA" or "HA/HOSPITAL"]}
    const HA = {
        VCH: "Vancouver Coastal Health",
        PHC: "Providence Health Care",
        PHSA: "Provincial Health Services Authority",
        FH: "Fraser Health",
        IH: "Island Health",
        INT: "Interior Health",
        NH: "Northern Health",
        LIFELABS: "LifeLabs"
    };

    const HOSP = {
        "VCH/VGH": "Vancouver General Hospital",
        "VCH/UBCH": "UBC Hospital",
        "VCH/LGH": "Lions Gate Hospital",
        "VCH/RH": "Richmond Hospital",

        "PHC/SPH": "St. Paul's Hospital",
        "PHC/MSJ": "Mount Saint Joseph Hospital",
        "PHC/CFE": "BC Centre for Excellence in HIV/AIDS",
        "PHC/BCCSU": "BC Centre on Substance Use",

        "PHSA/BCCH": "BC Children's Hospital",
        "PHSA/BCW": "BC Women's Hospital",
        "PHSA/BCCDC": "BC Centre for Disease Control",
        "PHSA/BCC": "BC Cancer",

        "FH/SMH": "Surrey Memorial Hospital",
        "FH/RCH": "Royal Columbian Hospital",
        "FH/BH": "Burnaby Hospital",
        "FH/ARH": "Abbotsford Regional Hospital",
        "FH/LMH": "Langley Memorial Hospital",

        "IH/RJH": "Royal Jubilee Hospital",
        "IH/VGHV": "Victoria General Hospital",
        "IH/NRGH": "Nanaimo Regional General Hospital",

        "INT/KGH": "Kelowna General Hospital",
        "INT/RIH": "Royal Inland Hospital",
        "INT/VJH": "Vernon Jubilee Hospital",
        "INT/PRH": "Penticton Regional Hospital",

        "NH/UHNBC": "University Hospital of Northern BC"
    };

    const $ = id => ROOT.querySelector("#" + id);

    const atSite = (v, codes) =>
        (codes || []).some(c => c === v || c.startsWith(v + "/"));

    const siteOk = (p, a) => {
        const v = $("site").value;
        return !v || atSite(v, (sites[p.key] || {})[a]);
    };

    const paperAtSite = p => {
        const v = $("site").value;
        return !v || p.authors.some(a => siteOk(p, a));
    };

    function fillSites() {

        const n = {};

        for (const p of pubs) {

            const per = sites[p.key] || {};
            const here = new Set();

            for (const cs of Object.values(per)) {
                for (const c of cs) {
                    here.add(c);
                    here.add(c.split("/")[0]);
                }
            }

            for (const c of here) {
                n[c] = (n[c] || 0) + 1;
            }
        }

        let html = `<option value="">All health authorities &amp; hospitals</option>`;

        for (const [ha, name] of Object.entries(HA)) {

            if (!n[ha]) continue;

            const kids = Object.keys(HOSP).filter(
                c => c.startsWith(ha + "/") && n[c]
            );

            html += `<optgroup label="${esc(name)}">
                <option value="${ha}">All ${esc(name)} (${n[ha]})</option>` +
                kids.map(c =>
                    `<option value="${c}">${esc(HOSP[c])} (${n[c]})</option>`
                ).join("") +
                `</optgroup>`;
        }

        $("site").innerHTML = html;
    }

    // Configuration
    const SINCE = 2020;
    const YEAR_AGO = Date.now() / 1000 - 365 * 86400;
    const PAGE = 50;

    const KEEP_OLDER = ["David Harris"];

    const expanded = new Set();

    let dateShown = PAGE;

    // Default sorting: newest publications first
    const savedDir = "desc";

    $("sort").value = "date";

    const DIRS = {
        author: [
            ["asc", "A to Z"],
            ["desc", "Z to A"],
            ["most", "Most to least papers"],
            ["least", "Least to most papers"],
            ["first", "Primary author only"],
            ["last", "Last author only"]
        ],

        date: [
            ["desc", "Newest to oldest"],
            ["asc", "Oldest to newest"]
        ],

        journal: [
            ["asc", "A to Z"],
            ["desc", "Z to A"],
            ["impdesc", "Highest to lowest impact"],
            ["impasc", "Lowest to highest impact"]
        ],

        journalcount: [
            ["desc", "Most to least"],
            ["asc", "Least to most"]
        ],

        collab: [
            ["desc", "Most to least UBC authors"],
            ["asc", "Least to most UBC authors"]
        ],

        oa: [
            ["desc", "Newest to oldest"],
            ["asc", "Oldest to newest"]
        ],

        trainee: [
            ["desc", "Newest to oldest"],
            ["asc", "Oldest to newest"],
            ["bytrainee", "By trainee"]
        ]
    };

    function flat(all, head) {

        let last = null;
        let rows = "";

        for (const p of all.slice(0, dateShown)) {

            const h = head(p);

            if (h !== last) {
                rows += `<li class="year">${esc(h)}</li>`;
                last = h;
            }

            rows += item(p);
        }

        return `<section class="author"><ul>${rows}</ul>` +
            (all.length > dateShown
                ? `<button class="more" data-k="__date">
                    Show ${Math.min(PAGE, all.length - dateShown)} more
                   </button>`
                : "") +
            `</section>`;
    }

    function fillDirs(keep) {

        const opts = DIRS[$("sort").value] || DIRS.author;

        $("dir").innerHTML = opts.map(
            ([v, t]) => `<option value="${v}">${t}</option>`
        ).join("");

        if (keep && opts.some(([v]) => v === keep)) {
            $("dir").value = keep;
        }
    }

    const who = n =>
        trainees.has(n)
            ? `${esc(n)} <span class="tr">(trainee)</span>`
            : esc(n);

    function item(p, skip) {

        const others = p.authors.filter(x => x !== skip);

        const meta = [
            p.journal ? `<em>${esc(p.journal)}</em>` : "",
            p.year || "",
            skip !== undefined && others.length
                ? "with " + others.map(who).join(", ")
                : ""
        ].filter(Boolean).join(" · ");

        return `<li>
            <a class="t" href="${esc(p.link)}" target="_blank" rel="noopener">
                ${esc(p.title || p.link)}
            </a>` +

            (p.oa
                ? `<span class="badge">Open access</span>`
                : "") +

            (meta
                ? `<div class="meta">${meta}</div>`
                : "") +

            (skip === undefined
                ? `<div class="meta authors">${others.map(who).join(", ")}</div>`
                : "") +

            `</li>`;
    }

    function section(key, title, list, sub, skip, forceOpen) {

        const all = list.slice().sort(
            (a, b) => b.posted - a.posted
        );

        const open = forceOpen || expanded.has(key);

        const initial = Math.max(
            3,
            all.filter(p => p.posted >= YEAR_AGO).length
        );

        const shown = open ? all : all.slice(0, initial);

        const btn = !open && all.length > initial
            ? `<button class="more" data-k="${esc(key)}">
                Show all ${plural(all.length, "paper")}
               </button>`
            : "";

        return `<section class="author" id="${slug(key)}">
            <h2>
                ${esc(title)}
                ${trainees.has(title)
                    ? '<span class="trainee">Trainee</span>'
                    : ""}
                <small>${sub}</small>
            </h2>
            <ul>${shown.map(p => item(p, skip)).join("")}</ul>
            ${btn}
        </section>`;
    }

    function render() {

        const q = $("q").value.trim().toLowerCase();
        const sort = $("sort").value;
        const desc = $("dir").value === "desc";

        const collab = sort === "collab";
        const oaOnly = sort === "oa";
        const trOnly = sort === "trainee";

        const hits = pubs.filter(p =>
            (!collab || p.authors.length >= 2) &&
            (!oaOnly || p.oa) &&
            (!trOnly || p.authors.some(a => trainees.has(a))) &&
            paperAtSite(p) &&
            (!q || (
                p.title + " " +
                (p.journal || "") + " " +
                p.authors.join(" ")
            ).toLowerCase().includes(q))
        );

        // Searching for a person shows only that person's section
        const nameHits = q
            ? new Set(
                hits.flatMap(p => p.authors)
                    .filter(a => a.toLowerCase().includes(q))
            )
            : null;

        const authorOk = a =>
            !nameHits || !nameHits.size || nameHits.has(a);

        const authors = new Set(
            hits.flatMap(p =>
                p.authors.filter(a => siteOk(p, a))
            ).filter(authorOk)
        );

        $("count").textContent =
            `${plural(hits.length, "paper")} · ${plural(authors.size, "author")}`;

        if (trOnly) {
            $("count").textContent =
                `${plural(hits.length, "paper")} · ` +
                plural(
                    [...authors].filter(a => trainees.has(a)).length,
                    "trainee"
                );
        }

        let html = "";

        const byDate = (a, b) =>
            desc
                ? b.posted - a.posted
                : a.posted - b.posted;

        // Trainee grouping
        if (trOnly && $("dir").value === "bytrainee") {

            const by = {};

            for (const p of hits) {
                for (const a of p.authors) {

                    if (
                        trainees.has(a) &&
                        authorOk(a) &&
                        siteOk(p, a)
                    ) {
                        (by[a] ||= []).push(p);
                    }
                }
            }

            const names = Object.keys(by).sort(byName);

            $("count").textContent =
                `${plural(hits.length, "paper")} · ${plural(names.length, "trainee")}`;

            html = names.map(n =>
                section(
                    n,
                    n,
                    by[n],
                    plural(by[n].length, "paper"),
                    n,
                    names.length === 1
                )
            ).join("");

        // Date, open access, trainee
        } else if (
            sort === "date" ||
            sort === "oa" ||
            trOnly
        ) {

            html = flat(
                hits.slice().sort(byDate),
                p => p.year || "Undated"
            );

        // Collaboration
        } else if (sort === "collab") {

            const all = hits.slice().sort((a, b) =>
                (
                    desc
                        ? b.authors.length - a.authors.length
                        : a.authors.length - b.authors.length
                ) || b.posted - a.posted
            );

            html = flat(
                all,
                p => `${p.authors.length} UBC authors`
            );

        // Journals
        } else if (
            sort === "journal" ||
            sort === "journalcount"
        ) {

            const by = {};
            const label = {};
            const imp = {};

            const caps = t =>
                (t.match(/[A-Z]/g) || []).length;

            for (const p of hits) {

                const name = (p.journal || "Other")
                    .replace(/\s*:\s*[^:]*$/, "")
                    .replace(/^the\s+/i, "")
                    .trim() || "Other";

                const k = name.toLowerCase()
                    .replace(/&/g, "and")
                    .replace(/[^a-z0-9]+/g, " ")
                    .trim();

                (by[k] ||= []).push(p);

                if (
                    !label[k] ||
                    caps(name) > caps(label[k])
                ) {
                    label[k] = name;
                }

                if (p.impact != null) {
                    imp[k] = Math.max(
                        imp[k] ?? 0,
                        p.impact
                    );
                }
            }

            const keys = Object.keys(by).sort();
            const dir = $("dir").value;

            if (
                dir === "impdesc" ||
                dir === "impasc"
            ) {

                keys.sort((a, b) => {

                    const x = imp[a] ?? -1;
                    const y = imp[b] ?? -1;

                    if (x < 0 || y < 0) {
                        return y - x;
                    }

                    return dir === "impdesc"
                        ? y - x
                        : x - y;
                });

            } else if (sort === "journalcount") {

                keys.sort((a, b) =>
                    desc
                        ? by[b].length - by[a].length
                        : by[a].length - by[b].length
                );

            } else if (desc) {

                keys.reverse();
            }

            html = keys.map(k =>
                section(
                    "j:" + k,
                    label[k],
                    by[k],
                    plural(by[k].length, "paper") +
                    (imp[k] != null
                        ? ` · impact ${imp[k].toFixed(1)}`
                        : ""),
                    undefined,
                    false
                )
            ).join("");

        // Authors
        } else {

            const dir = $("dir").value;

            const role =
                dir === "first" || dir === "last"
                    ? dir
                    : null;

            const by = {};

            for (const p of hits) {
                for (const a of p.authors) {

                    if (
                        authorOk(a) &&
                        siteOk(p, a) &&
                        (!role || p[role] === a)
                    ) {
                        (by[a] ||= []).push(p);
                    }
                }
            }

            if (
                !role &&
                sort === "author" &&
                !collab &&
                !oaOnly &&
                !$("site").value
            ) {

                for (const n of people) {

                    if (
                        !by[n] &&
                        (!q || n.toLowerCase().includes(q))
                    ) {
                        by[n] = [];
                    }
                }
            }

            $("count").textContent =
                `${plural(hits.length, "paper")} · ` +
                plural(Object.keys(by).length, "author");

            const names = Object.keys(by).sort(byName);

            if (
                dir === "most" ||
                dir === "least"
            ) {

                names.sort((a, b) =>
                    dir === "most"
                        ? by[b].length - by[a].length
                        : by[a].length - by[b].length
                );

            } else if (desc) {

                names.reverse();
            }

            html = names.map(n => {

                if (!by[n].length) {

                    return section(
                        n,
                        n,
                        [],
                        `No papers since Jan ${SINCE}`,
                        n,
                        false
                    );
                }

                const since = by[n].filter(p =>
                    !p.year || p.year >= SINCE
                ).length;

                const what =
                    role === "first"
                        ? " as primary author"
                        : role === "last"
                            ? " as last author"
                            : "";

                const sub =
                    `${plural(since, "paper")}${what} since Jan ${SINCE}` +
                    (since < by[n].length
                        ? ` · ${by[n].length} in total`
                        : "");

                return section(
                    n,
                    n,
                    by[n],
                    sub,
                    n,
                    names.length === 1
                );

            }).join("");
        }

        $("list").innerHTML =
            html || `<p class="empty">No matching papers.</p>`;
    }

    // JSON loading
    const loadJson = file =>
        fetch(DATA_BASE + file, {
            cache: "no-cache"
        }).then(r => {

            if (!r.ok) {
                throw new Error(
                    `Could not load ${file}: ${r.status}`
                );
            }

            return r.json();
        });

    Promise.all([

        loadJson("publications.json"),

        loadJson("people.json").catch(() => []),

        loadJson("trainees.json").catch(() => []),

        loadJson("sites.json").catch(() => ({}))

    ]).then(([d, ppl, tr, st]) => {

        sites = st && typeof st === "object"
            ? st
            : {};

        people = Array.isArray(ppl)
            ? ppl
            : [];

        trainees = new Set(
            Array.isArray(tr) ? tr : []
        );

        // Use online publication year
        for (const p of d) {

            if (p.posted) {

                const online = new Date(
                    p.posted * 1000
                ).getUTCFullYear();

                if (!p.year || p.year > online) {
                    p.year = online;
                }
            }
        }

        pubs = d.filter(p =>
            !p.year ||
            p.year >= SINCE ||
            p.authors.some(a => KEEP_OLDER.includes(a))
        );

        fillDirs(savedDir);
        fillSites();

        // URL parameters
        const qs = new URLSearchParams(location.search);

        if (
            qs.get("view") &&
            DIRS[qs.get("view")]
        ) {

            $("sort").value = qs.get("view");

            fillDirs(qs.get("order"));
        }

        if (
            qs.get("site") &&
            [...$("site").options].some(
                o => o.value === qs.get("site")
            )
        ) {

            $("site").value = qs.get("site");
        }

        // Last updated date
        const last = Math.max(
            ...pubs.map(p => p.posted)
        );

        if (isFinite(last)) {

            $("foot").insertAdjacentText(
                "beforeend",
                " Last updated " +
                new Date(last * 1000).toLocaleDateString(
                    "en-CA",
                    {
                        year: "numeric",
                        month: "long",
                        day: "numeric"
                    }
                ) +
                "."
            );
        }

        render();

    }).catch(() => {

        $("list").innerHTML =
            '<p class="empty">Could not load the list.</p>';

    });

    // Event listeners

    $("q").addEventListener("input", () => {

        dateShown = PAGE;
        render();

    });

    $("sort").addEventListener("change", () => {

        fillDirs();
        dateShown = PAGE;
        render();

    });

    $("site").addEventListener("change", () => {

        dateShown = PAGE;
        render();

    });

    $("dir").addEventListener("change", () => {

        dateShown = PAGE;
        render();

    });

    $("list").addEventListener("click", e => {

        const b = e.target.closest("button.more");

        if (!b) return;

        if (b.dataset.k === "__date") {

            dateShown += PAGE;

        } else {

            expanded.add(b.dataset.k);
        }

        render();

    });

}


// Automatically initialize when DOM is ready
if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        initUBCPublications
    );

} else {

    initUBCPublications();

}