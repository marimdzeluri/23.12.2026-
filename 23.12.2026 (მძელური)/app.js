// =====================================================
// 1. კონფიგურაცია და შავ-წითელი პალიტრა
// =====================================================
const PALETTE = [
  "#ef4444", // ნათელი წითელი
  "#b91c1c", // სისხლისფერი
  "#f87171", // ღია წითელი
  "#7f1d1d", // მუქი შინდისფერი
  "#e4e4e7", // ვერცხლისფერი
  "#71717a"  // ნახშირისფერი ნაცრისფერი
];

const SUBGENRES = [
  { name: "Thrash / Heavy", weight: 22, ageMean: 31, ageStd: 7 },
  { name: "Metalcore / Nu-Metal", weight: 20, ageMean: 22, ageStd: 4.5 },
  { name: "Black Metal", weight: 18, ageMean: 26, ageStd: 5.5 },
  { name: "Death / Brutal", weight: 16, ageMean: 28, ageStd: 6 },
  { name: "Doom / Stoner", weight: 12, ageMean: 30, ageStd: 6.5 },
  { name: "Prog / Post-Metal", weight: 12, ageMean: 27, ageStd: 5.5 }
];

const GENDERS = [
  { name: "მამრობითი", weight: 68 },
  { name: "მდედრობითი", weight: 29 },
  { name: "სხვა", weight: 3 }
];

const EDUCATIONS = [
  { name: "ბაკალავრი", weight: 46 },
  { name: "მაგისტრი", weight: 22 },
  { name: "სტუდენტი/საშუალო", weight: 18 },
  { name: "პროფესიული", weight: 10 },
  { name: "დოქტორი", weight: 4 }
];

const CITIES = [
  { name: "თბილისი", weight: 64 },
  { name: "ბათუმი", weight: 14 },
  { name: "ქუთაისი", weight: 10 },
  { name: "რუსთავი", weight: 6 },
  { name: "სხვა", weight: 6 }
];

const FIELDS = [
  { name: "IT / ტექნოლოგიები", weight: 28 },
  { name: "ხელოვნება / მუსიკა", weight: 20 },
  { name: "სტუდენტი", weight: 18 },
  { name: "ინჟინერია", weight: 13 },
  { name: "ბიზნესი / მარკეტინგი", weight: 11 },
  { name: "სხვა", weight: 10 }
];

let dataset = [];
let currentRidgeMetric = "age";
let forceSim = null;

const tooltip = d3.select("#tooltip");

function showTooltip(html, event) {
  tooltip
    .html(html)
    .style("opacity", 1)
    .style("left", event.clientX + 14 + "px")
    .style("top", event.clientY - 12 + "px");
}

function hideTooltip() {
  tooltip.style("opacity", 0);
}

// =====================================================
// 2. სინთეზური მონაცემების გენერატორი (N = 450)
// =====================================================
function pickWeighted(items) {
  const total = items.reduce((s, d) => s + d.weight, 0);
  let r = Math.random() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

function randNormal(mean, std) {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return mean + z * std;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function generateData(n = 450) {
  const rows = [];
  for (let i = 1; i <= n; i++) {
    const sub = pickWeighted(SUBGENRES);
    const gender = pickWeighted(GENDERS).name;
    const city = pickWeighted(CITIES).name;

    const age = Math.round(clamp(randNormal(sub.ageMean, sub.ageStd), 16, 54));

    let education = pickWeighted(EDUCATIONS).name;
    if (age <= 20) education = "სტუდენტი/საშუალო";
    else if (age < 23 && education === "დოქტორი") education = "ბაკალავრი";

    let field = pickWeighted(FIELDS).name;
    if (education === "სტუდენტი/საშუალო" && Math.random() < 0.7) {
      field = "სტუდენტი";
    }

    const ageWeightShift = (age - 25) * 0.25;
    let weight;
    if (gender === "მამრობითი") {
      weight = clamp(randNormal(82 + ageWeightShift, 11), 58, 122);
    } else if (gender === "მდედრობითი") {
      weight = clamp(randNormal(59 + ageWeightShift * 0.6, 8), 44, 88);
    } else {
      weight = clamp(randNormal(69 + ageWeightShift * 0.7, 10), 48, 102);
    }
    weight = Math.round(weight * 10) / 10;

    const cityBonus = city === "თბილისი" ? 3 : city === "ბათუმი" ? 1.5 : 0;
    const concertsPerYear = Math.round(
      clamp(randNormal(4.5 + cityBonus, 3.2), 0, 16)
    );

    const maxListening = Math.max(1, age - 12);
    const yearsListening = Math.round(
      clamp(randNormal(maxListening * 0.65, 3.5), 1, maxListening)
    );

    rows.push({
      id: i,
      gender,
      age,
      weight,
      education,
      subgenre: sub.name,
      city,
      field,
      concertsPerYear,
      yearsListening
    });
  }
  return rows;
}

// =====================================================
// 3. KPI ბარათები
// =====================================================
function renderKPIs() {
  const avgAge = d3.mean(dataset, d => d.age).toFixed(1);
  const avgWeight = d3.mean(dataset, d => d.weight).toFixed(1);
  const avgConcerts = d3.mean(dataset, d => d.concertsPerYear).toFixed(1);

  const subCounts = d3.rollup(dataset, v => v.length, d => d.subgenre);
  const topSub = Array.from(subCounts.entries()).sort((a, b) => b[1] - a[1])[0];

  const kpis = [
    { label: "სულ მსმენელი", value: dataset.length, sub: "სინთეზური პროფილი" },
    { label: "საშუალო ასაკი", value: `${avgAge} წ.`, sub: "დიაპაზონი: 16–54 წ." },
    { label: "საშუალო წონა", value: `${avgWeight} კგ`, sub: "სქესთან კორელირებული" },
    { label: "ტოპ ქვეჟანრი", value: topSub[0], sub: `${topSub[1]} მსმენელი` },
    { label: "კონცერტები / წელი", value: avgConcerts, sub: "საშუალო აქტივობა" }
  ];

  const grid = d3.select("#kpi-grid");
  grid.html("");
  kpis.forEach(k => {
    const card = grid.append("div").attr("class", "kpi-card");
    card.append("div").attr("class", "kpi-label").text(k.label);
    card.append("div").attr("class", "kpi-value").text(k.value);
    card.append("div").attr("class", "kpi-sub").text(k.sub);
  });
}

// =====================================================
// 4. ჩარტი 1: Force-Directed კლასტერული ღრუბელი
// =====================================================
function renderForceChart() {
  const container = d3.select("#chart-force");
  container.html("");

  const groupKey = document.getElementById("force-group").value;
  const colorKey = document.getElementById("force-color").value;

  const width = 1100;
  const height = 430;

  const groups = Array.from(new Set(dataset.map(d => d[groupKey])));
  const colorDomain = Array.from(new Set(dataset.map(d => d[colorKey])));
  const colorScale = d3.scaleOrdinal().domain(colorDomain).range(PALETTE);

  const cols = Math.min(groups.length, 3);
  const rows = Math.ceil(groups.length / cols);

  const centers = {};
  groups.forEach((g, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    centers[g] = {
      x: ((c + 0.5) / cols) * width,
      y: ((r + 0.5) / rows) * (height - 40) + 30
    };
  });

  const svg = container
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`);

  // ჯგუფების სათაურები
  svg
    .selectAll(".group-label")
    .data(groups)
    .enter()
    .append("text")
    .attr("x", d => centers[d].x)
    .attr("y", d => centers[d].y - 78)
    .attr("text-anchor", "middle")
    .attr("fill", "#e4e4e7")
    .attr("font-size", 13)
    .attr("font-weight", 700)
    .text(d => {
      const count = dataset.filter(row => row[groupKey] === d).length;
      return `${d} (${count})`;
    });

  const nodes = dataset.map(d => ({
    ...d,
    x: centers[d[groupKey]].x + (Math.random() - 0.5) * 60,
    y: centers[d[groupKey]].y + (Math.random() - 0.5) * 60
  }));

  const circles = svg
    .selectAll("circle")
    .data(nodes)
    .enter()
    .append("circle")
    .attr("r", 4.6)
    .attr("fill", d => colorScale(d[colorKey]))
    .attr("stroke", "#070709")
    .attr("stroke-width", 0.9)
    .attr("opacity", 0.9)
    .on("mousemove", (event, d) => {
      d3.select(event.currentTarget).attr("r", 7.5).attr("stroke", "#fff");
      showTooltip(
        `<strong>#${d.id} — ${d.subgenre}</strong><br/>
         სქესი: ${d.gender} | ასაკი: ${d.age} წ.<br/>
         წონა: ${d.weight} კგ | ქალაქი: ${d.city}<br/>
         განათლება: ${d.education}<br/>
         სფერო: ${d.field}`,
        event
      );
    })
    .on("mouseleave", event => {
      d3.select(event.currentTarget).attr("r", 4.6).attr("stroke", "#070709");
      hideTooltip();
    });

  if (forceSim) forceSim.stop();
  forceSim = d3
    .forceSimulation(nodes)
    .force("x", d3.forceX(d => centers[d[groupKey]].x).strength(0.16))
    .force("y", d3.forceY(d => centers[d[groupKey]].y).strength(0.16))
    .force("collide", d3.forceCollide(5.8))
    .on("tick", () => {
      circles.attr("cx", d => d.x).attr("cy", d => d.y);
    });

  // ლეგენდა
  const legend = d3.select("#legend-force");
  legend.html("");
  colorDomain.forEach(item => {
    const el = legend.append("div").attr("class", "legend-item");
    el.append("span")
      .attr("class", "legend-dot")
      .style("background", colorScale(item));
    el.append("span").text(item);
  });
}

// =====================================================
// 5. ჩარტი 2: Ridgeline (Joyplot)
// =====================================================
function kernelDensityEstimator(kernel, X) {
  return V => X.map(x => [x, d3.mean(V, v => kernel(x - v))]);
}

function kernelEpanechnikov(k) {
  return v => (Math.abs((v /= k)) <= 1 ? (0.75 * (1 - v * v)) / k : 0);
}

function renderRidgeline() {
  const container = d3.select("#chart-ridge");
  container.html("");

  const margin = { top: 45, right: 25, bottom: 38, left: 145 };
  const width = 620 - margin.left - margin.right;
  const height = 380 - margin.top - margin.bottom;

  const svg = container
    .append("svg")
    .attr("viewBox", `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const isAge = currentRidgeMetric === "age";
  const xDomain = isAge ? [14, 56] : [40, 125];
  const bandwidth = isAge ? 3.2 : 6.5;

  const x = d3.scaleLinear().domain(xDomain).range([0, width]);
  const categories = SUBGENRES.map(d => d.name);

  const yName = d3
    .scaleBand()
    .domain(categories)
    .range([0, height])
    .paddingInner(1);

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(7));

  svg
    .append("g")
    .attr("class", "axis")
    .call(d3.axisLeft(yName).tickSize(0))
    .select(".domain")
    .remove();

  const kde = kernelDensityEstimator(kernelEpanechnikov(bandwidth), x.ticks(50));
  const allDensity = categories.map(cat => {
    const values = dataset.filter(d => d.subgenre === cat).map(d => d[currentRidgeMetric]);
    return { key: cat, density: kde(values), mean: d3.mean(values) };
  });

  const maxD = d3.max(allDensity, d => d3.max(d.density, p => p[1])) || 0.1;
  const y = d3.scaleLinear().domain([0, maxD]).range([0, -68]);

  const area = d3
    .area()
    .curve(d3.curveBasis)
    .x(d => x(d[0]))
    .y0(0)
    .y1(d => y(d[1]));

  svg
    .selectAll(".ridge-path")
    .data(allDensity)
    .enter()
    .append("path")
    .attr("transform", d => `translate(0,${yName(d.key)})`)
    .attr("fill", (_, i) => (i % 2 === 0 ? "rgba(220, 38, 38, 0.55)" : "rgba(127, 29, 29, 0.65)"))
    .attr("stroke", "#ef4444")
    .attr("stroke-width", 1.5)
    .attr("d", d => area(d.density))
    .on("mousemove", (event, d) => {
      showTooltip(
        `<strong>${d.key}</strong><br/>საშუალო ${isAge ? "ასაკი" : "წონა"}: <strong>${d.mean.toFixed(1)} ${isAge ? "წ." : "კგ"}</strong>`,
        event
      );
    })
    .on("mouseleave", hideTooltip);
}

// =====================================================
// 6. ჩარტი 3: 2D კონტურული დიაგრამა (ასაკი vs წონა)
// =====================================================
function renderContour() {
  const container = d3.select("#chart-contour");
  container.html("");

  const genderFilter = document.getElementById("contour-gender").value;
  const filtered =
    genderFilter === "all"
      ? dataset
      : dataset.filter(d => d.gender === genderFilter);

  const margin = { top: 20, right: 25, bottom: 42, left: 50 };
  const width = 620 - margin.left - margin.right;
  const height = 380 - margin.top - margin.bottom;

  const svg = container
    .append("svg")
    .attr("viewBox", `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().domain([15, 56]).range([0, width]);
  const y = d3.scaleLinear().domain([42, 125]).range([height, 0]);

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  svg.append("g").attr("class", "axis").call(d3.axisLeft(y));

  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", height + 34)
    .attr("fill", "#93929e")
    .attr("font-size", 11.5)
    .attr("text-anchor", "middle")
    .text("ასაკი (წელი)");

  svg
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -36)
    .attr("fill", "#93929e")
    .attr("font-size", 11.5)
    .attr("text-anchor", "middle")
    .text("წონა (კგ)");

  const contourData = d3
    .contourDensity()
    .x(d => x(d.age))
    .y(d => y(d.weight))
    .size([width, height])
    .bandwidth(22)(filtered);

  const color = d3
    .scaleSequential(t => d3.interpolateRgb("#1a0505", "#ef4444")(t))
    .domain([0, d3.max(contourData, d => d.value) || 0.01]);

  svg
    .selectAll("path.contour")
    .data(contourData)
    .enter()
    .append("path")
    .attr("d", d3.geoPath())
    .attr("fill", d => color(d.value))
    .attr("stroke", "#dc2626")
    .attr("stroke-opacity", 0.45)
    .attr("stroke-width", 0.8);

  svg
    .selectAll("circle.dot")
    .data(filtered)
    .enter()
    .append("circle")
    .attr("cx", d => x(d.age))
    .attr("cy", d => y(d.weight))
    .attr("r", 2.3)
    .attr("fill", "#f4f4f5")
    .attr("opacity", 0.45)
    .on("mousemove", (event, d) => {
      showTooltip(
        `<strong>#${d.id} (${d.gender})</strong><br/>ასაკი: ${d.age} წ. | წონა: ${d.weight} კგ<br/>ჟანრი: ${d.subgenre}`,
        event
      );
    })
    .on("mouseleave", hideTooltip);
}

// =====================================================
// 7. ჩარტი 4: Alluvial ნაკადების დიაგრამა
// =====================================================
function renderAlluvial() {
  const container = d3.select("#chart-alluvial");
  container.html("");

  const width = 1100;
  const height = 400;
  const margin = { top: 28, right: 170, bottom: 20, left: 130 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = container
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const cols = [
    { key: "gender", label: "სქესი", x: 0 },
    { key: "education", label: "განათლება", x: innerW / 2 },
    { key: "subgenre", label: "ქვეჟანრი", x: innerW }
  ];

  const nodeWidth = 14;
  const nodePad = 10;

  // სვეტების პოზიციების დათვლა
  const colNodes = cols.map(col => {
    const counts = Array.from(
      d3.rollup(dataset, v => v.length, d => d[col.key])
    ).sort((a, b) => b[1] - a[1]);

    const totalPad = nodePad * (counts.length - 1);
    const scale = (innerH - totalPad) / dataset.length;

    let y = 0;
    const map = {};
    const list = counts.map(([name, value]) => {
      const h = value * scale;
      const node = {
        name,
        value,
        x: col.x,
        y0: y,
        y1: y + h,
        outOffset: y,
        inOffset: y
      };
      y += h + nodePad;
      map[name] = node;
      return node;
    });
    return { ...col, list, map, scale };
  });

  // სვეტის სათაურები
  cols.forEach(c => {
    svg
      .append("text")
      .attr("x", c.x + nodeWidth / 2)
      .attr("y", -10)
      .attr("text-anchor", "middle")
      .attr("fill", "#ef4444")
      .attr("font-size", 12.5)
      .attr("font-weight", 700)
      .text(c.label);
  });

  // ნაკადების დახატვა (სვეტი 0->1 და 1->2)
  function drawLinks(srcCol, tgtCol) {
    const pairs = d3.rollup(
      dataset,
      v => v.length,
      d => `${d[srcCol.key]}|||${d[tgtCol.key]}`
    );

    const links = Array.from(pairs, ([k, value]) => {
      const [sName, tName] = k.split("|||");
      return { src: srcCol.map[sName], tgt: tgtCol.map[tName], value };
    }).sort((a, b) => b.value - a.value);

    const linkGroup = svg.append("g");

    links.forEach(l => {
      const hSrc = l.value * srcCol.scale;
      const hTgt = l.value * tgtCol.scale;

      const y0Start = l.src.outOffset;
      const y1Start = y0Start + hSrc;
      l.src.outOffset += hSrc;

      const y0End = l.tgt.inOffset;
      const y1End = y0End + hTgt;
      l.tgt.inOffset += hTgt;

      const x0 = srcCol.x + nodeWidth;
      const x1 = tgtCol.x;
      const midX = (x0 + x1) / 2;

      const pathData = `
        M ${x0},${y0Start}
        C ${midX},${y0Start} ${midX},${y0End} ${x1},${y0End}
        L ${x1},${y1End}
        C ${midX},${y1End} ${midX},${y1Start} ${x0},${y1Start}
        Z
      `;

      linkGroup
        .append("path")
        .attr("d", pathData)
        .attr("fill", "#dc2626")
        .attr("fill-opacity", 0.22)
        .attr("stroke", "#ef4444")
        .attr("stroke-opacity", 0.15)
        .on("mousemove", event => {
          d3.select(event.currentTarget).attr("fill-opacity", 0.65);
          showTooltip(
            `<strong>${l.src.name} → ${l.tgt.name}</strong><br/>მსმენელი: <strong>${l.value}</strong> (${((l.value / dataset.length) * 100).toFixed(1)}%)`,
            event
          );
        })
        .on("mouseleave", event => {
          d3.select(event.currentTarget).attr("fill-opacity", 0.22);
          hideTooltip();
        });
    });
  }

  drawLinks(colNodes[0], colNodes[1]);
  drawLinks(colNodes[1], colNodes[2]);

  // კვანძების და ტექსტის დახატვა
  colNodes.forEach((col, colIdx) => {
    col.list.forEach(n => {
      svg
        .append("rect")
        .attr("x", n.x)
        .attr("y", n.y0)
        .attr("width", nodeWidth)
        .attr("height", Math.max(2, n.y1 - n.y0))
        .attr("rx", 2)
        .attr("fill", colIdx === 1 ? "#e4e4e7" : "#dc2626");

      const textX = colIdx === 0 ? n.x - 8 : n.x + nodeWidth + 8;
      const anchor = colIdx === 0 ? "end" : "start";

      svg
        .append("text")
        .attr("x", textX)
        .attr("y", (n.y0 + n.y1) / 2 + 4)
        .attr("text-anchor", anchor)
        .attr("fill", "#e4e4e7")
        .attr("font-size", 11.5)
        .text(`${n.name} (${n.value})`);
    });
  });
}

// =====================================================
// 8. ცხრილი და ექსპორტი (CSV / JSON)
// =====================================================
function renderTable(query = "") {
  const q = query.trim().toLowerCase();
  const filtered = dataset.filter(d => {
    if (!q) return true;
    return Object.values(d).some(v => String(v).toLowerCase().includes(q));
  });

  const tbody = d3.select("#data-table tbody");
  tbody.html("");

  filtered.slice(0, 50).forEach(d => {
    const tr = tbody.append("tr");
    tr.append("td").text(`#${d.id}`);
    tr.append("td").text(d.gender);
    tr.append("td").text(d.age);
    tr.append("td").text(`${d.weight} კგ`);
    tr.append("td").text(d.education);
    tr.append("td").text(d.subgenre);
    tr.append("td").text(d.city);
    tr.append("td").text(d.field);
    tr.append("td").text(d.concertsPerYear);
    tr.append("td").text(`${d.yearsListening} წ.`);
  });
}

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportCSV() {
  const headers = Object.keys(dataset[0]);
  const lines = [
    headers.join(","),
    ...dataset.map(row =>
      headers.map(h => `"${String(row[h]).replace(/"/g, '""')}"`).join(",")
    )
  ];
  downloadFile("\uFEFF" + lines.join("\n"), "georgia_metal_fans.csv", "text/csv;charset=utf-8;");
}

function exportJSON() {
  downloadFile(JSON.stringify(dataset, null, 2), "georgia_metal_fans.json", "application/json");
}

// =====================================================
// 9. ინიციალიზაცია და ივენთები
// =====================================================
function renderAll() {
  renderKPIs();
  renderForceChart();
  renderRidgeline();
  renderContour();
  renderAlluvial();
  renderTable(document.getElementById("table-search").value);
}

document.getElementById("btn-regen").addEventListener("click", () => {
  dataset = generateData(450);
  renderAll();
});

document.getElementById("btn-csv").addEventListener("click", exportCSV);
document.getElementById("btn-json").addEventListener("click", exportJSON);

document.getElementById("force-group").addEventListener("change", renderForceChart);
document.getElementById("force-color").addEventListener("change", renderForceChart);
document.getElementById("contour-gender").addEventListener("change", renderContour);

document.querySelectorAll(".toggle-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".toggle-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentRidgeMetric = btn.dataset.metric;
    renderRidgeline();
  });
});

document.getElementById("table-search").addEventListener("input", e => {
  renderTable(e.target.value);
});

// პირველი გაშვება
dataset = generateData(450);
renderAll();